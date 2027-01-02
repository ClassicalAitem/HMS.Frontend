import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaFileInvoice, FaTag, FaChevronDown, FaChevronRight, FaCheckSquare, FaPlus, FaTrash } from 'react-icons/fa';
import { createBilling, getPendingDiscount } from '@/services/api/billingAPI';
import { getInvestigationByPatientId } from '@/services/api/investigationRequestAPI';
import { getPrescriptionByPatientId } from '@/services/api/prescriptionsAPI';
import { getAdmissionByPatientId, updateAdmissionCharges } from '@/services/api/admissionApi';
import { getAllAppointments } from '@/services/api/appointmentsAPI';
import { getSurgeryByPatientId } from '@/services/api/surgeryAPI';
import { getServiceCharges } from '@/services/api/serviceChargesAPI';
import { getInventories } from '@/services/api/inventoryAPI';
import { calculatePrescriptionLine, isSingleUnitDispense, findMedicineStock, hasOldIuQuantity, getSavedQuantity } from '@/utils/prescriptionsCalculator';
import { useLivePrescriptions } from '@/hooks/useLivePrescriptions';
import { resolveServiceCharge } from '@/utils/serviceChargeHelper';
import { getAdmissionChargeDays } from '@/utils/admissionBilling';
import { getErrorMessage } from '@/utils/errorHandler';
import { findBilledMedicines } from '@/utils/medicineLine';
import { normalizePrescriptionAvailability } from '@/utils/prescriptionAvailability';
import MedicationAvailabilityBadge from '@/components/common/MedicationAvailabilityBadge';
import AdmissionModal from '@/components/modals/admissionModal';

const getId = (r) => r?._id || r?.id;
const getRelationId = (value) => String(value?._id || value?.id || value || '');
const hasPlacementReview = (admission) => {
  const bedNumber = String(admission?.placementBedNumber || admission?.bedNumber || '').trim();
  return Boolean(
    (admission?.placementConfirmedAt || admission?.confirmedAt) &&
    (admission?.placementWardId || admission?.wardId || admission?.wardName || admission?.ward) &&
    bedNumber &&
    !bedNumber.toLowerCase().includes('unassigned')
  );
};
const isProcedureLinkedAdmission = (admission) =>
  Boolean(admission?.surgeryId || admission?.isProcedureLinked || admission?.coveredByProcedure);

const getAdmissionChargeKey = (admissionId, serviceChargeId, description) =>
  `adm:${admissionId}:${String(serviceChargeId || description || '').trim().toLowerCase()}`;

const unwrapList = (res) => {
  const raw = res?.data?.data ?? res?.data ?? res ?? [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.data)) return raw.data;
  return raw ? [raw] : [];
};

const resolveInvestigationBillingCharge = (
  serviceCharges,
  { name, id, category, explicitPrice, isCustom = false }
) => {
  const activeCharges = serviceCharges.filter(
    (item) => String(item.status || 'active').toLowerCase() === 'active'
  );
  if (id) {
    const charge = activeCharges.find(
      (item) => String(item.id || item._id) === String(id)
    );
    if (!charge) {
      return { serviceChargeId: id, price: 0, hasConfiguredPrice: false };
    }
    const price = charge.isBillable === false ? 0 : Number(charge.amount ?? charge.price);
    return {
      serviceChargeId: id,
      price: Number.isFinite(price) && price >= 0 ? price : 0,
      hasConfiguredPrice: Number.isFinite(price) && price >= 0,
    };
  }

  if (isCustom) {
    const price = Number(explicitPrice);
    return {
      serviceChargeId: null,
      price: Number.isFinite(price) && price >= 0 ? price : 0,
      hasConfiguredPrice: Number.isFinite(price) && price >= 0,
    };
  }

  const resolved = resolveServiceCharge(activeCharges, { name, category });
  const price = Number(resolved.charge?.isBillable === false
    ? 0
    : resolved.charge?.amount ?? resolved.charge?.price);
  return {
    serviceChargeId: resolved.serviceChargeId,
    price: Number.isFinite(price) && price >= 0 ? price : 0,
    hasConfiguredPrice: Boolean(resolved.charge) && Number.isFinite(price) && price >= 0,
  };
};

const PendingUnbilledItemsCard = ({
  patientId,
  dependantId = null,
  billings = [],
  onBillGenerated,
  mode = 'cashier',
  admissionIdFilter = null,
  // On the patient file (Incoming), admission items are billed on the admission page instead.
  excludeAdmissionItems = false,
  admissionPagePath = null,
}) => {
  const isHmoMode = mode === 'hmo';
  const navigate = useNavigate();
  const [hiddenAdmissionGroups, setHiddenAdmissionGroups] = useState([]);
  const [items, setItems] = useState([]);
  const [selectedKeys, setSelectedKeys] = useState(new Set());
  const [isOpen, setIsOpen] = useState(true);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pendingDiscount, setPendingDiscount] = useState(null);
  const [admissionRecords, setAdmissionRecords] = useState([]);
  const [admissionForChargeEdit, setAdmissionForChargeEdit] = useState(null);
  const [isAdmissionChargeModalOpen, setIsAdmissionChargeModalOpen] = useState(false);
  const [updatingAdmissionCharges, setUpdatingAdmissionCharges] = useState(false);
  const [admissionAwaitingPlacement, setAdmissionAwaitingPlacement] = useState(null);
  const lastFocusRefreshAt = useRef(0);
  const latestLoad = useRef(0);
  const hasShownItems = useRef(false);

  // Build count map of sub-items already billed in existing Billing records (supports identical duplicate items)
  const { billedSubItemCounts, billedAdmissionQuantities } = useMemo(() => {
    const counts = new Map();
    const admissionQuantities = new Map();
    const inc = (k) => counts.set(k, (counts.get(k) || 0) + 1);
    (billings || []).forEach((bill) => {
      (bill.itemDetails || []).forEach((it) => {
        const desc = String(it.description || '').trim().toLowerCase();
        if (it.investigationId) inc(`inv:${it.investigationId}:${desc}`);
        if (it.surgeryId) inc(`surg:${it.surgeryId}`);
        if (it.appointmentId) inc(`appt:${it.appointmentId}`);
        if (it.admissionId && !it.timedServiceSessionId) {
          inc(`adm:${it.admissionId}:${desc}`);
          const key = getAdmissionChargeKey(it.admissionId, it.serviceChargeId, desc);
          const quantity = Number(it.quantity);
          admissionQuantities.set(
            key,
            (admissionQuantities.get(key) || 0) + (Number.isFinite(quantity) && quantity > 0 ? quantity : 1)
          );
        }
      });
    });
    return { billedSubItemCounts: counts, billedAdmissionQuantities: admissionQuantities };
  }, [billings]);

  const loadPendingItems = useCallback(async ({ preserveSelection = false, silent = false } = {}) => {
    if (!patientId) return;
    const loadId = ++latestLoad.current;
    if (!silent) setLoading(true);
    try {
      const [invRes, presRes, admRes, apptRes, scRes, pharmRes, surgRes, discRes] =
        await Promise.allSettled([
          getInvestigationByPatientId(patientId),
          getPrescriptionByPatientId(patientId),
          getAdmissionByPatientId(patientId),
          getAllAppointments(),
          getServiceCharges(),
          getInventories(),
          getSurgeryByPatientId(patientId),
          isHmoMode ? Promise.resolve(null) : getPendingDiscount(patientId, dependantId),
        ]);
      // A newer load has started: its answer is the one to show.
      if (loadId !== latestLoad.current) return;
      // A background refresh that failed must not empty a list someone is working on.
      const hasFailed = [invRes, presRes, admRes, scRes, pharmRes, surgRes].some((res) => res.status === 'rejected');
      if (silent && hasShownItems.current && hasFailed) return;

      if (discRes.status === 'fulfilled') {
        const d = discRes.value?.data ?? discRes.value ?? null;
        setPendingDiscount(d && d.status === 'pending' ? d : null);
      } else {
        setPendingDiscount(null);
      }

      const scList = scRes.status === 'fulfilled' ? unwrapList(scRes.value) : [];
      const pharmacyInventories = pharmRes.status === 'fulfilled' ? unwrapList(pharmRes.value) : [];

      const matchSubject = (rec) => {
        if (dependantId) return String(rec?.dependantId || '') === String(dependantId);
        return !rec?.dependantId;
      };

      const pending = [];
      const activeAdmissions = admRes.status === 'fulfilled'
        ? unwrapList(admRes.value)
            .filter(matchSubject)
            .filter((a) => String(a.status || '').toLowerCase() === 'active')
        : [];
      setAdmissionRecords(activeAdmissions);
      const admissionByConsultationId = new Map(
        activeAdmissions
          .filter((admission) => admission.consultationId)
          .map((admission) => [getRelationId(admission.consultationId), admission])
      );
      const admissionByAntenatalId = new Map(
        activeAdmissions
          .filter((admission) => admission.antenatalId)
          .map((admission) => [getRelationId(admission.antenatalId), admission])
      );
      const admissionById = new Map(
        activeAdmissions.map((admission) => [getRelationId(getId(admission)), admission])
      );
      const appointments = apptRes.status === 'fulfilled' ? unwrapList(apptRes.value) : [];
      const consultationByAppointmentId = new Map(
        appointments
          .filter((appointment) => appointment.consultationId)
          .map((appointment) => [getRelationId(getId(appointment)), getRelationId(appointment.consultationId)])
      );
      const getAdmissionGroup = (record) => {
        const directAdmissionId = getRelationId(record.admissionId || record.admission);
        if (directAdmissionId && admissionById.has(directAdmissionId)) return directAdmissionId;

        const consultationId = getRelationId(
          record.consultationId ||
          record.consultation ||
          consultationByAppointmentId.get(getRelationId(record.appointmentId))
        );
        const admission = consultationId ? admissionByConsultationId.get(consultationId) : null;
        const antenatalId = getRelationId(record.antenatalId);
        const antenatalAdmission = antenatalId ? admissionByAntenatalId.get(antenatalId) : null;
        return getRelationId(getId(admission || antenatalAdmission)) || null;
      };
      const remainingBilled = new Map(billedSubItemCounts);
      const consumeBilled = (key) => {
        const n = remainingBilled.get(key) || 0;
        if (n > 0) {
          remainingBilled.set(key, n - 1);
          return true;
        }
        return false;
      };

      // 1. Lab & Radiology Investigations
      if (invRes.status === 'fulfilled') {
        const invList = unwrapList(invRes.value)
          .filter(matchSubject)
          // Ward-round orders are billed from the admission page's ward-round sections.
          .filter((inv) => !inv.wardRoundId)
          // The procedure fee covers tests ordered after the procedure was added.
          .filter((inv) => !inv.procedureCoverage)
          .filter((inv) => !inv.isBilled && String(inv.status || '').toLowerCase() !== 'cancelled');

        invList.forEach((inv) => {
          const invId = String(getId(inv));
          const tests = Array.isArray(inv.tests) ? inv.tests : [];
          const isRadiology = /radiology|scan|sonography/i.test(String(inv.type || ''));
          const code = isRadiology ? 'RAD' : 'LAB';
          const admissionGroupId = getAdmissionGroup(inv);

          if (tests.length === 0) {
            const description = inv.type || (isRadiology ? 'Radiology Scan' : 'Lab Test');
            if (consumeBilled(`inv:${invId}:${description.trim().toLowerCase()}`)) return;
            const resolved = resolveInvestigationBillingCharge(scList, {
              name: inv.type,
              id: inv.serviceChargeId,
              category: inv.type,
            });
            pending.push({
              key: `inv-${invId}-0`,
              parentType: admissionGroupId ? 'admission' : 'investigation',
              parentId: admissionGroupId || invId,
              investigationId: invId,
              ...(admissionGroupId && { admissionId: admissionGroupId }),
              serviceChargeId: resolved.serviceChargeId || null,
              code: admissionGroupId ? 'ADMISSION' : code,
              category: admissionGroupId ? 'Admission' : isRadiology ? 'Radiology / Scan' : 'Laboratory',
              description,
              quantity: 1,
              price: resolved.price,
              hasConfiguredServiceChargePrice: resolved.hasConfiguredPrice,
              orderedBy: inv.doctorName || 'Doctor',
            });
          } else {
            tests.forEach((test, idx) => {
              const testName = typeof test === 'string' ? test : test?.name || test?.code || '';
              const description = testName || (isRadiology ? 'Radiology Scan' : 'Lab Test');
              if (consumeBilled(`inv:${invId}:${description.trim().toLowerCase()}`)) return;
              const isCustom = test?.isCustom === true;
              const serviceChargeId = test?.serviceChargeId || inv.serviceChargeId;
              const resolved = resolveInvestigationBillingCharge(scList, {
                name: testName,
                id: serviceChargeId,
                category: inv.type,
                explicitPrice: test?.price,
                isCustom,
              });
              pending.push({
                key: `inv-${invId}-${idx}`,
                parentType: admissionGroupId ? 'admission' : 'investigation',
                parentId: admissionGroupId || invId,
                investigationId: invId,
                ...(admissionGroupId && { admissionId: admissionGroupId }),
                serviceChargeId: resolved.serviceChargeId || null,
                code: admissionGroupId ? 'ADMISSION' : code,
                category: admissionGroupId ? 'Admission' : isRadiology ? 'Radiology / Scan' : 'Laboratory',
                description,
                quantity: 1,
                price: resolved.price,
                hasConfiguredServiceChargePrice: resolved.hasConfiguredPrice,
                orderedBy: inv.doctorName || 'Doctor',
              });
            });
          }
        });
      }

      // 2. Prescriptions
      if (presRes.status === 'fulfilled') {
        const presList = unwrapList(presRes.value)
          .filter(matchSubject)
          // Ward-round prescriptions are billed per administered dose (treatment bill), never up front.
          .filter((p) => !p.wardRoundId)
          // The procedure fee covers what was prescribed after the procedure was added.
          .filter((p) => !p.surgeryId && !p.procedureCoverage)
          .filter((p) => !p.isBilled && String(p.status || '').toLowerCase() !== 'cancelled');

        presList.forEach((p) => {
          const rxId = String(getId(p));
          const meds = Array.isArray(p.medications) ? p.medications : [];
          const admissionGroupId = getAdmissionGroup(p);
          const billedMeds = findBilledMedicines(
            meds,
            (billings || []).flatMap((bill) => bill.itemDetails || []).filter((it) => String(it.prescriptionId || '') === rxId)
          );
          meds.forEach((m, idx) => {
            const description = `${m.drugName || 'Medication'} (${m.dosage || ''})`;
            if (billedMeds.has(m)) return;

            const availability = normalizePrescriptionAvailability(m.availability);
            const isUnavailable = availability === 'unavailable';
            const isPharmacistVerified = !!p.pharmacistId;
            let unitPrice = Number(m.unitPrice || 0);

            const invMatch = findMedicineStock(pharmacyInventories, m);
            let qty = getSavedQuantity(m, invMatch);
            const line = invMatch
              ? calculatePrescriptionLine({
                  medicationType: m.medicationType,
                  dosageAmount: m.dosageAmount,
                  dosageUnit: m.dosageUnit,
                  frequency: m.frequency,
                  duration: m.duration,
                  inventory: invMatch,
                })
              : null;
            const isStaleInfusion =
              String(m.medicationType || '').toLowerCase() === 'infusion' &&
              line?.convertible !== false &&
              line &&
              Number(m.billedQuantity) !== Number(line.billedQuantity);
            const hasVerifiedValues =
              isPharmacistVerified &&
              Number(m.billedQuantity) > 0 &&
              m.unitPrice !== undefined &&
              m.unitPrice !== null &&
              !isStaleInfusion &&
              !hasOldIuQuantity(m, invMatch, line);

            if (!hasVerifiedValues) {
              if (invMatch) {
                if (line && line.convertible !== false) {
                  qty = Number(line.billedQuantity || 1);
                  unitPrice = Number(line.unitPrice || 0);
                } else if (!unitPrice) {
                  const packSize = Number(invMatch.packSize) || 1;
                  const isSingle = isSingleUnitDispense(m.medicationType, invMatch);
                  unitPrice = isSingle
                    ? Number(invMatch.sellingPrice || 0)
                    : packSize > 0
                    ? Number(invMatch.sellingPrice || 0) / packSize
                    : Number(invMatch.sellingPrice || 0);
                  if (isSingle) qty = 1;
                }
              } else if (!unitPrice && m.price) {
                unitPrice = Number(m.price || 0);
              }
            }

            const regimenParts = [
              m.dosage || (m.dosageAmount ? `${m.dosageAmount}${m.dosageUnit ? ` ${m.dosageUnit}` : ''}` : ''),
              m.frequency,
              m.duration,
            ].filter(Boolean);
            const regimenSummary = regimenParts.join(' • ');

            pending.push({
              key: `rx-${rxId}-${idx}`,
              parentType: admissionGroupId ? 'admission' : 'prescription',
              parentId: admissionGroupId || rxId,
              prescriptionId: rxId,
              inventoryId: getRelationId(m.inventoryId) || null,
              ...(admissionGroupId && { admissionId: admissionGroupId }),
              serviceChargeId: p.serviceChargeId || m.serviceChargeId || null,
              code: admissionGroupId ? 'ADMISSION' : 'PRESCRIPTION',
              category: admissionGroupId ? 'Admission' : 'Medication',
              description,
              displayTitle: m.drugName || 'Medication',
              regimenSummary,
              quantity: qty,
              quantityUnit: line?.displayUnit || '',
              price: isUnavailable ? 0 : Number(unitPrice || 0),
              availability,
              isUnavailable,
              isPharmacistVerified,
              hasPharmacistConfirmedPrice: hasVerifiedValues || isUnavailable,
              // The same rule the server applies before the cashier can bill or take money.
              isPharmacistConfirmed:
                isUnavailable ||
                m.dispensedStatus === 'dispensed' ||
                ['dispensed', 'completed'].includes(String(p.status || '').toLowerCase()) ||
                (isPharmacistVerified &&
                  Number(m.billedQuantity) > 0 &&
                  m.unitPrice !== undefined &&
                  m.unitPrice !== null),
              orderedBy: p.doctorName || 'Doctor',
            });
          });
        });
      }

      // 3. Procedures / Surgeries
      const surgeryApptIds = new Set();
      if (surgRes.status === 'fulfilled') {
        const surgList = unwrapList(surgRes.value)
          .filter(matchSubject)
          .filter((s) => !s.isBilled && String(s.status || '').toLowerCase() !== 'cancelled');

        surgList.forEach((s) => {
          const sId = String(getId(s));
          const admissionGroupId = getAdmissionGroup(s);
          if (s.appointmentId) surgeryApptIds.add(String(s.appointmentId));
          if (consumeBilled(`surg:${sId}`)) return;

          const resolved = resolveServiceCharge(scList, {
            name: s.procedureName,
            id: s.serviceChargeId,
            category: 'Surgical',
            price: s.price || s.procedurePrice,
          });
          pending.push({
            key: `surg-${sId}`,
            parentType: 'surgery',
            parentId: sId,
            ...(admissionGroupId && { relatedAdmissionId: admissionGroupId }),
            surgeryId: sId,
            appointmentId: s.appointmentId || null,
            serviceChargeId: s.serviceChargeId || resolved.serviceChargeId || null,
            code: s.procedureCode || 'SURGERY',
            category: 'Procedure / Surgery',
            description: s.procedureName || 'Surgical Procedure',
            quantity: 1,
            price: Number(resolved.price || 0),
            hasBillableProcedurePrice: Boolean(
              (s.serviceChargeId || resolved.serviceChargeId) &&
              Number(resolved.price) > 0
            ),
            orderedBy: s.surgeonName || 'Doctor',
          });
        });
      }

      if (apptRes.status === 'fulfilled') {
        const apptList = appointments
          .filter((a) => String(a.patientId) === String(patientId))
          .filter(matchSubject)
          .filter((a) => !a.isBilled && String(a.status || '').toLowerCase() !== 'cancelled')
          .filter((a) => !surgeryApptIds.has(String(getId(a))));

        apptList.forEach((a) => {
          const aId = String(getId(a));
          const admissionGroupId = getAdmissionGroup(a);
          if (consumeBilled(`appt:${aId}`)) return;
          const isProc = String(a.appointmentType || '').toLowerCase().includes('procedure') ||
            String(a.serviceType || '').toLowerCase().includes('procedure') ||
            String(a.category || '').toLowerCase().includes('procedure');
          if (!isProc) return;

          const resolved = resolveServiceCharge(scList, {
            name: a.appointmentType || a.serviceType || 'Procedure',
            id: a.serviceChargeId,
            category: 'Procedure',
            price: a.amount || a.price,
          });
          pending.push({
            key: `appt-${aId}`,
            parentType: admissionGroupId ? 'admission' : 'appointment',
            parentId: admissionGroupId || aId,
            ...(admissionGroupId && { admissionId: admissionGroupId }),
            appointmentId: aId,
            serviceChargeId: a.serviceChargeId || resolved.serviceChargeId || null,
            code: admissionGroupId ? 'ADMISSION' : 'PROCEDURE',
            category: admissionGroupId ? 'Admission' : 'Procedure',
            description: a.appointmentType || a.serviceType || 'Clinical Procedure',
            quantity: 1,
            price: Number(resolved.price || 0),
            orderedBy: a.doctorName || 'Doctor',
          });
        });
      }

      // 4. Admissions
      if (admRes.status === 'fulfilled') {
        const admList = unwrapList(admRes.value)
          .filter(matchSubject)
          .filter((a) => String(a.status || '').toLowerCase() !== 'cancelled')
          .filter((a) => !isProcedureLinkedAdmission(a));

        admList.forEach((a) => {
          const aId = String(getId(a));
          const admItems = Array.isArray(a.admissions) ? a.admissions : [];
          if (admItems.length === 0) {
            if (!a.serviceChargeId && !a.ward && a.price == null) return;
            const description = a.ward || 'Admission';
            if (consumeBilled(`adm:${aId}:${description.trim().toLowerCase()}`)) return;
            const resolved = resolveServiceCharge(scList, {
              name: description,
              id: a.serviceChargeId,
              category: 'Admission',
              price: a.price,
            });
            pending.push({
              key: `adm-${aId}-0`,
              parentType: 'admission',
              parentId: aId,
              admissionId: aId,
              serviceChargeId: a.serviceChargeId || resolved.serviceChargeId || null,
              code: 'ADMISSION',
              category: 'Admission',
              description,
              quantity: 1,
              price: Number(resolved.price || 0),
              orderedBy: 'Doctor',
            });
          } else {
            admItems.forEach((it, idx) => {
              const description = it.name || a.ward || 'Admission Item';
              const resolved = resolveServiceCharge(scList, {
                name: description,
                id: it.serviceChargeId,
                category: 'Admission',
                price: it.amount,
              });
              const serviceChargeId = it.serviceChargeId || resolved.serviceChargeId;
              const chargeKey = getAdmissionChargeKey(aId, serviceChargeId, description);
              const dueQuantity = getAdmissionChargeDays(a, it);
              const billedQuantity = billedAdmissionQuantities.get(chargeKey) || 0;
              const quantity = Math.max(0, dueQuantity - billedQuantity);
              if (quantity === 0) return;
              const hasStoredAmount = it.amount !== undefined && it.amount !== null;
              pending.push({
                key: `adm-${aId}-${idx}`,
                parentType: 'admission',
                parentId: aId,
                admissionId: aId,
                serviceChargeId: serviceChargeId || null,
                admissionItemIndex: idx,
                code: 'ADMISSION',
                category: 'Admission',
                description,
                quantity,
                quantityUnit: 'day',
                price: hasStoredAmount ? Number(it.amount) || 0 : Number(resolved.price || 0),
                orderedBy: 'Doctor',
              });
            });
          }
        });
      }

      const pendingWithAdmissionStatus = pending.map((item) => {
        const admission = item.admissionId ? admissionById.get(String(item.admissionId)) : null;
        return {
          ...item,
          awaitingPlacementReview: Boolean(
            admission &&
            !isProcedureLinkedAdmission(admission) &&
            !hasPlacementReview(admission)
          ),
          awaitingProcedurePrice: Boolean(item.surgeryId && !item.hasBillableProcedurePrice),
          awaitingServiceChargePrice: Boolean(
            item.investigationId && !item.hasConfiguredServiceChargePrice
          ),
          awaitingPharmacist: Boolean(!isHmoMode && item.prescriptionId && !item.isPharmacistConfirmed),
        };
      });
      const visiblePendingItems = admissionIdFilter
        ? pendingWithAdmissionStatus.filter(
            (item) =>
              String(item.admissionId || item.relatedAdmissionId || '') === String(admissionIdFilter)
          )
        : excludeAdmissionItems
          ? pendingWithAdmissionStatus.filter((item) => !item.admissionId)
          : pendingWithAdmissionStatus;
      if (excludeAdmissionItems && !admissionIdFilter) {
        const groups = new Map();
        pendingWithAdmissionStatus
          .filter((item) => {
            const admission = admissionById.get(String(item.admissionId || ''));
            return item.admissionId && (!isProcedureLinkedAdmission(admission) || admission.manualBilling?.length);
          })
          .forEach((item) => {
            const key = String(item.admissionId);
            const current = groups.get(key) || { admissionId: key, count: 0, total: 0 };
            current.count += 1;
            current.total += (Number(item.quantity) || 1) * (Number(item.price) || 0);
            groups.set(key, current);
          });
        setHiddenAdmissionGroups(Array.from(groups.values()));
      } else {
        setHiddenAdmissionGroups([]);
      }
      setItems(visiblePendingItems);
      const billableKeys = visiblePendingItems
        .filter((item) =>
          !item.awaitingPlacementReview &&
          !item.awaitingProcedurePrice &&
          !item.awaitingServiceChargePrice &&
          !item.awaitingPharmacist
        )
        .map((item) => item.key);
      const keepSelection = preserveSelection && hasShownItems.current;
      hasShownItems.current = true;
      setSelectedKeys((previous) => keepSelection
        ? new Set(Array.from(previous).filter((key) => billableKeys.includes(key)))
        : new Set(billableKeys));
    } catch (err) {
      console.error('Failed to load pending unbilled items:', err);
    } finally {
      if (loadId === latestLoad.current) setLoading(false);
    }
  }, [patientId, dependantId, isHmoMode, admissionIdFilter, excludeAdmissionItems, billedSubItemCounts, billedAdmissionQuantities]);

  const canAdjustAdmissionCharges = (admission) =>
    !isHmoMode &&
    String(admission.status || '').toLowerCase() === 'active' &&
    hasPlacementReview(admission) &&
    !admission.isBilled &&
    !admission.billId;

  const openAdmissionChargeModal = (admission) => {
    setAdmissionForChargeEdit(admission);
    setIsAdmissionChargeModalOpen(true);
  };

  const saveAdmissionChargeItems = async (admission, items) => {
    setUpdatingAdmissionCharges(true);
    try {
      await updateAdmissionCharges(
        getId(admission),
        items.map((item) => ({
          serviceChargeId: item.serviceChargeId,
          billingDays: item.billingDays,
        }))
      );
      toast.success('Admission charges updated');
      await loadPendingItems();
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to update admission charges'));
    } finally {
      setUpdatingAdmissionCharges(false);
    }
  };

  const removeAdmissionCharge = (item) => {
    const admission = admissionRecords.find((record) => String(getId(record)) === String(item.parentId));
    if (!admission || !canAdjustAdmissionCharges(admission)) return;
    const currentItems = admission.admissions || [];
    if (currentItems.length <= 1) {
      toast.error('At least one admission charge must remain');
      return;
    }
    saveAdmissionChargeItems(
      admission,
      currentItems.filter((_, index) => index !== item.admissionItemIndex)
    );
  };

  useEffect(() => {
    loadPendingItems();
  }, [loadPendingItems]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastFocusRefreshAt.current < 1000) return;
      lastFocusRefreshAt.current = now;
      loadPendingItems({ preserveSelection: true, silent: true });
    };

    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [loadPendingItems]);

  useLivePrescriptions({ patientId, dependantId }, () =>
    loadPendingItems({ preserveSelection: true, silent: true })
  );

  const billableItems = items.filter(
    (item) =>
      !item.awaitingPlacementReview &&
      !item.awaitingProcedurePrice &&
      !item.awaitingServiceChargePrice &&
      !item.awaitingPharmacist
  );
  const allBillableSelected = billableItems.length > 0 && billableItems.every((item) => selectedKeys.has(item.key));
  const someSelected = selectedKeys.size > 0 && !allBillableSelected;

  const toggleSelectAll = () => {
    if (allBillableSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(billableItems.map((it) => it.key)));
    }
  };

  const toggleItem = (key) => {
    const item = items.find((entry) => entry.key === key);
    if (
      item?.awaitingPlacementReview ||
      item?.awaitingProcedurePrice ||
      item?.awaitingServiceChargePrice ||
      item?.awaitingPharmacist
    ) return;
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectedItems = useMemo(
    () => items.filter(
      (it) =>
        !it.awaitingPlacementReview &&
        !it.awaitingProcedurePrice &&
        !it.awaitingServiceChargePrice &&
        !it.awaitingPharmacist &&
        selectedKeys.has(it.key)
    ),
    [items, selectedKeys]
  );

  const selectedSubtotal = useMemo(
    () => selectedItems.reduce((sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 1), 0),
    [selectedItems]
  );

  const estimatedDiscount = useMemo(() => {
    if (!pendingDiscount || selectedSubtotal <= 0) return 0;
    if (pendingDiscount.discountType === 'percentage') {
      return Math.round((selectedSubtotal * Number(pendingDiscount.discountValue || 0)) / 100);
    }
    return Math.min(selectedSubtotal, Number(pendingDiscount.discountValue || 0));
  }, [pendingDiscount, selectedSubtotal]);

  const estimatedNetTotal = Math.max(0, selectedSubtotal - estimatedDiscount);
  const adjustableAdmission = (excludeAdmissionItems && !admissionIdFilter) ? null : admissionRecords.find((admission) =>
    (!admissionIdFilter || String(getId(admission)) === String(admissionIdFilter)) &&
    canAdjustAdmissionCharges(admission)
  );
  const admissionForFilter = admissionIdFilter
    ? admissionRecords.find((admission) => String(getId(admission)) === String(admissionIdFilter))
    : null;
  const consultationAdmission = admissionForFilter
    ? admissionForFilter.consultationId ? admissionForFilter : null
    : admissionRecords.find((admission) => admission.consultationId);
  const antenatalAdmission = admissionForFilter
    ? admissionForFilter.antenatalId ? admissionForFilter : null
    : admissionRecords.find((admission) => admission.antenatalId);
  const admissionForDisplay = (excludeAdmissionItems && !admissionIdFilter) ? null : (consultationAdmission || antenatalAdmission);

  const handleGenerateBill = async () => {
    if (selectedItems.length === 0) {
      toast.error('Select at least one item to generate a bill');
      return;
    }

    const admissionCounts = new Map();
    const selectedAdmissionCounts = new Map();
    items
      .filter((item) => item.parentType === 'admission')
      .forEach((item) => admissionCounts.set(item.parentId, (admissionCounts.get(item.parentId) || 0) + 1));
    selectedItems
      .filter((item) => item.parentType === 'admission')
      .forEach((item) => selectedAdmissionCounts.set(item.parentId, (selectedAdmissionCounts.get(item.parentId) || 0) + 1));
    for (const [admissionId, selectedCount] of selectedAdmissionCounts) {
      if (selectedCount !== admissionCounts.get(admissionId)) {
        toast.error('Select all admission charges for an admission together.');
        return;
      }
    }

    setGenerating(true);
    try {
      // Check if any parent order has unselected items so we don't mark the whole order as billed prematurely
      const parentCounts = items.reduce((acc, it) => {
        const pKey = `${it.parentType}:${it.parentId}`;
        acc[pKey] = (acc[pKey] || 0) + 1;
        return acc;
      }, {});
      const selectedParentCounts = selectedItems.reduce((acc, it) => {
        const pKey = `${it.parentType}:${it.parentId}`;
        acc[pKey] = (acc[pKey] || 0) + 1;
        return acc;
      }, {});

      const itemDetail = selectedItems.map((it) => {
        const pKey = `${it.parentType}:${it.parentId}`;
        const isPartial = (selectedParentCounts[pKey] || 0) < (parentCounts[pKey] || 0);
        const qty = Number(it.quantity) || 1;
        const price = Number(it.price) || 0;
        return {
          code: it.code,
          description: it.description,
          quantity: qty,
          price,
          total: qty * price,
          ...(it.serviceChargeId && { serviceChargeId: it.serviceChargeId }),
          ...(it.investigationId && { investigationId: it.investigationId }),
          ...(it.prescriptionId && { prescriptionId: it.prescriptionId }),
          ...(it.inventoryId && { inventoryId: it.inventoryId }),
          ...(it.admissionId && { admissionId: it.admissionId }),
          ...(it.appointmentId && { appointmentId: it.appointmentId }),
          ...(it.surgeryId && { surgeryId: it.surgeryId }),
          ...(it.regimenSummary && { regimenSummary: it.regimenSummary }),
          ...(isPartial && { isPartial: true }),
        };
      });

      await createBilling(patientId, {
        itemDetail,
        ...(dependantId && { dependantId }),
      });

      toast.success(
        isHmoMode
          ? 'Bill generated! You can now approve or reject the selected items below.'
          : 'Bill generated! You can now collect payment below.'
      );
      if (onBillGenerated) {
        await onBillGenerated();
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to generate bill'));
      // Someone else has billed some of these since the page opened: show the bills as they are now
      if (err?.response?.status === 409) {
        await onBillGenerated?.();
        await loadPendingItems({ preserveSelection: true, silent: true });
      }
    } finally {
      setGenerating(false);
    }
  };

  const admissionBanner = hiddenAdmissionGroups.length > 0 && (
    <div className="mb-4 rounded-xl border border-info/40 bg-info/10 p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="text-sm">
        <p className="font-semibold">This patient has an admission.</p>
        <p className="text-base-content/70">
          {hiddenAdmissionGroups.reduce((sum, group) => sum + group.count, 0)} admission item(s) (about ₦
          {Math.round(hiddenAdmissionGroups.reduce((sum, group) => sum + group.total, 0)).toLocaleString()}) are billed and paid on the admission page.
        </p>
      </div>
      {hiddenAdmissionGroups.map((group) => (
        <button
          key={group.admissionId}
          type="button"
          className="btn btn-info btn-sm"
          onClick={() => {
            const admission = admissionRecords.find(
              (record) => String(getId(record)) === String(group.admissionId)
            );
            if (
              admission &&
              !hasPlacementReview(admission) &&
              !isProcedureLinkedAdmission(admission)
            ) {
              setAdmissionAwaitingPlacement(admission);
              return;
            }
            navigate(admissionPagePath ? admissionPagePath(group.admissionId) : `/cashier/admissions/${group.admissionId}`);
          }}
        >
          Open admission billing
        </button>
      ))}
    </div>
  );

  const admissionPlacementModal = admissionAwaitingPlacement && (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="admission-placement-title">
      <div className="modal-box">
        <h3 id="admission-placement-title" className="text-lg font-bold">
          Waiting for nurse placement confirmation
        </h3>
        <p className="mt-3 text-sm text-base-content/80">
          The nurse must confirm the ward, bed, and admission charges before a regular admission bill can be generated.
          You can close this message and continue managing other bills on this patient page.
        </p>
        <div className="modal-action">
          <button type="button" className="btn btn-primary" onClick={() => setAdmissionAwaitingPlacement(null)}>
            Stay on patient details
          </button>
        </div>
      </div>
      <button
        type="button"
        className="modal-backdrop"
        aria-label="Close placement confirmation message"
        onClick={() => setAdmissionAwaitingPlacement(null)}
      />
    </div>
  );

  if (!loading && items.length === 0 && !adjustableAdmission) {
    return <>{admissionBanner}{admissionPlacementModal}</>;
  }

  return (
    <>
    {admissionBanner}
    {admissionPlacementModal}
    <div className="bg-base-100 rounded-xl shadow-lg p-6 mb-6 min-w-0 border border-primary/20">
      <div
        className="flex flex-wrap items-center justify-between gap-3 cursor-pointer select-none"
        onClick={() => setIsOpen((v) => !v)}
      >
        <div className="flex items-center gap-3">
          <span className="text-primary">
            {isOpen ? <FaChevronDown className="w-4 h-4" /> : <FaChevronRight className="w-4 h-4" />}
          </span>
          <div>
            <h3 className="text-xl font-bold text-primary flex items-center gap-2">
              <FaCheckSquare className="w-5 h-5" />
              Pending Orders Ready for Billing
              <span className="badge badge-primary badge-sm">{items.length}</span>
            </h3>
            <p className="text-xs text-base-content/60">
              {isHmoMode
                ? 'Select the items to process for HMO approval, then click Generate Bill before making decisions.'
                : 'Select the items the patient wants to pay for, then click Generate Bill before collecting payment.'}
            </p>
            {admissionForDisplay?.reason && (
              <div className="mt-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
                <p className="text-xs font-semibold text-base-content/70">
                  {admissionForDisplay.antenatalId ? 'Antenatal admission reason' : 'Doctor’s reason for admission'}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-base-content">{admissionForDisplay.reason}</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
          {!isHmoMode && (
            <span className="text-sm font-semibold text-base-content">
              Selected: ₦{estimatedNetTotal.toLocaleString()}
            </span>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={loading || generating || updatingAdmissionCharges}
            onClick={loadPendingItems}
          >
            Refresh items
          </button>
          {adjustableAdmission && (
            <button
              type="button"
              className="btn btn-outline btn-sm gap-2"
              disabled={updatingAdmissionCharges || generating}
              onClick={() => openAdmissionChargeModal(adjustableAdmission)}
            >
              <FaPlus className="w-3 h-3" />
              Add admission charge
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm gap-2"
            disabled={generating || selectedItems.length === 0}
            onClick={handleGenerateBill}
          >
            {generating ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              <FaFileInvoice className="w-3.5 h-3.5" />
            )}
            Generate Bill ({selectedItems.length})
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="mt-4 space-y-4">
          {!isHmoMode && pendingDiscount && (
            <div className="alert bg-warning/10 border border-warning/30 text-sm py-2.5 px-4 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-warning-content">
                <FaTag className="w-4 h-4 text-warning" />
                <span>
                  <strong>
                    Discount from {pendingDiscount.approvedByName ? `${pendingDiscount.approvedByName} (${pendingDiscount.approvedRole})` : pendingDiscount.approvedRole}:
                  </strong>{' '}
                  {pendingDiscount.discountType === 'percentage'
                    ? `${pendingDiscount.discountValue}% off`
                    : `₦${Number(pendingDiscount.discountValue).toLocaleString()} off`}
                  {pendingDiscount.discountReason ? ` (${pendingDiscount.discountReason})` : ''}
                </span>
              </div>
              <span className="text-xs font-semibold text-warning">
                Applied automatically when you Generate Bill (-₦{estimatedDiscount.toLocaleString()})
              </span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-6 gap-2 text-base-content/60">
              <span className="loading loading-spinner loading-sm" />
              <span className="text-sm">Loading pending orders...</span>
            </div>
          ) : (
            <div className="overflow-x-auto w-full min-w-0 border border-base-200 rounded-lg">
              <table className="table table-sm w-full">
                <thead className="bg-base-200/60">
                  <tr>
                    <th className="w-10">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          className="checkbox checkbox-primary checkbox-sm"
                          checked={allBillableSelected}
                          disabled={billableItems.length === 0}
                          ref={(el) => {
                            if (el) el.indeterminate = someSelected;
                          }}
                          onChange={toggleSelectAll}
                          title="Select All"
                        />
                        <span className="text-xs font-semibold">All</span>
                      </label>
                    </th>
                    <th>Category</th>
                    <th>Description</th>
                    <th className="text-center">Qty</th>
                    {!isHmoMode && <th className="text-right">Unit Price</th>}
                    {!isHmoMode && <th className="text-right">Total</th>}
                    {!isHmoMode && <th className="text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => {
                    const checked =
                      !it.awaitingPlacementReview &&
                      !it.awaitingProcedurePrice &&
                      !it.awaitingServiceChargePrice &&
                      !it.awaitingPharmacist &&
                      selectedKeys.has(it.key);
                    const lineTotal = Number(it.price || 0) * Number(it.quantity || 1);
                    return (
                      <tr
                        key={it.key}
                        className={`cursor-pointer hover:bg-base-200/40 ${!checked ? 'opacity-50' : ''}`}
                        onClick={() => toggleItem(it.key)}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="checkbox checkbox-primary checkbox-sm"
                            checked={checked}
                            disabled={
                              it.awaitingPlacementReview ||
                              it.awaitingProcedurePrice ||
                              it.awaitingServiceChargePrice ||
                              it.awaitingPharmacist
                            }
                            onChange={() => toggleItem(it.key)}
                          />
                        </td>
                        <td>
                          <span className="badge badge-outline badge-xs font-semibold">
                            {it.surgeryId ? 'Procedure Fee' : it.code}
                          </span>
                        </td>
                        <td>
                          <div className="font-medium text-base-content">
                            {it.displayTitle || it.description}
                          </div>
                          {it.awaitingPlacementReview && (
                            <span className="badge badge-warning badge-xs mt-0.5">
                              Waiting for nurse placement review
                            </span>
                          )}
                          {it.awaitingProcedurePrice && (
                            <span className="badge badge-error badge-xs mt-0.5">
                              Missing billable surgical service charge
                            </span>
                          )}
                          {it.awaitingPharmacist && (
                            <span className="badge badge-warning badge-xs mt-0.5">Waiting for pharmacy</span>
                          )}
                          {it.awaitingServiceChargePrice && (
                            <span className="badge badge-error badge-xs mt-0.5">
                              Missing or inactive investigation service charge
                            </span>
                          )}
                          {it.regimenSummary && (
                            <div className="text-xs text-base-content/60 mt-0.5">
                              {it.regimenSummary}
                            </div>
                          )}
                          <MedicationAvailabilityBadge
                            availability={it.availability}
                            pharmacistVerified={it.isPharmacistVerified}
                          />
                        </td>
                        <td className="text-center">
                          {it.quantity}{it.quantityUnit ? ` ${it.quantityUnit}${Number(it.quantity) === 1 ? '' : 's'}` : ''}
                        </td>
                        {!isHmoMode && <td className="text-right">₦{Number(it.price || 0).toLocaleString()}</td>}
                        {!isHmoMode && <td className="text-right font-semibold">₦{lineTotal.toLocaleString()}</td>}
                        {!isHmoMode && (
                          <td className="text-right" onClick={(e) => e.stopPropagation()}>
                            {it.parentType === 'admission' &&
                              it.admissionItemIndex !== undefined &&
                              adjustableAdmission &&
                              String(getId(adjustableAdmission)) === String(it.parentId) &&
                              (adjustableAdmission.admissions || []).length > 1 && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs text-error"
                                  title="Remove this admission charge"
                                  disabled={updatingAdmissionCharges || generating}
                                  onClick={() => removeAdmissionCharge(it)}
                                >
                                  <FaTrash />
                                </button>
                              )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-base-200 text-sm">
            <div className="text-base-content/70">
              {selectedItems.length} of {items.length} item(s) selected
              {items.length - selectedItems.length > 0 && (
                <span className="ml-2 text-xs text-warning">
                  ({items.length - selectedItems.length} unselected item(s) will remain pending)
                </span>
              )}
            </div>
            <div className="flex items-center gap-4">
              {!isHmoMode && estimatedDiscount > 0 && (
                <span className="text-base-content/60 line-through">
                  ₦{selectedSubtotal.toLocaleString()}
                </span>
              )}
              {!isHmoMode && (
                <span className="text-lg font-bold text-primary">
                  Bill Total: ₦{estimatedNetTotal.toLocaleString()}
                </span>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm gap-2"
                disabled={generating || selectedItems.length === 0}
                onClick={handleGenerateBill}
              >
                {generating ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <FaFileInvoice className="w-3.5 h-3.5" />
                )}
                Generate Bill
              </button>
            </div>
          </div>
        </div>
      )}
      <AdmissionModal
        isOpen={isAdmissionChargeModalOpen}
        onClose={() => {
          setIsAdmissionChargeModalOpen(false);
          setAdmissionForChargeEdit(null);
        }}
        patientId={patientId}
        dependantId={dependantId}
        admission={admissionForChargeEdit}
        cashierMode
        onAdmissionCreated={() => loadPendingItems()}
      />
    </div>
    </>
  );
};

export default PendingUnbilledItemsCard;

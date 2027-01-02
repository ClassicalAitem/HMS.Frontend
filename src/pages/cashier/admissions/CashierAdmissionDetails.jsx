import { formatPaymentDestinations } from '@/utils/paymentDestination';
import WhatChanged from '@/components/patient-details/WhatChanged';
import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { CashierLayout } from '@/layouts/cashier';
import { FaBed, FaFileInvoice, FaTag } from 'react-icons/fa';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { fetchPatientById, clearCurrentPatient } from '../../../store/slices/patientsSlice';
import { findUnbilledTests } from '@/utils/billLineMatch';
import toast from 'react-hot-toast';
import apiClient from '@/services/api/apiClient';
import admissionApi from '@/services/api/admissionApi';
import { getBillingsByAdmissionId, getAllReceipts, createReceipt } from '@/services/api/billingAPI';
import { getInvestigationByPatientId } from '@/services/api/investigationRequestAPI';
import { getPrescriptionByPatientId } from '@/services/api/prescriptionsAPI';
import { getServiceCharges } from '@/services/api/serviceChargesAPI';
import { getAllWards } from '@/services/api/wardAPI';
import { ReceiptModal, AdjustDiscountModal } from '@/components/modals';
import SendPatientModal from '@/components/modals/SendPatientModal';
import { formatNigeriaDate, formatNigeriaTime, formatNigeriaDateTime } from '@/utils/formatDateTimeUtils';
import PatientDetailsCard from '@/components/common/PatientDetailsCard';
import KolakLoader from '@/components/common/KolakLoader';
import PaymentHmoStatusBadge from '@/components/common/PaymentHmoStatusBadge';
import PendingUnbilledItemsCard from '@/components/cashier/PendingUnbilledItemsCard';
import MedicationAvailabilityBadge from '@/components/common/MedicationAvailabilityBadge';
import { getPrescriptionAvailabilityForBillingItem, refreshBillingItemAvailability } from '@/utils/prescriptionAvailability';
import { useLivePrescriptions } from '@/hooks/useLivePrescriptions';

const getRecordId = (value) => {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return value?.id || value?._id || '';
};

const hasPlacementReview = (admission) => {
  const bedNumber = String(admission?.placementBedNumber || admission?.bedNumber || '').trim()
  return Boolean(
    (admission?.placementConfirmedAt || admission?.confirmedAt) &&
    (admission?.placementWardId || admission?.wardId || admission?.wardName || admission?.ward) &&
    bedNumber &&
    !bedNumber.toLowerCase().includes('unassigned')
  )
}

const isProcedureLinkedAdmission = (admission) =>
  Boolean(admission?.surgeryId || admission?.isProcedureLinked || admission?.coveredByProcedure)

const CashierAdmissionDetails = () => {
  const { admissionId } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { currentPatient, isLoading: patientLoading } = useAppSelector((state) => state.patients);
  const { user } = useAppSelector((state) => state.auth);
  const userRole = String(user?.role || user?.accountType || '').toLowerCase().trim().replace(/[_ ]/g, '-');
  const isMedicalDirector = ['medical-director', 'super-admin', 'developer', 'superadmin'].includes(userRole);
  const discountApproverLabel = ['super-admin', 'superadmin'].includes(userRole)
    ? 'Super Admin'
    : userRole === 'developer'
    ? 'Developer'
    : userRole === 'admin'
    ? 'Admin'
    : 'Medical Director';

  const [loading, setLoading] = useState(true);
  const [admission, setAdmission] = useState(null);
  const [wards, setWards] = useState([]);
  const [wardsLoadError, setWardsLoadError] = useState('');
  const [ledgerItems, setLedgerItems] = useState([]);
  const [unbilledGroups, setUnbilledGroups] = useState({ labs: [], ivs: [], treatments: [], blood: [] });
  const [billings, setBillings] = useState([]);
  const [receipts, setReceipts] = useState([]);
  
  const [openRow, setOpenRow] = useState(null);
  const [showAllReceipts, setShowAllReceipts] = useState(false);
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [selectedBillingId, setSelectedBillingId] = useState(null);
  const [selectedBilling, setSelectedBilling] = useState(null);

  const toggleRow = (id) => {
    setOpenRow(openRow === id ? null : id);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const admRes = await admissionApi.getAdmissionById(admissionId);
      const admData = admRes?.data || admRes;
      setAdmission(admData);
      if (!hasPlacementReview(admData) && !isProcedureLinkedAdmission(admData)) return;

      if (admData.patientId) {
        const admissionDependantId = getRecordId(admData.dependantId || admData.dependant);
        const belongsToAdmissionSubject = (record) => {
          const recordDependantId = getRecordId(record?.dependantId || record?.dependant);
          return admissionDependantId
            ? recordDependantId === admissionDependantId
            : !recordDependantId;
        };
        dispatch(fetchPatientById(admData.patientId));
        
        // Fetch Bills for Admission
        const billsRes = await getBillingsByAdmissionId(admissionId);
        let allBillings = Array.isArray(billsRes.data?.data || billsRes.data) ? (billsRes.data?.data || billsRes.data) : [];
        
        let masterBillItems = [];
        let admissionReceipts = [];
        const billsWithPayments = await Promise.all(allBillings.map(async (bill) => {
          const billId = bill.id || bill._id;
          if (!billId) return { ...bill, paidAmount: 0 };
          const receiptsRes = await getAllReceipts({ billingId: billId });
          const billReceipts = receiptsRes.data?.data || receiptsRes.data || [];
          const safeReceipts = Array.isArray(billReceipts) ? billReceipts : [];
          admissionReceipts.push(...safeReceipts);
          const paidAmount = safeReceipts.reduce((sum, r) => sum + Number(r.amountPaid || 0), 0);
          return { ...bill, paidAmount };
        }));
        
        allBillings = billsWithPayments;
        setBillings(billsWithPayments);
        admissionReceipts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        setReceipts(admissionReceipts);

        allBillings.forEach(bill => {
          (bill.itemDetails || []).forEach(item => {
            if (
              String(item.admissionId || '') === String(admissionId) ||
              (admData.surgeryId && String(item.surgeryId || '') === String(admData.surgeryId)) ||
              (admData.appointmentId && String(item.appointmentId || '') === String(admData.appointmentId)) ||
              String(bill.id || bill._id) === String(admData.billId || '')
            ) {
              masterBillItems.push({
                ...item,
                billId: bill.id || bill._id,
                isBilled: true,
                paymentStatus: bill.isCleared ? 'paid' : (item.paymentStatus || 'pending')
              });
            }
          });
        });

        // Fetch Unbilled items (labs, IVs, treatments)
        let unbilledLabs = [];
        let unbilledIvs = [];
        let unbilledTreatments = [];

        const [labsResult, chargesResult, prescriptionsResult] = await Promise.allSettled([
          getInvestigationByPatientId(admData.patientId),
          getServiceCharges(),
          getPrescriptionByPatientId(admData.patientId),
        ]);
        if (labsResult.status === 'rejected') throw labsResult.reason;
        if (chargesResult.status === 'rejected') throw chargesResult.reason;
        const labsRes = labsResult.value;
        const chargesRes = chargesResult.value;
        const rawLabs = Array.isArray(labsRes?.data ?? labsRes) ? (labsRes?.data ?? labsRes) : [];
        const rawCharges = chargesRes?.data?.data ?? chargesRes?.data ?? chargesRes;
        const serviceCharges = Array.isArray(rawCharges) ? rawCharges : rawCharges?.data || [];
        const rawPrescriptions = prescriptionsResult.status === 'fulfilled'
          ? prescriptionsResult.value?.data?.data ?? prescriptionsResult.value?.data ?? prescriptionsResult.value ?? []
          : [];
        const prescriptions = Array.isArray(rawPrescriptions) ? rawPrescriptions : [];
        if (prescriptionsResult.status === 'rejected') {
          console.error('CashierAdmissionDetails: failed to load prescription availability', prescriptionsResult.reason);
        }
        const findCharge = (name, chargeId) => {
          if (chargeId) {
            return serviceCharges.find(
              charge =>
                String(charge.id || charge._id) === String(chargeId) &&
                String(charge.status || 'active').toLowerCase() === 'active'
            ) || null;
          }
          const normalizedName = String(name || '').trim().toLowerCase();
          if (!normalizedName) return null;
          return serviceCharges.find(charge => {
            const chargeName = String(charge.service || charge.name || '').trim().toLowerCase();
            return String(charge.status || 'active').toLowerCase() === 'active' &&
              chargeName &&
              (chargeName === normalizedName || chargeName.includes(normalizedName) || normalizedName.includes(chargeName));
          });
        };

        rawLabs
          .filter(l => {
            if (l.isBilled || l.procedureCoverage || String(l.admissionId || '') !== String(admissionId)) return false;
            if (!belongsToAdmissionSubject(l)) return false;
            // Orders from the admitting consultation / antenatal visit are billed in "Pending Orders" above.
            if (l.wardRoundId) return true;
            const fromAntenatal = admData.antenatalId && String(l.antenatalId || '') === String(admData.antenatalId);
            const fromConsultation = admData.consultationId && String(l.consultationId || '') === String(admData.consultationId);
            return !fromAntenatal && !fromConsultation;
          })
          .forEach(l => {
            const tests = Array.isArray(l.tests) && l.tests.length > 0 ? l.tests : [{ name: l.testName || l.type || 'Investigation' }];
            const isRadiology = /radiology|scan|sonography/i.test(String(l.type || ''));
            // Part of a request can be on a bill already
            findUnbilledTests(l, tests, allBillings).forEach(test => {
              const testName = typeof test === 'string' ? test : test?.name || test?.code || l.type || 'Investigation';
              const serviceChargeId = test?.serviceChargeId || l.serviceChargeId;
              const charge = test?.isCustom && !serviceChargeId
                ? null
                : findCharge(testName, serviceChargeId);
              const configuredPrice = charge
                ? (charge.isBillable === false ? 0 : charge.amount ?? charge.price)
                : serviceChargeId
                  ? undefined
                  : test?.isCustom
                    ? test?.price ?? l.price
                    : undefined;
              const hasConfiguredPrice = configuredPrice !== undefined && configuredPrice !== null &&
                !(typeof configuredPrice === 'string' && !configuredPrice.trim()) &&
                Number.isFinite(Number(configuredPrice));
              const price = hasConfiguredPrice ? Number(configuredPrice) : 0;
              unbilledLabs.push({
                code: isRadiology ? 'RAD' : 'LAB',
                description: `${testName} (${isRadiology ? 'Scan' : 'Lab Test'})`,
                quantity: 1,
                unitPrice: price,
                price,
                total: price,
                isBilled: false,
                category: isRadiology ? 'Radiology / Scan' : 'Laboratory',
                serviceChargeId: serviceChargeId || charge?.id || charge?._id || null,
                investigationId: l._id || l.id,
                hasConfiguredPrice,
                orderedAt: l.createdAt,
              });
            });
          });

        const ivRes = await apiClient.get(`/iv-fluid/patient/${admData.patientId}`, { params: { dependantId: admissionDependantId || undefined } });
        const ivs = Array.isArray(ivRes.data?.data || ivRes.data) ? (ivRes.data?.data || ivRes.data) : [];
        ivs.filter(i =>
          !i.isBilled &&
          String(i.admissionId || '') === String(admissionId) &&
          belongsToAdmissionSubject(i)
        ).forEach(i => {
          unbilledIvs.push({
            description: `${i.fluidType} (IV Fluid)`,
            quantity: i.volume || 1, unitPrice: i.price || 0, price: i.price || 0, total: (i.price || 0) * (i.volume || 1),
            isBilled: false, category: 'IV Fluid', ivFluidOrderId: i._id || i.id,
            orderedAt: i.createdAt,
          });
        });

        const tRes = await apiClient.get(`/dispense/treatment-bill/preview/${admissionId}`);
        const treats = tRes.data?.data?.itemDetails || [];
        treats.forEach(t => {
          unbilledTreatments.push({
            ...t,
            isBilled: false,
            isTreatment: true,
            orderedAt: t.servedAt,
          });
        });

        let unbilledBlood = [];
        const bRes = await apiClient.get(`/blood-transfusion/patient/${admData.patientId}`, { params: { dependantId: admissionDependantId || undefined } });
        const bloodOrders = Array.isArray(bRes.data?.data || bRes.data) ? (bRes.data?.data || bRes.data) : [];
        bloodOrders.filter(b =>
          !b.isBilled &&
          String(b.admissionId || '') === String(admissionId) &&
          belongsToAdmissionSubject(b)
        ).forEach(b => {
          const units = Number(b.units) || 1;
          const price = Number(b.amount) ? Number(b.amount) / units : 0;
          const total = Number(b.amount) || (price * units);
          unbilledBlood.push({
            code: 'BLOOD_TRANSFUSION',
            description: `${units} unit(s) of ${b.bloodGroup || 'Blood'} (${b.serviceName || 'Blood Transfusion'}) - Billed Separately`,
            quantity: units,
            unitPrice: price,
            price,
            total,
            isBilled: false,
            category: 'Blood Bank',
            bloodTransfusionOrderId: b._id || b.id,
            orderedAt: b.createdAt,
          });
        });

        setLedgerItems(masterBillItems.map((item) => ({
          ...item,
          ...getPrescriptionAvailabilityForBillingItem(item, prescriptions),
        })));
        setUnbilledGroups({
          labs: unbilledLabs,
          ivs: unbilledIvs,
          treatments: unbilledTreatments,
          blood: unbilledBlood
        });
      }
    } catch (error) {
      console.error("Failed to load admission details:", error);
      toast.error(
        error?.response?.data?.message ||
          error?.response?.data?.error ||
          error?.message ||
          "Failed to load admission details."
      );
    } finally {
      setLoading(false);
    }
  };

  const admissionPatientId = admission?.patientId;
  useLivePrescriptions({ patientId: admissionPatientId, dependantId: getRecordId(admission?.dependantId || admission?.dependant) }, async () => {
    const res = await getPrescriptionByPatientId(admissionPatientId).catch(() => null);
    const list = res?.data?.data ?? res?.data ?? res;
    if (!Array.isArray(list)) return;
    setLedgerItems((prev) => prev.map((item) => refreshBillingItemAvailability(item, list)));
  });

  useEffect(() => {
    fetchData();
    return () => {
      dispatch(clearCurrentPatient());
    };
  }, [admissionId, dispatch]);

  useEffect(() => {
    let active = true;
    const loadWards = async () => {
      try {
        const response = await getAllWards();
        const payload = response?.data?.data ?? response?.data ?? response ?? [];
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.wards)
            ? payload.wards
            : null;
        if (!list) throw new Error('Ward response was not a list');
        if (active) setWards(list);
      } catch (error) {
        console.error('Failed to load wards for cashier admission details:', error);
        if (active) setWardsLoadError('The ward name could not be loaded.');
      }
    };

    loadWards();
    return () => {
      active = false;
    };
  }, []);

  const handleReceiptSubmit = async (receiptData) => {
    try {
      const receiptPayload = {
        ...receiptData,
        dependantId: admission?.dependantId || null,
      };

      await toast.promise(
        createReceipt(selectedBillingId, receiptPayload),
        {
          loading: 'Submitting receipt...',
          success: 'Receipt submitted successfully!',
          error: (e) => e?.response?.data?.message || 'Error submitting receipt.',
        }
      );

      setIsReceiptModalOpen(false);
      fetchData(); // refresh data
    } catch (error) {
      console.error(error);
    }
  };

  // Ward medicines (and the IV fluids / blood they include) are billed by the treatment-bill
  // route, which prices them on the server. Everything else goes on a normal bill with exactly
  // the same item fields as before. One click creates both when both are waiting.
  const generateUnbilledBill = async () => {
    const treatmentItems = unbilledGroups.treatments;
    const otherItems = unbilledOtherItems;
    const missingPrice = unbilledGroups.labs.find(item => !item.hasConfiguredPrice);
    if (missingPrice) {
      toast.error(`No service charge price is configured for ${missingPrice.description}.`);
      return;
    }
    if (!treatmentItems.length && !otherItems.length) return;

    setGenerating(true);
    const toastId = toast.loading('Generating bill...');
    let created = 0;
    try {
      if (otherItems.length > 0) {
        const subtotal = otherItems.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
        const billData = {
          patientId: admission.patientId,
          dependantId: admission.dependantId,
          itemDetail: otherItems.map(item => ({
            code: item.code || item.category || 'MISC',
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            price: item.price,
            total: item.total,
            category: item.category,
            serviceChargeId: item.serviceChargeId || undefined,
            admissionId: admissionId,
            investigationId: item.investigationId || undefined,
            ivFluidOrderId: item.ivFluidOrderId,
            bloodTransfusionOrderId: item.bloodTransfusionOrderId,
            paymentStatus: 'pending'
          })),
          subtotalAmount: subtotal,
          discountAmount: 0,
          totalAmount: subtotal
        };
        await apiClient.post(`/billing/create/${admission.patientId}`, billData);
        created += 1;
      }
      if (treatmentItems.length > 0) {
        await apiClient.post(`/dispense/treatment-bill/${admissionId}`, { discountAmount: 0 });
        created += 1;
      }
      toast.success(created > 1 ? 'Bills generated successfully!' : 'Bill generated successfully!', { id: toastId });
      setIsGenerateOpen(false);
    } catch (error) {
      toast.error(
        (created > 0 ? 'Part of the bill was generated, but the rest failed: ' : '') +
          (error?.response?.data?.message || error?.response?.data?.error || 'Failed to generate bill.'),
        { id: toastId }
      );
    } finally {
      setGenerating(false);
      fetchData();
    }
  };

  const groupedBillings = useMemo(() => {
    const groups = {};
    const unbilled = [];

    ledgerItems.forEach(item => {
      if (item.billId) {
        if (!groups[item.billId]) {
          const parentBill = billings.find(b => String(b.id || b._id) === String(item.billId));
          groups[item.billId] = {
            id: item.billId,
            createdAt: parentBill?.createdAt,
            totalAmount: parentBill?.totalAmount || 0,
            outstandingBill: parentBill?.isCleared ? 0 : (parentBill?.outstandingBill || parentBill?.totalAmount || 0),
            raisedBy: parentBill?.raisedBy || { firstName: 'Unknown', lastName: '', accountType: '' },
            isCleared: parentBill?.isCleared || false,
            itemDetails: []
          };
        }
        groups[item.billId].itemDetails.push(item);
      } else {
        unbilled.push(item);
      }
    });

    const result = Object.values(groups).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    if (unbilledGroups.treatments.length > 0) {
      result.unshift({
        id: 'unbilled_treatments', pseudo: true, createdAt: null,
        totalAmount: unbilledGroups.treatments.reduce((acc, curr) => acc + (curr.total || curr.price || 0), 0),
        outstandingBill: unbilledGroups.treatments.reduce((acc, curr) => acc + (curr.total || curr.price || 0), 0),
        raisedBy: { firstName: 'System', lastName: '(Treatments)', accountType: 'Auto' },
        isCleared: false, itemDetails: unbilledGroups.treatments
      });
    }
    
    if (unbilledGroups.ivs.length > 0) {
      result.unshift({
        id: 'unbilled_ivs', pseudo: true, createdAt: null,
        totalAmount: unbilledGroups.ivs.reduce((acc, curr) => acc + (curr.total || curr.price || 0), 0),
        outstandingBill: unbilledGroups.ivs.reduce((acc, curr) => acc + (curr.total || curr.price || 0), 0),
        raisedBy: { firstName: 'System', lastName: '(IV Fluids)', accountType: 'Auto' },
        isCleared: false, itemDetails: unbilledGroups.ivs
      });
    }

    if (unbilledGroups.labs.length > 0) {
      result.unshift({
        id: 'unbilled_labs', pseudo: true, createdAt: null,
        totalAmount: unbilledGroups.labs.reduce((acc, curr) => acc + (curr.total || curr.price || 0), 0),
        outstandingBill: unbilledGroups.labs.reduce((acc, curr) => acc + (curr.total || curr.price || 0), 0),
        raisedBy: { firstName: 'System', lastName: '(Labs)', accountType: 'Auto' },
        isCleared: false, itemDetails: unbilledGroups.labs
      });
    }

    if (unbilledGroups.blood && unbilledGroups.blood.length > 0) {
      result.unshift({
        id: 'unbilled_blood', pseudo: true, createdAt: null,
        totalAmount: unbilledGroups.blood.reduce((acc, curr) => acc + (curr.total || curr.price || 0), 0),
        outstandingBill: unbilledGroups.blood.reduce((acc, curr) => acc + (curr.total || curr.price || 0), 0),
        raisedBy: { firstName: 'Blood Bank', lastName: '(Transfusions)', accountType: 'Separate from Procedure' },
        isCleared: false, itemDetails: unbilledGroups.blood
      });
    }

    return result;
  }, [ledgerItems, billings, unbilledGroups]);

  // IV fluids and blood that the treatment bill already includes are not listed (or billed) twice.
  const unbilledOtherItems = useMemo(() => {
    const inTreatmentBill = (field) => new Set(
      unbilledGroups.treatments.map((item) => item[field]).filter(Boolean).map(String)
    );
    const treatmentIvIds = inTreatmentBill('ivFluidOrderId');
    const treatmentBloodIds = inTreatmentBill('bloodTransfusionOrderId');
    return [
      ...unbilledGroups.labs,
      ...unbilledGroups.ivs.filter((item) => !treatmentIvIds.has(String(item.ivFluidOrderId))),
      ...(unbilledGroups.blood || []).filter((item) => !treatmentBloodIds.has(String(item.bloodTransfusionOrderId))),
    ];
  }, [unbilledGroups]);
  const unbilledItems = useMemo(
    () => [...unbilledOtherItems, ...unbilledGroups.treatments].sort(
      (a, b) => new Date(b.orderedAt || 0) - new Date(a.orderedAt || 0)
    ),
    [unbilledOtherItems, unbilledGroups]
  );
  const unbilledTotal = unbilledItems.reduce((sum, item) => sum + (Number(item.total ?? item.price) || 0), 0);

  const isViewingDependant = Boolean(admission?.dependantId);
  const admissionDependant = useMemo(() => {
    if (!isViewingDependant) return null;
    const patientRecord = currentPatient || admission?.patient || {};
    return admission?.dependant ||
      patientRecord.dependants?.find(
        (dependant) => String(dependant.id || dependant._id) === String(admission.dependantId)
      ) ||
      null;
  }, [admission, currentPatient, isViewingDependant]);

  const summarySubject = useMemo(() => {
    const p = currentPatient || admission?.patient || {};
    const subject = isViewingDependant ? admissionDependant || {} : p;
    return {
      id: subject.id || subject._id || (isViewingDependant ? admission?.dependantId : undefined),
      fullName: `${subject.firstName || ''} ${subject.lastName || ''}`.trim() || subject.name || 'Unknown',
      gender: subject.gender,
      phone: subject.phone || subject.phoneNumber || p.phone || p.phoneNumber,
      hospitalId: p.hospitalId,
      status: subject.status || 'Admitted',
      statusSenderName: subject.statusSenderName,
      statusUser: subject.statusUser,
      updatedAt: subject.updatedAt,
      hmos: Array.isArray(p.hmos)
        ? p.hmos.filter((h) => isViewingDependant
          ? String(h.dependantId || '') === String(admission?.dependantId)
          : !h.dependantId)
        : [],
      relationshipType: subject.relationshipType || null,
      dob: subject.dob || subject.dateOfBirth || subject.birthDate,
      cardType: subject.cardType || p.cardType,
      familyName: subject.familyName || p.familyName,
      companyName: subject.companyName || p.companyName,
    };
  }, [currentPatient, admission, admissionDependant, isViewingDependant]);

  const placementWardId = String(
    admission?.placementWardId || admission?.wardId || admission?.suggestedWardId || ''
  ).trim();
  const placementWard = wards.find((ward) => (
    String(ward.id || ward._id || '').trim().toLowerCase() === placementWardId.toLowerCase()
  ));
  const placementWardName =
    admission?.placementWardName ||
    (typeof admission?.placementWard === 'object' && admission.placementWard?.name) ||
    placementWard?.name ||
    admission?.suggestedWardName ||
    admission?.wardName ||
    (typeof admission?.ward === 'string' ? admission.ward : '') ||
    (placementWardId ? `Ward ID ${placementWardId}` : 'Ward not specified');
  const placementBedNumber = String(
    admission?.placementBedNumber || admission?.bedNumber || ''
  ).trim().replace(/^bed\s*/i, '');

  const totalOutstanding = billings.reduce((sum, bill) => {
    if (bill.isCleared) return sum;
    const outstanding = Number(bill.outstandingBill) || 0;
    return sum + (outstanding > 0 ? outstanding : Number(bill.totalAmount || 0));
  }, 0);
  const findBilling = (id) => billings.find((b) => String(b.id || b._id) === String(id)) || null;
  const issuedBills = groupedBillings.filter((bill) => !bill.pseudo);

  if (loading || patientLoading) {
    return (
      <CashierLayout>
         <KolakLoader fullscreen />
      </CashierLayout>
    );
  }

  if (
    admission &&
    !hasPlacementReview(admission) &&
    !isProcedureLinkedAdmission(admission)
  ) {
    return (
      <CashierLayout>
        <section className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="placement-pending-title">
          <div className="modal-box">
            <h2 id="placement-pending-title" className="text-lg font-bold">
              Waiting for nurse placement confirmation
            </h2>
            <p className="mt-3 text-sm text-base-content/80">
              A nurse must review the admission plan and confirm the proposed ward and bed before regular admission billing can proceed.
              This review does not reserve a bed or admit the patient.
            </p>
            <div className="modal-action">
              <button className="btn btn-primary" onClick={() => navigate(-1)}>
                Return to previous page
              </button>
            </div>
          </div>
          <button className="modal-backdrop" aria-label="Return to previous page" onClick={() => navigate(-1)} />
        </section>
      </CashierLayout>
    );
  }

  return (
    <CashierLayout>
      <div className="mb-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-regular text-base-content mb-6">
            Admission Ledger
          </h2>
          <div className="flex flex-wrap gap-2">
            {admission?.patientId && (
              <SendPatientModal
                patientId={admission.patientId}
                patient={currentPatient || admission.patient}
                defaultDependantId={admission.dependantId || null}
                defaultDependantLabel={summarySubject.fullName}
                lockSubject
                buttonLabel="Send Patient"
                onUpdated={() => navigate('/cashier/admissions')}
                allowedRoles={[
                  'nurse',
                  'doctor',
                  'medical-director',
                  'pharmacist',
                  'medical-laboratory',
                  'labtechnician',
                  'hmo',
                  'sonographer',
                ]}
              />
            )}
            {admission?.patientId && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => navigate(admission.dependantId
                  ? `/cashier/patient-details/${admission.patientId}/dependant/${admission.dependantId}`
                  : `/cashier/patient-details/${admission.patientId}`)}
                title="Outpatient bills, receipts and patient credit"
              >
                Patient
              </button>
            )}
            <button className="btn btn-outline btn-sm" onClick={() => navigate('/cashier/admissions')}>
              ← Back to Admissions
            </button>
          </div>
        </div>

        <PatientDetailsCard
          patient={currentPatient || admission?.patient}
          summarySubject={summarySubject}
          isViewingDependant={isViewingDependant}
        />

        {(admission?.placementConfirmedAt || admission?.confirmedAt) && (
          <section className="my-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
            <div className="flex items-start gap-3">
              <FaBed className="mt-1 shrink-0 text-primary" />
              <div>
                <h3 className="font-semibold">
                  {admission.confirmedAt ? 'Nurse-confirmed ward placement' : 'Ward placement suggested by nurse'}
                </h3>
                <p className="mt-1 text-sm">
                  <strong>Ward:</strong> {placementWardName}
                  {' · '}
                  <strong>Bed:</strong> {placementBedNumber ? `Bed ${placementBedNumber}` : 'Not specified'}
                </p>
                {wardsLoadError && !placementWard && (
                  <p className="mt-1 text-xs text-warning">{wardsLoadError}</p>
                )}
                {!admission.confirmedAt && (
                  <p className="mt-1 text-xs text-base-content/60">
                    This is a proposed placement for billing; the bed is not reserved. Nursing will finalize admission after payment.
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {admission?.paymentWaiver?.status === 'approved' && (
          <section className="mb-4 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm">
            <p className="font-semibold">Approved to admit without payment</p>
            <p className="text-base-content/70">
              {`By ${admission.paymentWaiver.approvedByName || 'the approver'}`}
              {admission.paymentWaiver.approvedByRole ? ` (${String(admission.paymentWaiver.approvedByRole).replace(/-/g, ' ')})` : ''}
              {admission.paymentWaiver.reason ? ` · ${admission.paymentWaiver.reason}` : ''}
              . The bill still stands; collect payment when the family can pay.
            </p>
          </section>
        )}

        {admission && (
          <PendingUnbilledItemsCard
            patientId={admission.patientId}
            dependantId={admission.dependantId || null}
            billings={billings}
            onBillGenerated={fetchData}
            admissionIdFilter={admissionId}
          />
        )}

        {/* Procedure Coverage Banner */}
        {(admission?.coveredByProcedure || admission?.isProcedureLinked) && (
          <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 mt-6 flex items-start gap-3">
            <span className="text-xl">🏥</span>
            <div>
              <h4 className="font-bold text-primary text-sm">
                Surgical Procedure Covered Admission ({admission.procedureName || 'Procedure'})
              </h4>
              <p className="text-xs text-base-content/80 mt-0.5">
                Procedure-linked medications, consumables, and the post-operative ward stay are covered at ₦0.
                Blood products and specialized transfusions are billed separately from the procedure money.
              </p>
              {admission.manualBilling?.map((period) => (
                <p key={period.startedAt} className="mt-1 text-sm font-semibold">
                  Billed under the admission from {formatNigeriaDateTime(period.startedAt)}
                  {period.stoppedAt ? ` to ${formatNigeriaDateTime(period.stoppedAt)}` : ' until now'}. Items used in this time are charged.
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Unbilled items used on the ward: one list, one Generate Bill */}
        {unbilledItems.length > 0 && (
          <div className="bg-base-100 rounded-xl shadow-lg p-6 mt-6 min-w-0 border border-primary/20">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-primary flex items-center gap-2">
                  Unbilled Items
                  <span className="badge badge-primary badge-sm">{unbilledItems.length}</span>
                </h3>
                <p className="text-xs text-base-content/60">
                  Labs, scans, medicines and other items used on the ward that are not billed yet.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-base-content">
                  Total: ₦{unbilledTotal.toLocaleString()}
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm gap-2"
                  disabled={generating}
                  onClick={() => setIsGenerateOpen(true)}
                >
                  <FaFileInvoice className="w-3.5 h-3.5" />
                  Generate Bill
                </button>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto w-full min-w-0 border border-base-200 rounded-lg">
              <table className="table table-sm w-full">
                <thead className="bg-base-200/60">
                  <tr>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Date & Time</th>
                    <th className="text-center">Qty</th>
                    <th className="text-right">Unit Price</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {unbilledItems.map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        <span className="badge badge-outline badge-xs font-semibold">{item.category || 'Other'}</span>
                      </td>
                      <td>
                        <div className="font-medium text-base-content">{item.description}</div>
                        {unbilledGroups.labs.includes(item) && !item.hasConfiguredPrice && (
                          <span className="badge badge-error badge-xs mt-0.5">No service charge price set</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-xs text-base-content/70">
                        {item.orderedAt ? formatNigeriaDateTime(item.orderedAt) : '—'}
                      </td>
                      <td className="text-center">{item.quantity}</td>
                      <td className="text-right">₦{Number(item.price || item.unitPrice || 0).toLocaleString()}</td>
                      <td className="text-right font-medium">₦{Number(item.total ?? item.price ?? 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Outstanding Bills */}
        <div className="bg-base-100 rounded-xl shadow-lg p-6 mb-6 mt-6 min-w-0">
          <h3 className="text-xl font-bold text-primary mb-4">
            Admission Billings
          </h3>
          <div className="overflow-x-auto w-full min-w-0">
            <table className="table w-full">
              <thead>
                <tr>
                  <th></th>
                  <th>Date & Time</th>
                  <th>Total amount</th>
                  <th>Outstanding Bills</th>
                  <th>Raised By</th>
                  <th>Role</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {issuedBills.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-base-content/50">
                      No billing records found.
                    </td>
                  </tr>
                ) : issuedBills.map((bill) => {
                  const source = findBilling(bill.id);
                  const discount = Number(source?.discountAmount) || 0;
                  return (
                  <React.Fragment key={bill.id}>
                    <tr className="text-sm hover:bg-base-50 transition-colors">
                      <td
                        onClick={() => toggleRow(bill.id)}
                        className="cursor-pointer select-none"
                        title={openRow === bill.id ? "Collapse" : "Expand"}
                      >
                        {openRow === bill.id ? "▼" : "▶"}
                      </td>
                      <td className="font-medium">
                        {bill.pseudo ? <span className="badge badge-ghost">Unbilled</span> : formatNigeriaDateTime(bill.createdAt)}
                      </td>
                      <td>
                        ₦ {Number(bill.totalAmount).toLocaleString()}
                        {discount > 0 && (
                          <div className="text-xs text-base-content/60">
                            {`Discount ₦${discount.toLocaleString()}`}
                            {(source?.discountApprovedBy || source?.discountApprovedRole) &&
                              ` · by ${[source.discountApprovedBy, source.discountApprovedRole && `(${source.discountApprovedRole})`].filter(Boolean).join(' ')}`}
                          </div>
                        )}
                      </td>
                      <td className={bill.outstandingBill > 0 ? "text-error font-medium" : "text-success"}> 
                        ₦ {Number(bill.outstandingBill).toLocaleString()}
                      </td>
                      <td className="text-success">{bill.raisedBy?.firstName} {bill.raisedBy?.lastName}</td>
                      <td className="text-success">{bill.raisedBy?.accountType || 'Auto'}</td>
                      <td>
                        {bill.isCleared ? (
                          <button className="btn btn-sm btn-ghost" disabled>Completed</button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setIsReceiptModalOpen(true);
                                setSelectedBillingId(bill.id);
                              }}
                              className="btn btn-sm btn-ghost"
                            >
                              Pay now
                            </button>
                            {isMedicalDirector && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBilling(source || bill);
                                  setIsDiscountModalOpen(true);
                                }}
                                className="btn btn-xs btn-outline btn-warning gap-1"
                                title="Medical Director: Grant or adjust discount"
                              >
                                <FaTag className="w-2.5 h-2.5" />
                                <span>{discount > 0 ? 'Edit Discount' : 'Discount'}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>

                    {openRow === bill.id && (
                      <tr>
                        <td colSpan={7} className="bg-base-200">
                          <div className="p-3">
                            <div className="mb-3 text-sm flex items-center justify-between">
                              <p>Total: ₦{Number(bill.totalAmount).toLocaleString()}</p>
                              {!bill.pseudo && (
                                <span className="badge badge-primary font-semibold text-xs ml-4">
                                  🏥 Inpatient / Admission Bill
                                </span>
                              )}
                            </div>
                            <h4 className="font-semibold mb-2">Item Details</h4>
                            <table className="table w-full bg-base-100 rounded-lg shadow-sm">
                              <thead>
                                <tr className="bg-base-200">
                                  <th>Description</th>
                                  <th>Category</th>
                                  <th>Date</th>
                                  <th>Price</th>
                                  <th>Qty</th>
                                  <th>Total</th>
                                  <th>Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {bill.itemDetails.map((item, idx) => (
                                  <tr key={idx}>
                                    <td>
                                      <p>{item.description}</p>
                                      {item.prescriptionId && (
                                        <MedicationAvailabilityBadge
                                          availability={item.availability}
                                          pharmacistVerified={item.pharmacistVerified}
                                        />
                                      )}
                                    </td>
                                    <td><span className="badge badge-xs badge-outline">{item.category || 'N/A'}</span></td>
                                    <td className="text-xs text-base-content/70">
                                      {item.createdAt ? formatNigeriaDateTime(item.createdAt) : (bill.pseudo ? 'Unbilled' : formatNigeriaDateTime(bill.createdAt))}
                                    </td>
                                    <td>₦ {Number(item.price || item.unitPrice || 0).toLocaleString()}</td>
                                    <td>{item.quantity}</td>
                                    <td>₦ {Number(item.total || item.price || 0).toLocaleString()}</td>
                                    <td>
                                      <PaymentHmoStatusBadge
                                        size="xs"
                                        hmoStatus={item.hmoStatus}
                                        paymentStatus={bill.isCleared ? 'paid' : (item.paymentStatus || (bill.pseudo ? 'unpaid' : 'pending'))}
                                        hasHmo={Boolean(summarySubject?.hmos?.length > 0 || item.hmoStatus)}
                                        isPaid={Boolean(bill.isCleared || item.paymentStatus === 'paid' || item.hmoStatus === 'approved')}
                                      />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-4 pt-4 border-t border-base-300 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-error"></span>
              <span className="text-error font-semibold">Outstanding Balance: ₦{totalOutstanding.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Payment History */}
        <div className="bg-base-100 rounded-xl shadow-lg p-6 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-bold text-primary">Admission Receipt History</h3>
          </div>
          <div className="overflow-x-auto w-full min-w-0">
            <table className="table w-full">
              <thead className="bg-base-200">
                <tr className="text-xs text-base-content/60 uppercase tracking-wide">
                  <th>Receipt Reference</th>
                  <th>Date</th>
                  <th>Amount Paid</th>
                  <th>Method</th>
                  <th>Destination</th>
                  <th>Status</th>
                  <th>Paid By</th>
                  <th>Cashier</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {(showAllReceipts ? receipts : receipts.slice(0, 3)).map((payment, index) => {
                  const date = formatNigeriaDate(payment.createdAt);
                  const time = formatNigeriaTime(payment.createdAt);

                  return (
                    <tr key={index} className="text-sm">
                      <td className="font-medium">
                        <button
                          onClick={() => navigate(`/cashier/receipt-details/${payment.id}`, { state: { receiptData: payment } })}
                          className="text-primary hover:underline cursor-pointer"
                        >
                          {payment.reference}
                        </button>
                      </td>
                      <td>{date}</td>
                      <td>₦ {Number(payment.amountPaid).toLocaleString()}</td>
                      <td>{payment.paymentMethod}</td>
                      <td>{formatPaymentDestinations(payment)}</td>
                      <td>
                        <span className={`badge badge-sm ${
                          payment.status === "paid" ? "badge-success" :
                          payment.status === "pending" ? "badge-info" :
                          "badge-neutral"
                        }`}>
                          {payment.status}
                        </span>
                      </td>
                      <td>{payment.paidBy}</td>
                      <td>{payment.cashier?.firstName} {payment.cashier?.lastName}</td>
                      <td>{time}</td>
                    </tr>
                  );
                })}
                {receipts.length === 0 && (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-base-content/50">
                      No receipt records found for this admission.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {receipts.length > 3 && !showAllReceipts && (
            <div className="mt-4 flex justify-center">
              <button onClick={() => setShowAllReceipts(true)} className="btn btn-outline btn-primary btn-sm">
                View All ({receipts.length} receipts)
              </button>
            </div>
          )}

          {showAllReceipts && receipts.length > 3 && (
            <div className="mt-4 flex justify-center">
              <button onClick={() => setShowAllReceipts(false)} className="btn btn-outline btn-sm">
                Show Less
              </button>
            </div>
          )}
        </div>

        <WhatChanged patientId={admission?.patientId} dependantId={admission?.dependantId} />

        <ReceiptModal
          isOpen={isReceiptModalOpen}
          onClose={() => setIsReceiptModalOpen(false)}
          billingId={selectedBillingId}
          billing={findBilling(selectedBillingId)}
          bill={findBilling(selectedBillingId)}
          patientId={admission?.patientId}
          onSubmit={handleReceiptSubmit}
          onCreditApplied={fetchData}
        />

        <AdjustDiscountModal
          isOpen={isDiscountModalOpen}
          onClose={() => setIsDiscountModalOpen(false)}
          billing={selectedBilling}
          patientName={summarySubject.fullName !== 'Unknown' ? summarySubject.fullName : isViewingDependant ? 'Dependant' : 'Admission Patient'}
          approverRole={discountApproverLabel}
          onSuccess={fetchData}
        />

        {isGenerateOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={(e) => { if (e.target === e.currentTarget && !generating) setIsGenerateOpen(false); }}>
            <div className="w-full max-w-md space-y-4 rounded-lg bg-base-100 p-5 shadow-xl">
              <div>
                <h3 className="text-lg font-semibold">Generate Admission Bill</h3>
                <p className="text-sm text-base-content/60">
                  {unbilledItems.length} item{unbilledItems.length === 1 ? '' : 's'} · Subtotal: ₦{unbilledTotal.toLocaleString()}
                </p>
              </div>
              <p className="rounded-lg bg-base-200 p-3 text-xs text-base-content/70">
                Discounts are given by the Medical Director, Super Admin, HR or Admin. If one was saved for this patient, it is applied automatically when the bill is generated. The Medical Director can also add a discount on the bill afterwards.
              </p>
              {unbilledGroups.treatments.length > 0 && unbilledOtherItems.length > 0 && (
                <p className="text-xs text-base-content/60">
                  Ward medicines go on their own bill, so this creates two bills.
                </p>
              )}
              <p className="text-sm font-semibold">Amount due: ₦{unbilledTotal.toLocaleString()}</p>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-ghost" onClick={() => setIsGenerateOpen(false)} disabled={generating}>Cancel</button>
                <button type="button" className="btn btn-primary" onClick={generateUnbilledBill} disabled={generating}>
                  {generating ? <span className="loading loading-spinner loading-xs" /> : null}
                  Generate Bill
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </CashierLayout>
  );
};

export default CashierAdmissionDetails;

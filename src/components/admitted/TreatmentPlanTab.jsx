import React, { useState, useEffect, useMemo } from 'react';
import { hmosForSubject } from '@/utils/hmo';
import {
  FaPills,
  FaCheckCircle,
  FaNotesMedical,
  FaSyringe,
  FaCalendarDay,
  FaBed,
  FaBoxOpen,
  FaPlus,
  FaCheck,
  FaUndoAlt,
  FaSearch,
  FaClock,
} from 'react-icons/fa';
import api from '@/services/api/apiClient';
import toast from 'react-hot-toast';
import { administerMedication, getMedicationAdministrations } from '@/services/api/nurseAPI';
import { updatePrescription } from '@/services/api/prescriptionsAPI';
import {
  dispenseMedicationSlot,
  dispenseMedicationBatch,
  returnMedicationBatch,
  getMedicationDispenseSlots,
  orderTreatmentConsumables,
  getTreatmentConsumables,
  getTreatmentConsumableNurses,
  dispenseTreatmentConsumables,
  returnTreatmentConsumables,
} from '@/services/api/dispensesAPI';
import {
  createInventory,
  getInventories,
  reduceInventory,
  restockInventory,
} from '@/services/api/inventoryAPI';
import { getBillingsByAdmissionId } from '@/services/api/billingAPI';
import PaymentHmoStatusBadge from '@/components/common/PaymentHmoStatusBadge';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import { ALL_FORMS, InventoryFormModal } from '@/components/modals/InventoryFormModal';
import MedicationStockAdjustmentModal from './MedicationStockAdjustmentModal';
import ScheduleMedicationModal from './ScheduleMedicationModal';
import { formatStock, isLowStock } from '@/utils/stockLabel';
import { isLineForMedicine } from '@/utils/medicineLine';

const TIME_SLOTS = ['Morning', 'Midday', 'Afternoon', 'Evening', 'Night', 'Overnight'];
const SLOT_TIMINGS = { Morning: '08:00', Midday: '12:00', Afternoon: '16:00', Evening: '20:00', Night: '22:00', Overnight: '02:00' };
const REACTIVATION_WINDOW_MS = 4 * 60 * 60 * 1000;

const getFrequencyCount = (frequency) => {
  const normalized = String(frequency || '').toLowerCase();
  if (normalized === 'stat') return 1;
  if (normalized === 'dly' || normalized === 'mane' || normalized === 'nocte') return 1;
  if (normalized === 'b.d' || normalized === 'bd') return 2;
  if (normalized === 'tds') return 3;
  if (normalized === 'qds') return 4;
  const intervalHours = Number.parseFloat(normalized.match(/(\d+(?:\.\d+)?)\s*h(?:ly)?/)?.[1] || '');
  if (Number.isFinite(intervalHours) && intervalHours > 0) {
    return Math.min(Math.ceil(24 / intervalHours), TIME_SLOTS.length);
  }
  const number = Number.parseInt(normalized.match(/\d+/)?.[0] || '', 10);
  return Number.isFinite(number) ? Math.min(number, TIME_SLOTS.length) : TIME_SLOTS.length;
};

// "5 days" -> 5, "1 week" -> 7, unparseable -> fallback
const parseDurationDays = (duration) => {
  if (!duration) return 3;
  const str = String(duration).toLowerCase();
  const num = parseInt(str.match(/\d+/)?.[0], 10);
  if (!Number.isSafeInteger(num) || num <= 0) return 3;
  const multiplier = str.includes('year') ? 365 : str.includes('month') ? 30 : str.includes('week') ? 7 : 1;
  const days = num * multiplier;
  return Number.isSafeInteger(days) ? days : 3;
};

const isSameDay = (a, b) => {
  if (!a || !b) return false;
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
};

const getLocalDateKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const addDays = (date, n) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};

const getId = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (value.$oid) return String(value.$oid);
  if (value._id) return getId(value._id);
  if (value.id) return getId(value.id);
  return '';
};

const getTreatmentMedications = (prescription) =>
  (prescription?.medications || [])
    .map((medication, index) => ({ medication, index }));

const getInventoryRecords = (response) => {
  const records = response?.data?.data ?? response?.data ?? response ?? [];
  return Array.isArray(records) ? records : [];
};

const getMedicationInventoryCandidates = (medication, inventoryRecords) => {
  const inventoryId = getId(medication?.inventoryId);
  if (inventoryId) {
    const linkedRecord = inventoryRecords.find((item) => getId(item) === inventoryId);
    if (linkedRecord) return [linkedRecord];
  }

  const medicationName = String(medication?.drugName || '').trim().toLowerCase();
  if (!medicationName) return [];

  let candidates = inventoryRecords.filter(
    (item) => String(item?.name || item?.itemName || '').trim().toLowerCase() === medicationName
  );
  const medicationForm = String(medication?.form || medication?.dosageForm || '').trim().toLowerCase();
  if (medicationForm) {
    const formMatches = candidates.filter(
      (item) => String(item?.form || '').trim().toLowerCase() === medicationForm
    );
    if (formMatches.length) candidates = formMatches;
  }
  const medicationStrength = String(medication?.strength || '').trim().toLowerCase();
  if (medicationStrength) {
    const strengthMatches = candidates.filter(
      (item) => String(item?.strength || '').trim().toLowerCase() === medicationStrength
    );
    if (strengthMatches.length) candidates = strengthMatches;
  }
  return candidates;
};

const getInventoryFormForMedication = (medication) => {
  const form = String(
    medication?.form || medication?.dosageForm || medication?.medicationType || ''
  ).trim().toLowerCase();
  const matchingForm = ALL_FORMS.find((option) => option.toLowerCase() === form);
  if (matchingForm) return matchingForm;

  const commonForms = {
    tablet: 'Tablet',
    capsule: 'Capsule',
    syrup: 'Syrup',
    injection: 'Injection',
    infusion: 'Infusion',
    cream: 'Cream',
    ointment: 'Ointment',
    drops: 'Drops',
    suspension: 'Suspension',
    solution: 'Solution',
    gutt: 'Gutt',
  };
  return commonForms[form] || '';
};

const TreatmentPlanTab = ({ admissionId, isPharmacy = false, isNurse = true, isDoctor = false, readOnly = false }) => {
  const canManage = !isPharmacy && !readOnly;
  // Returns stay open to the pharmacy after discharge, so stock counts stay right
  const canDispense = isPharmacy && !readOnly;
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [activeSlot, setActiveSlot] = useState(null);
  const [manualQuantity, setManualQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scheduleModalData, setScheduleModalData] = useState({
    isOpen: false,
    prescription: null,
    medication: null,
    medicationIndex: 0,
  });

  // State for dispense/administer records tracking
  const [administrations, setAdministrations] = useState([]);
  const [dispenses, setDispenses] = useState([]);

  // State for Consumables
  const [treatmentConsumables, setTreatmentConsumables] = useState([]);
  const [showConsumablesModal, setShowConsumablesModal] = useState(false);
  const [selectedConsumables, setSelectedConsumables] = useState([]);
  const [consumableSearch, setConsumableSearch] = useState('');
  const [selectedConsumableOrderIds, setSelectedConsumableOrderIds] = useState([]);
  const [showBulkConsumablesModal, setShowBulkConsumablesModal] = useState(false);
  const [treatmentConsumableNurses, setTreatmentConsumableNurses] = useState([]);
  const [loadingConsumableNurses, setLoadingConsumableNurses] = useState(false);
  const [selectedDispenseNurseId, setSelectedDispenseNurseId] = useState('');
  const [bulkDispensingConsumables, setBulkDispensingConsumables] = useState(false);
  const [returningConsumableOrder, setReturningConsumableOrder] = useState(null);
  const [returningNurseId, setReturningNurseId] = useState('');
  const [consumableReturnQuantities, setConsumableReturnQuantities] = useState({});
  const [savingConsumableReturn, setSavingConsumableReturn] = useState(false);
  const [selectedPrescriptionId, setSelectedPrescriptionId] = useState('');
  const [consumableNotes, setConsumableNotes] = useState('');
  const [isStatOrder, setIsStatOrder] = useState(false);
  const [inventoryList, setInventoryList] = useState([]);
  const [loadingInventory, setLoadingInventory] = useState(false);
  const [medicationInventory, setMedicationInventory] = useState([]);
  const [loadingMedicationInventory, setLoadingMedicationInventory] = useState(false);
  const [medicationInventoryLoadError, setMedicationInventoryLoadError] = useState(false);
  const [stockAdjustmentItem, setStockAdjustmentItem] = useState(null);
  const [inventoryBatchSelection, setInventoryBatchSelection] = useState(null);
  const [creatingInventoryForMedication, setCreatingInventoryForMedication] = useState(null);
  const [savingStockAdjustment, setSavingStockAdjustment] = useState(false);
  const [submittingConsumables, setSubmittingConsumables] = useState(false);
  const [issuingMedicationBatch, setIssuingMedicationBatch] = useState(false);
  const [returningMedicationBatch, setReturningMedicationBatch] = useState(false);
  const [pendingMedicationBatch, setPendingMedicationBatch] = useState(null);

  // Billing and HMO status state
  const [billings, setBillings] = useState([]);
  const [patientHmo, setPatientHmo] = useState(null);
  const [updatingPrescriptionId, setUpdatingPrescriptionId] = useState(null);
  const [pendingCompletionPrescriptionId, setPendingCompletionPrescriptionId] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const activePrescriptions = useMemo(
    () => prescriptions.filter(
      (prescription) =>
        !['completed', 'cancelled'].includes(String(prescription?.status || '').toLowerCase()) &&
        getTreatmentMedications(prescription).length > 0
    ),
    [prescriptions]
  );

  const completedPrescriptions = useMemo(
    () => prescriptions.filter(
      (prescription) =>
        String(prescription?.status || '').toLowerCase() === 'completed' &&
        getTreatmentMedications(prescription).length > 0
    ),
    [prescriptions]
  );
  const firstActiveMedication = activePrescriptions.length
    ? getTreatmentMedications(activePrescriptions[0])[0]
    : null;

  const handleCompleteTreatmentPlan = (e, prescriptionId) => {
    e.preventDefault();
    e.stopPropagation();
    if (!prescriptionId || updatingPrescriptionId) return;
    setPendingCompletionPrescriptionId(prescriptionId);
  };

  const confirmCompleteTreatmentPlan = async () => {
    const prescriptionId = pendingCompletionPrescriptionId;
    if (!prescriptionId || updatingPrescriptionId) return;
    try {
      setUpdatingPrescriptionId(prescriptionId);
      const res = await updatePrescription(prescriptionId, { status: 'completed' });
      const updated = res?.data ?? res ?? {};
      setPrescriptions((prev) =>
        prev.map((p) =>
          getId(p) === prescriptionId
            ? {
                ...p,
                status: 'completed',
                completedById: updated.completedById || p.completedById,
                completedByName: updated.completedByName || p.completedByName,
                completedAt: updated.completedAt || new Date().toISOString(),
              }
            : p
        )
      );
      setPendingCompletionPrescriptionId(null);
      toast.success('Treatment plan marked as completed');
    } catch (error) {
      console.error('Failed to complete treatment plan:', error);
      toast.error(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          'Failed to complete treatment plan'
      );
    } finally {
      setUpdatingPrescriptionId(null);
    }
  };

  const handleReactivateTreatmentPlan = async (e, prescription) => {
    e.preventDefault();
    e.stopPropagation();
    const prescriptionId = getId(prescription);
    if (!prescriptionId || updatingPrescriptionId) return;
    const completedAt = prescription.completedAt
      ? new Date(prescription.completedAt).getTime()
      : Number.NaN;
    if (
      !Number.isFinite(completedAt) ||
      completedAt > now ||
      now - completedAt >= REACTIVATION_WINDOW_MS
    ) {
      toast.error('Treatment plans can only be reactivated within 4 hours of completion');
      return;
    }
    if (!window.confirm('Return this treatment plan to active status?')) return;

    try {
      setUpdatingPrescriptionId(prescriptionId);
      await updatePrescription(prescriptionId, { status: 'pending' });
      setPrescriptions((prev) =>
        prev.map((prescription) =>
          getId(prescription) === prescriptionId
            ? { ...prescription, status: 'pending' }
            : prescription
        )
      );
      toast.success('Treatment plan returned to active plans');
    } catch (error) {
      console.error('Failed to reactivate treatment plan:', error);
      toast.error(
        error?.response?.data?.error ||
          error?.response?.data?.message ||
          'Failed to reactivate treatment plan'
      );
    } finally {
      setUpdatingPrescriptionId(null);
    }
  };

  const fetchData = async () => {
    if (!admissionId) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const endpoint = (isPharmacy || isDoctor)
        ? `/admission/${admissionId}/prescriptions`
        : `/nurse/admissions/${admissionId}/prescriptions`;
      const response = await api.get(endpoint);
      const data = response.data?.data || response.data || [];
      setPrescriptions(data);

      const [adminRecords, dispenseRecords, consumableRecords, billsRes, admissionRes] = await Promise.all([
        getMedicationAdministrations(admissionId).catch(() => []),
        getMedicationDispenseSlots(admissionId).catch(() => []),
        getTreatmentConsumables(admissionId).catch((error) => {
          console.error('Failed to load treatment consumable history:', error);
          toast.error(error?.response?.data?.message || 'Failed to load consumable order history.');
          return [];
        }),
        getBillingsByAdmissionId(admissionId).catch(() => []),
        api.get(`/admission/${admissionId}`).catch(() => null),
      ]);

      setAdministrations(Array.isArray(adminRecords) ? adminRecords : []);
      setDispenses(Array.isArray(dispenseRecords) ? dispenseRecords : []);
      setTreatmentConsumables(Array.isArray(consumableRecords) ? consumableRecords : []);

      const rawBills = billsRes?.data?.data ?? billsRes?.data ?? billsRes ?? [];
      setBillings(Array.isArray(rawBills) ? rawBills : []);

      const admData = admissionRes?.data?.data ?? admissionRes?.data ?? admissionRes;
      const patientData = admData?.patient;
      const hmos = hmosForSubject(patientData, admData?.dependantId);
      setPatientHmo(hmos.length > 0 ? hmos[0] : null);
    } catch (error) {
      console.error('Failed to load treatment plans:', error);
      toast.error('Failed to load treatment plans.');
    } finally {
      setLoading(false);
    }
  };

  const getMedicationPaymentStatus = (prescription, med) => {
    const pId = getId(prescription);

    let hmoStatus = med?.hmoStatus || prescription?.hmoStatus || null;
    let paymentStatus = med?.paymentStatus || prescription?.paymentStatus || null;
    let isPaid = Boolean(med?.isPaid || prescription?.isPaid);

    // Look for matching item in admission bills
    for (const bill of billings) {
      const items = bill.itemDetails || [];
      const match = items.find((item) => {
        if (item.prescriptionId && item.prescriptionId === pId) {
          if (!item.description) return true;
          return isLineForMedicine(item, med, prescription.medications);
        }
        return String(item.description || '').toLowerCase().includes(String(med.drugName || '').toLowerCase());
      });

      if (match) {
        if (match.hmoStatus) hmoStatus = match.hmoStatus;
        if (match.paymentStatus) paymentStatus = match.paymentStatus;
        if (match.hmoStatus === 'approved' || match.paymentStatus === 'paid' || match.isCleared || bill.isCleared) {
          isPaid = true;
        }
        break;
      }
    }

    const hasHmo = Boolean(patientHmo || hmoStatus);
    if (!hmoStatus && hasHmo) {
      hmoStatus = 'pending'; // awaiting HMO decision
    }
    if (!paymentStatus) {
      paymentStatus = isPaid ? 'paid' : 'unpaid';
    } else if (isPaid) {
      paymentStatus = 'paid';
    }

    return { hmoStatus, paymentStatus, isPaid, hasHmo };
  };

  const getConsumablePaymentStatus = (order) => {
    const orderId = getId(order);
    let hmoStatus = order?.hmoStatus || null;
    let paymentStatus = order?.paymentStatus || null;
    let isPaid = Boolean(order?.isPaid);

    for (const bill of billings) {
      const items = bill.itemDetails || [];
      const match = items.find((item) =>
        (item.treatmentPlanConsumableOrderId && item.treatmentPlanConsumableOrderId === orderId) ||
        (order.billingId && (bill.id === order.billingId || bill._id === order.billingId))
      );

      if (match) {
        if (match.hmoStatus) hmoStatus = match.hmoStatus;
        if (match.paymentStatus) paymentStatus = match.paymentStatus;
        if (match.hmoStatus === 'approved' || match.paymentStatus === 'paid' || match.isCleared || bill.isCleared) {
          isPaid = true;
        }
        break;
      }
    }

    const hasHmo = Boolean(patientHmo || hmoStatus);
    if (!hmoStatus && hasHmo) {
      hmoStatus = 'pending'; // awaiting HMO decision
    }
    if (!paymentStatus) {
      paymentStatus = isPaid ? 'paid' : 'unpaid';
    } else if (isPaid) {
      paymentStatus = 'paid';
    }

    return { hmoStatus, paymentStatus, isPaid, hasHmo };
  };

  useEffect(() => {
    fetchData();
  }, [admissionId, isPharmacy, isNurse, isDoctor]);

  const loadConsumablesInventory = async () => {
    try {
      setLoadingInventory(true);
      const res = await getInventories();
      const items = getInventoryRecords(res);
      setInventoryList(Array.isArray(items) ? items : []);
    } catch (err) {
      console.error('Failed to load inventory for consumables:', err);
      toast.error('Failed to load inventory items.');
    } finally {
      setLoadingInventory(false);
    }
  };

  useEffect(() => {
    if (!isPharmacy) return undefined;

    let isMounted = true;
    setLoadingMedicationInventory(true);
    setMedicationInventoryLoadError(false);
    getInventories()
      .then((response) => {
        const records = getInventoryRecords(response);
        if (!isMounted) return;
        setMedicationInventory(records);
        setInventoryList((current) => current.length ? current : records);
      })
      .catch((error) => {
        console.error('Failed to load medication stock availability:', error);
        if (isMounted) {
          setMedicationInventoryLoadError(true);
          toast.error('Failed to load medication stock availability.');
        }
      })
      .finally(() => {
        if (isMounted) setLoadingMedicationInventory(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isPharmacy]);

  useEffect(() => {
    if (
      showConsumablesModal &&
      inventoryList.length === 0 &&
      !(isPharmacy && loadingMedicationInventory)
    ) {
      loadConsumablesInventory();
    }
  }, [showConsumablesModal, inventoryList.length, isPharmacy, loadingMedicationInventory]);

  const handleOpenMedicationStock = (medication, candidates) => {
    if (candidates.length === 0) {
      setCreatingInventoryForMedication(medication);
    } else if (candidates.length === 1) {
      setStockAdjustmentItem(candidates[0]);
    } else {
      setInventoryBatchSelection({ medication, candidates });
    }
  };

  const handleStockAdjustment = async ({ mode, quantity, reason }) => {
    const inventoryId = getId(stockAdjustmentItem);
    if (!inventoryId) {
      toast.error('This inventory item is missing its ID. Refresh and try again.');
      return;
    }

    setSavingStockAdjustment(true);
    try {
      const currentStock = Number(stockAdjustmentItem.stock) || 0;
      const response = mode === 'restock'
        ? await restockInventory(inventoryId, { quantity })
        : await reduceInventory(inventoryId, {
          quantity,
          reason,
          currentStock,
          packSize: Number(stockAdjustmentItem.packSize) || 1,
        });
      const result = response?.data?.data ?? response?.data ?? response;
      const nextStock = Number.isFinite(Number(result?.stock))
        ? Number(result.stock)
        : mode === 'restock'
          ? currentStock + quantity
          : currentStock - quantity;
      const updatedItem = {
        ...stockAdjustmentItem,
        ...(result && typeof result === 'object' ? result : {}),
        stock: nextStock,
        status: nextStock === 0
          ? 'out_of_stock'
          : nextStock <= (Number(stockAdjustmentItem.reorderLevel) || 0)
            ? 'low_stock'
            : 'in_stock',
      };
      setMedicationInventory((current) =>
        current.map((item) => getId(item) === inventoryId ? updatedItem : item)
      );
      setInventoryList((current) =>
        current.map((item) => getId(item) === inventoryId ? updatedItem : item)
      );
      setStockAdjustmentItem(null);
      toast.success(mode === 'restock' ? 'Medication stock updated.' : 'Medication stock reduced.');
    } catch (error) {
      console.error('Failed to update medication stock:', error);
      toast.error(
        error?.response?.data?.message ||
          error?.response?.data?.error ||
          'Failed to update medication stock.'
      );
    } finally {
      setSavingStockAdjustment(false);
    }
  };

  const handleCreateMedicationInventory = async (payload) => {
    try {
      const response = await createInventory(payload);
      let records = getInventoryRecords(response);
      const createdRecord = response?.data?.data ?? response?.data ?? response;
      const item = createdRecord?.inventory ?? createdRecord;

      if (!getId(item)) {
        records = getInventoryRecords(await getInventories());
      } else {
        records = [...medicationInventory.filter((record) => getId(record) !== getId(item)), item];
      }

      setMedicationInventory(records);
      setInventoryList(records);
      setCreatingInventoryForMedication(null);
      toast.success('Medication added to inventory.');
    } catch (error) {
      console.error('Failed to add medication to inventory:', error);
      toast.error(
        error?.response?.data?.message ||
          error?.response?.data?.error ||
          'Failed to add medication to inventory.'
      );
    }
  };

  const filteredInventory = useMemo(() => {
    const q = consumableSearch.trim().toLowerCase();
    if (!q) return [];
    return inventoryList.filter((item) => {
      const name = String(item?.name || item?.itemName || '').toLowerCase();
      const form = String(item?.form || '').toLowerCase();
      return name.includes(q) || form.includes(q);
    });
  }, [inventoryList, consumableSearch]);

  const handleAddConsumableItem = (inv) => {
    const invId = getId(inv);
    const existingIndex = selectedConsumables.findIndex(
      (c) => (c.inventoryId && c.inventoryId === invId) || c.itemName.toLowerCase() === inv.name.toLowerCase()
    );

    if (existingIndex >= 0) {
      const updated = [...selectedConsumables];
      updated[existingIndex].quantity = (Number(updated[existingIndex].quantity) || 1) + 1;
      setSelectedConsumables(updated);
    } else {
      const packSize = Number(inv.packSize) || 1;
      const unitPrice = inv.sellingPrice ? Number(inv.sellingPrice) / packSize : 0;
      setSelectedConsumables([
        ...selectedConsumables,
        {
          inventoryId: invId,
          itemName: inv.name,
          quantity: 1,
          unitPrice,
          stock: inv.stock ?? 0,
          stockLabel: formatStock(inv),
          form: inv.form || inv.unit || 'units',
        },
      ]);
    }
  };

  const handleUpdateConsumableQuantity = (index, qty) => {
    const updated = [...selectedConsumables];
    const newQty = Math.max(1, parseInt(qty, 10) || 1);
    updated[index].quantity = newQty;
    setSelectedConsumables(updated);
  };

  const handleRemoveConsumableItem = (index) => {
    const updated = [...selectedConsumables];
    updated.splice(index, 1);
    setSelectedConsumables(updated);
  };

  const handleSubmitConsumablesOrder = async (e) => {
    e.preventDefault();
    if (!selectedConsumables.length) {
      toast.error('Please select at least one consumable item.');
      return;
    }

    try {
      setSubmittingConsumables(true);
      const payload = {
        items: selectedConsumables.map((item) => ({
          inventoryId: item.inventoryId,
          itemName: item.itemName,
          quantity: Number(item.quantity) || 1,
          unitPrice: item.unitPrice || 0,
        })),
        prescriptionId: selectedPrescriptionId || undefined,
        notes: consumableNotes.trim() || undefined,
        priority: isStatOrder ? 'stat' : 'normal',
        isStat: isStatOrder,
      };

      await orderTreatmentConsumables(admissionId, payload);
      toast.success(isStatOrder ? 'STAT order submitted!' : 'Treatment plan consumables ordered successfully!');
      setShowConsumablesModal(false);
      setSelectedConsumables([]);
      setConsumableSearch('');
      setConsumableNotes('');
      setSelectedPrescriptionId('');
      setIsStatOrder(false);
      fetchData();
    } catch (error) {
      console.error('Failed to order consumables:', error);
      toast.error(error?.response?.data?.error || 'Failed to order consumables.');
    } finally {
      setSubmittingConsumables(false);
    }
  };

  const loadTreatmentConsumableNurses = async () => {
    try {
      setLoadingConsumableNurses(true);
      const nurses = await getTreatmentConsumableNurses();
      if (!Array.isArray(nurses)) throw new Error('Nurse list response was invalid');
      setTreatmentConsumableNurses(nurses);
      return nurses;
    } catch (error) {
      console.error('Failed to load nurses for treatment consumables:', error);
      toast.error(error?.response?.data?.error || 'Failed to load nurses.');
      throw error;
    } finally {
      setLoadingConsumableNurses(false);
    }
  };

  const handleOpenBulkConsumablesModal = async () => {
    if (!selectedConsumableOrderIds.length) return;
    try {
      await loadTreatmentConsumableNurses();
      setSelectedDispenseNurseId('');
      setShowBulkConsumablesModal(true);
    } catch {
      return;
    }
  };

  const handleBulkDispenseConsumables = async (e) => {
    e.preventDefault();
    const orderIds = selectedPendingConsumableOrders.map((order) => getId(order));
    if (!selectedDispenseNurseId || orderIds.length === 0) return;
    try {
      setBulkDispensingConsumables(true);
      await dispenseTreatmentConsumables(orderIds, selectedDispenseNurseId);
      toast.success(`${orderIds.length} consumable order(s) dispensed to the selected nurse.`);
      setShowBulkConsumablesModal(false);
      setSelectedConsumableOrderIds([]);
      setSelectedDispenseNurseId('');
      await fetchData();
    } catch (error) {
      console.error('Failed to bulk dispense treatment consumables:', error);
      toast.error(error?.response?.data?.error || 'Failed to dispense the selected consumables.');
    } finally {
      setBulkDispensingConsumables(false);
    }
  };

  const handleOpenConsumableReturn = async (order) => {
    try {
      await loadTreatmentConsumableNurses();
      setReturningNurseId(getId(order.dispensedToNurseId));
      setConsumableReturnQuantities({});
      setReturningConsumableOrder(order);
    } catch {
      return;
    }
  };

  const handleReturnConsumableItems = async (e) => {
    e.preventDefault();
    if (!returningConsumableOrder || !returningNurseId) return;
    const items = Object.entries(consumableReturnQuantities)
      .map(([itemId, quantity]) => ({ itemId, quantity: Number(quantity) }))
      .filter((item) => Number.isFinite(item.quantity) && item.quantity > 0);
    if (!items.length) {
      toast.error('Enter a return quantity for at least one item.');
      return;
    }

    try {
      setSavingConsumableReturn(true);
      await returnTreatmentConsumables(getId(returningConsumableOrder), returningNurseId, items);
      toast.success('Returned consumables were added back to inventory.');
      setReturningConsumableOrder(null);
      setConsumableReturnQuantities({});
      await fetchData();
    } catch (error) {
      console.error('Failed to return treatment consumables:', error);
      toast.error(error?.response?.data?.error || 'Failed to record the consumable return.');
    } finally {
      setSavingConsumableReturn(false);
    }
  };

  const handleLogAction = async (e, slotOverride = null, doseOverride = null) => {
    e?.preventDefault();
    const slot = slotOverride || activeSlot;
    if (!slot) return;

    try {
      setIsSubmitting(true);

      const payload = {
        prescriptionId: slot.prescriptionId,
        ...(slot.medicationId ? { medicationId: slot.medicationId } : { medicationIndex: slot.medicationIndex }),
        ...(isPharmacy ? (manualQuantity ? { manualQuantity: Number(manualQuantity) } : {}) : { doseGiven: Number(doseOverride) }),
        ...(!isPharmacy && slot.dispenseSlotId ? { dispenseSlotId: slot.dispenseSlotId } : {}),
        notes: `${isPharmacy ? 'Dispensed' : 'Administered'} ${slot.slotName}, day ${slot.dayIdx + 1}${notes.trim() ? ` - ${notes.trim()}` : ''}`,
        ...(isPharmacy ? { dispensedAt: new Date().toISOString() } : { administeredAt: new Date().toISOString() }),
      };

      if (isPharmacy) {
        await dispenseMedicationSlot(admissionId, payload);
        toast.success('Dose dispensed successfully.');
        fetchData();
      } else {
        const response = await administerMedication(admissionId, payload);
        const administration =
          response?.data?.data ??
          response?.data ??
          response;
        const loggedAt = administration?.administeredAt || payload.administeredAt;
        setAdministrations((current) => [...current, administration]);
        setDispenses((current) =>
          current.map((dispense) =>
            getId(dispense) === slot.dispenseSlotId
              ? {
                  ...dispense,
                  quantityAdministered:
                    Number(dispense.quantityAdministered || 0) + Number(doseOverride),
                }
              : dispense
          )
        );
        setPrescriptions((current) =>
          current.map((prescription) => {
            if (getId(prescription) !== slot.prescriptionId) return prescription;
            return {
              ...prescription,
              medications: prescription.medications.map((medication, index) =>
                index === slot.medicationIndex
                  ? {
                      ...medication,
                      dosesGiven: Number(medication.dosesGiven || 0) + 1,
                      lastAdministeredAt: loggedAt,
                    }
                  : medication
              ),
            };
          })
        );
        toast.success('Dose administered successfully.');
      }

      setActiveSlot(null);
      setManualQuantity('');
      setNotes('');
    } catch (error) {
      console.error('Action error:', error);
      // The API client has already shown the reason
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleIssueTodaysMedicationBatch = async () => {
    const today = new Date();
    const collectionDate = getLocalDateKey(today);
    const items = [];

    activePrescriptions.forEach((prescription) => {
      const startDate = new Date(prescription.createdAt || today);
      startDate.setHours(0, 0, 0, 0);
      const todayStart = new Date(today);
      todayStart.setHours(0, 0, 0, 0);
      const dayIdx = Math.floor((todayStart.getTime() - startDate.getTime()) / 86400000);
      if (dayIdx < 0) return;

      getTreatmentMedications(prescription).forEach(({ medication, index }) => {
        if (dayIdx >= parseDurationDays(medication.duration)) return;
        const scheduledTimes = Array.isArray(medication.scheduledTimes)
          ? medication.scheduledTimes
          : [];
        const frequencyCount = scheduledTimes.length || getFrequencyCount(medication.frequency);
        const dispensedToday = dispenses.filter((record) =>
          record.prescriptionId === getId(prescription) &&
          (getId(medication)
            ? record.medicationId === getId(medication)
            : record.medicationIndex === index) &&
          isSameDay(record.dispensedAt || record.createdAt, today)
        );

        TIME_SLOTS.slice(0, frequencyCount).forEach((scheduledSlot, slotIdx) => {
          const alreadyIssued = dispensedToday.some((record) =>
            String(record.notes || '').includes(scheduledSlot) ||
            String(record.notes || '').includes(`Dose ${slotIdx + 1}`)
          );
          if (alreadyIssued) return;

          items.push({
            prescriptionId: getId(prescription),
            ...(getId(medication)
              ? { medicationId: getId(medication) }
              : { medicationIndex: index }),
            dosage: medication.dosage || `${medication.dosageAmount || ''} ${medication.dosageUnit || ''}`.trim(),
            drugName: medication.drugName,
            scheduledSlot,
            scheduledTime: scheduledTimes[slotIdx] || SLOT_TIMINGS[scheduledSlot],
            dayNumber: dayIdx + 1,
          });
        });
      });
    });

    if (!items.length) {
      toast('There are no unissued medication doses scheduled for today.');
      return;
    }
    setPendingMedicationBatch({ collectionDate, items });
  };

  const handleConfirmIssueMedicationBatch = async () => {
    if (!pendingMedicationBatch) return;
    try {
      setIssuingMedicationBatch(true);
      const result = await dispenseMedicationBatch(admissionId, {
        collectionDate: pendingMedicationBatch.collectionDate,
        items: pendingMedicationBatch.items,
      });
      const data = result?.data ?? result;
      if (data?.issuedCount === 0 && data?.skipped?.length) {
        // The reasons are shown below
      } else if (data?.issuedCount === 0) {
        toast('Today’s medication doses were already issued.');
      } else {
        toast.success(`${data?.issuedCount ?? pendingMedicationBatch.items.length} medication doses issued for today.`);
      }
      (data?.skipped || []).forEach((message) => toast.error(message, { duration: 10000 }));
      setPendingMedicationBatch(null);
      await fetchData();
    } catch (error) {
      console.error('Failed to issue daily medication batch:', error);
      // The API client has already shown the reason
    } finally {
      setIssuingMedicationBatch(false);
    }
  };

  const handleReturnTodaysMedicationBatch = async () => {
    const today = new Date();
    const collectionDate = getLocalDateKey(today);
    if (!window.confirm('Return all of today’s unused issued medication doses to pharmacy inventory? Administered doses will remain recorded.')) return;

    try {
      setReturningMedicationBatch(true);
      await returnMedicationBatch(admissionId, { collectionDate });
      toast.success('Unused medication was returned to pharmacy inventory.');
      await fetchData();
    } catch (error) {
      console.error('Failed to return unused medication:', error);
      toast.error(error?.response?.data?.error || 'Failed to return unused medication.');
    } finally {
      setReturningMedicationBatch(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center p-12">
        <span className="loading loading-spinner loading-lg text-primary"></span>
      </div>
    );
  }

  const pendingConsumableOrders = treatmentConsumables.filter((order) => !order.isDispensed);
  const dispensedConsumableOrders = treatmentConsumables.filter((order) => order.isDispensed);
  const selectedPendingConsumableOrders = pendingConsumableOrders.filter((order) =>
    selectedConsumableOrderIds.includes(getId(order))
  );
  const pendingConsumablesCount = pendingConsumableOrders.length;
  const getConsumableReturnableQuantity = (item) =>
    Math.max(
      0,
      Number(item.quantity || 0) -
        Number(item.quantityReturned || 0) -
        Number(item.quantityBilled || 0)
    );

  return (
    <div className="space-y-6">
      {/* Main Treatment Plan Container */}
      <div className="bg-base-100 rounded-2xl shadow-sm border border-base-200 overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-base-200 bg-base-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="font-semibold text-lg flex items-center gap-2">
              <FaBed className="text-primary" />
              {isPharmacy ? 'Pharmacy Ward Dispense Chart' : 'Active Treatment Plans'}
            </h2>
            {pendingConsumablesCount > 0 && (
              <span className="badge badge-warning text-xs font-bold gap-1">
                <FaClock className="w-2.5 h-2.5" /> {pendingConsumablesCount} Consumable {pendingConsumablesCount === 1 ? 'Order' : 'Orders'} Pending
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isPharmacy && (
              <>
                {canDispense && <button
                  type="button"
                  onClick={handleIssueTodaysMedicationBatch}
                  disabled={issuingMedicationBatch || loading || Boolean(pendingMedicationBatch)}
                  className="btn btn-sm btn-primary text-white rounded-xl shadow-xs gap-2 font-semibold"
                >
                  {issuingMedicationBatch ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <FaPills className="w-3.5 h-3.5" />
                  )}
                  Issue Today’s Batch
                </button>}
                {dispenses.some((record) =>
                  record.collectionDate === getLocalDateKey() &&
                  Number(record.doseDispensed || 0) -
                    Number(record.quantityAdministered || 0) -
                    Number(record.quantityReturned || 0) > 0
                ) && (
                  <button
                    type="button"
                    onClick={handleReturnTodaysMedicationBatch}
                    disabled={returningMedicationBatch || loading}
                    className="btn btn-sm btn-outline btn-warning rounded-xl shadow-xs gap-2 font-semibold"
                  >
                    {returningMedicationBatch ? (
                      <span className="loading loading-spinner loading-xs" />
                    ) : (
                      <FaUndoAlt className="w-3.5 h-3.5" />
                    )}
                    Return Unused
                  </button>
                )}
              </>
            )}
            {canManage && firstActiveMedication && (
              <button
                type="button"
                onClick={() =>
                  setScheduleModalData({
                    isOpen: true,
                    prescription: activePrescriptions[0],
                    medication: firstActiveMedication.medication,
                    medicationIndex: firstActiveMedication.index,
                  })
                }
                className="btn btn-sm btn-outline btn-primary rounded-xl shadow-xs gap-2 font-semibold"
              >
                <FaClock className="w-3.5 h-3.5" />
                Schedule Now
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => setShowConsumablesModal(true)}
                className="btn btn-sm btn-primary text-white rounded-xl shadow-xs gap-2 font-medium"
              >
                <FaBoxOpen className="w-4 h-4" />
                Order Consumables
              </button>
            )}
          </div>
        </div>

        {/* Prescriptions List */}
        <div className="p-4 space-y-6">
          {activePrescriptions.length === 0 ? (
            <div className="bg-base-50 rounded-2xl border border-dashed border-base-200 p-8 text-center">
              <FaNotesMedical className="w-10 h-10 text-base-300 mx-auto mb-2" />
              <h3 className="text-base font-semibold text-base-content/80">No Active Prescriptions Found</h3>
              <p className="text-xs text-base-content/60 mt-1 max-w-md mx-auto">
                There are currently no active medication prescriptions for this admission.
              </p>
            </div>
          ) : (
            activePrescriptions.map((prescription, pIdx) => {
              const prescriptionId = getId(prescription) || `rx-${pIdx}`;
              const isCompleting = updatingPrescriptionId === prescriptionId;
              return (
                <div
                  key={prescriptionId}
                  className="collapse collapse-arrow border border-base-200 rounded-xl overflow-hidden shadow-sm hover:border-primary/20 transition-all bg-base-100"
                >
                  <input type="checkbox" defaultChecked={pIdx === 0} className="peer" />
                  <div className="collapse-title bg-base-200/50 p-3 px-4 flex justify-between items-center gap-2 border-b border-base-200">
                    <div className="pr-4">
                      <p className="text-xs font-semibold text-base-content/70 uppercase tracking-wider">Prescription Details</p>
                      <p className="text-sm font-medium mt-0.5">
                        Prescribed by {prescription.doctorName || 'Doctor'} •{' '}
                        {new Date(prescription.createdAt || Date.now()).toLocaleString(undefined, {
                          weekday: 'short',
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 z-10 pr-6">
                      {canManage && (
                        <button
                          type="button"
                          onClick={(e) => handleCompleteTreatmentPlan(e, prescriptionId)}
                          disabled={isCompleting}
                          className="btn btn-xs btn-success text-white rounded-lg gap-1 font-semibold shadow-xs"
                          title="Mark this treatment plan as completed"
                        >
                          <FaCheckCircle className="w-3 h-3" />
                          {isCompleting ? 'Completing...' : 'Complete Plan'}
                        </button>
                      )}
                      <div className="badge badge-primary badge-outline font-semibold">
                        {prescription.status || 'Active'}
                      </div>
                    </div>
                  </div>

                  <div className="collapse-content p-0 m-0 divide-y divide-base-200">
                    {getTreatmentMedications(prescription).map(({ medication: med, index: mIdx }) => {
                      const medicationId = getId(med);
                      const stockCandidates = isPharmacy
                        ? getMedicationInventoryCandidates(med, medicationInventory)
                        : [];
                      const stockVariants = new Set(
                        stockCandidates.map((item) =>
                          `${String(item.form || '').trim().toLowerCase()}|${String(item.strength || '').trim().toLowerCase()}`
                        )
                      );
                      const hasAmbiguousStockMatch =
                        !getId(med.inventoryId) && stockVariants.size > 1;
                      const totalMedicationStock = stockCandidates.reduce(
                        (total, item) => total + (Number(item.stock) || 0),
                        0
                      );
                      const totalReorderLevel = stockCandidates.reduce(
                        (total, item) => total + (Number(item.reorderLevel) || 0),
                        0
                      );
                      const isMedicationLow = stockCandidates.length > 0 && isLowStock({ ...stockCandidates[0], stock: totalMedicationStock, reorderLevel: totalReorderLevel });
                      const totalDays = parseDurationDays(med.duration);
                      const startDate = prescription.createdAt || new Date();

                      // Extract tracking data for this medication
                      const medAdministrations = administrations.filter(
                        (a) =>
                          a.prescriptionId === getId(prescription) &&
                          (medicationId ? a.medicationId === medicationId : a.medicationIndex === mIdx)
                      );
                      const medDispenses = dispenses.filter(
                        (d) =>
                          d.prescriptionId === getId(prescription) &&
                          (medicationId ? d.medicationId === medicationId : d.medicationIndex === mIdx)
                      );

                      const medStatus = getMedicationPaymentStatus(prescription, med);

                      return (
                        <div key={medicationId || mIdx} className="p-4 space-y-4 hover:bg-base-50/50 transition-colors">
                          {/* Drug header */}
                          <div className="flex items-start gap-4 min-w-0">
                            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                              {med.medicationType === 'injection' ? (
                                <FaSyringe className="text-primary w-5 h-5" />
                              ) : (
                                <FaPills className="text-primary w-5 h-5" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="group flex min-w-0 flex-wrap items-center gap-2">
                                  <h4 className="font-bold text-base-content text-lg">{med.drugName}</h4>
                                  {isPharmacy && (
                                    <>
                                      <span
                                        className={`badge badge-sm font-semibold ${
                                          loadingMedicationInventory || medicationInventoryLoadError
                                            ? 'badge-ghost'
                                              : hasAmbiguousStockMatch
                                                ? 'badge-warning badge-outline'
                                                : stockCandidates.length === 0 || totalMedicationStock <= 0
                                              ? 'badge-error badge-outline'
                                              : isMedicationLow
                                                ? 'badge-warning badge-outline'
                                                : 'badge-success badge-outline'
                                        }`}
                                      >
                                        {loadingMedicationInventory
                                          ? 'Checking stock...'
                                          : medicationInventoryLoadError
                                            ? 'Stock data unavailable'
                                            : stockCandidates.length === 0
                                            ? 'Not in inventory'
                                            : hasAmbiguousStockMatch
                                              ? 'Select stock record'
                                            : totalMedicationStock <= 0
                                              ? 'Out of stock'
                                              : isMedicationLow
                                                  ? `Low stock · ${formatStock(stockCandidates[0], totalMedicationStock)}`
                                                  : `In stock · ${formatStock(stockCandidates[0], totalMedicationStock)}`}
                                      </span>
                                      {!loadingMedicationInventory && !medicationInventoryLoadError && (
                                        <button
                                          type="button"
                                          title={
                                            stockCandidates.length === 0
                                              ? 'Add this medication to inventory'
                                              : 'Update this medication’s stock'
                                          }
                                          onClick={() => handleOpenMedicationStock(med, stockCandidates)}
                                          className="btn btn-xs btn-outline btn-primary rounded-lg md:opacity-0 md:transition-opacity md:group-hover:opacity-100 focus:opacity-100"
                                        >
                                          {stockCandidates.length === 0 ? 'Add to inventory' : 'Update stock'}
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  {canManage && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setScheduleModalData({
                                          isOpen: true,
                                          prescription,
                                          medication: med,
                                          medicationIndex: mIdx,
                                        })
                                      }
                                      className="btn btn-xs btn-outline btn-primary rounded-lg font-bold gap-1.5 shadow-2xs hover:shadow-xs"
                                    >
                                      <FaClock className="w-3 h-3" />
                                      Schedule Now
                                    </button>
                                  )}
                                  <PaymentHmoStatusBadge
                                    hmoStatus={medStatus.hmoStatus}
                                    paymentStatus={medStatus.paymentStatus}
                                    hasHmo={medStatus.hasHmo}
                                    isPaid={medStatus.isPaid}
                                  />
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-sm text-base-content/70">
                                {(med.form || med.dosageForm || med.medicationType) && (
                                  <span>
                                    <strong className="text-base-content/90">Form:</strong>{' '}
                                    {med.form || med.dosageForm || med.medicationType}
                                  </span>
                                )}
                                <span>
                                  <strong className="text-base-content/90">Dose:</strong> {med.dosage || med.dosageAmount}{' '}
                                </span>
                                <span>
                                  <strong className="text-base-content/90">Freq:</strong> {med.frequency}
                                </span>
                                <span>
                                  <strong className="text-base-content/90">Duration:</strong> {med.duration}
                                </span>
                              </div>
                              {med.instructions && (
                                <p className="text-xs mt-2 text-warning-content/80 bg-warning/10 px-2.5 py-1.5 rounded-lg inline-block font-medium">
                                  Note: {med.instructions}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-3 mt-2.5">
                                <p className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">
                                  Dispensed: {medDispenses.length || 0}
                                </p>
                                <p className="text-xs font-bold text-success bg-success/10 px-2 py-0.5 rounded">
                                  Administered: {medAdministrations.length || med.dosesGiven || 0}
                                </p>

                                {Array.isArray(med.scheduledTimes) && med.scheduledTimes.length > 0 && (
                                  <span className="badge badge-sm badge-outline badge-primary font-semibold text-[11px] gap-1">
                                    <FaClock className="w-2.5 h-2.5" /> Scheduled: {med.scheduledTimes.join(', ')}
                                  </span>
                                )}

                                {med.lastAdministeredAt && (
                                  <span className="badge badge-sm badge-success text-white font-semibold text-[11px] gap-1">
                                    <FaCheckCircle className="w-2.5 h-2.5" /> Last Dose: {new Date(med.lastAdministeredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                )}

                                {med.nextDoseAt && (
                                  <span className="badge badge-sm badge-info text-white font-semibold text-[11px] gap-1">
                                    <FaClock className="w-2.5 h-2.5" /> Next Reminder: {new Date(med.nextDoseAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Treatment chart */}
                          <div className="max-h-80 overflow-auto rounded-xl border border-base-200 min-w-0 bg-base-100 shadow-sm">
                            <table className="table table-xs sm:table-sm w-full">
                              <thead>
                                <tr className="bg-base-200/60">
                                  <th className="text-[10px] font-bold uppercase text-base-content/60 sticky top-0 left-0 z-20 bg-base-200/60 w-28">
                                    <FaCalendarDay className="inline w-3 h-3 mr-1" /> Day
                                  </th>
                                  {TIME_SLOTS.map((slotName, i) => (
                                    <th key={i} className="sticky top-0 z-10 text-center text-[10px] font-bold text-base-content/60 bg-base-200/60 w-16">
                                      {slotName}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-base-100">
                                {Array.from({ length: totalDays }).map((_, dayIdx) => {
                                  const dayDate = addDays(startDate, dayIdx);
                                  const today = new Date();
                                  const isToday = isSameDay(dayDate, today);
                                  const isFuture = dayDate > today && !isToday;

                                  const adminsOnDay = medAdministrations.filter((a) =>
                                    isSameDay(a.administeredAt || a.createdAt, dayDate)
                                  );
                                  const dispensesOnDay = medDispenses.filter((d) =>
                                    isSameDay(d.dispensedAt || d.createdAt, dayDate)
                                  );

                                  const adminCount = adminsOnDay.length;
                                  const dispensedCount = dispensesOnDay.length;

                                  const overflow = isPharmacy
                                    ? Math.max(0, dispensesOnDay.length - TIME_SLOTS.length)
                                    : Math.max(0, adminsOnDay.length - TIME_SLOTS.length);

                                  const frequencyCount = getFrequencyCount(med.frequency);

                                  return (
                                    <tr key={dayIdx} className={isToday ? 'bg-primary/5' : ''}>
                                      <td className="text-xs font-bold sticky left-0 bg-base-100 border-r border-base-100">
                                        <div className="flex flex-col">
                                          <span>{dayDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                                          {isToday && <span className="badge badge-primary badge-xs mt-0.5 shadow-sm">Today</span>}
                                        </div>
                                      </td>
                                      {TIME_SLOTS.map((slotName, slotIdx) => {
                                        const matchesSlot = (record, sName, sIdx) => {
                                          const noteText = record.notes || '';
                                          return noteText.includes(sName) || noteText.includes(`Dose ${sIdx + 1}`);
                                        };

                                        const dispenseRecord = dispensesOnDay.find((d) => matchesSlot(d, slotName, slotIdx));
                                        const adminRecord = adminsOnDay.find((a) => matchesSlot(a, slotName, slotIdx));

                                        const hasDispenseRecord = !!dispenseRecord;
                                        const availableDispenseQuantity = dispenseRecord
                                          ? Number(dispenseRecord.doseDispensed || 0) -
                                            Number(dispenseRecord.quantityAdministered || 0) -
                                            Number(dispenseRecord.quantityReturned || 0)
                                          : 0;
                                        const isDispensed = hasDispenseRecord && (
                                          isPharmacy ? true : availableDispenseQuantity > 0
                                        );
                                        const isReturned =
                                          hasDispenseRecord &&
                                          !isPharmacy &&
                                          availableDispenseQuantity <= 0 &&
                                          Number(dispenseRecord.quantityReturned || 0) > 0;
                                        const isAdministered = !!adminRecord;

                                        const pharmacyTappable =
                                          canDispense && (isToday || dayDate < today) && !hasDispenseRecord && dispensedCount < frequencyCount;
                                        const nurseTappable =
                                          isNurse && !readOnly && (isToday || dayDate < today) && isDispensed && !isAdministered && adminCount < frequencyCount;
                                        const tappable =
                                          !isSubmitting &&
                                          (isPharmacy ? pharmacyTappable : nurseTappable);

                                        let btnClass =
                                          'w-6 h-6 rounded-lg border-2 flex items-center justify-center mx-auto transition-all duration-200 shadow-sm ';
                                        let title = '';
                                        let showCheck = false;

                                        if (isPharmacy) {
                                          if (hasDispenseRecord) {
                                            btnClass += 'bg-primary border-primary text-white cursor-default shadow-md';
                                            const recordedPharmacistName = String(dispenseRecord?.pharmacistName || '').trim();
                                            const pharmacistName = recordedPharmacistName
                                              ? (/^pharmacist\b/i.test(recordedPharmacistName) ? recordedPharmacistName : `Pharmacist ${recordedPharmacistName}`)
                                              : 'Pharmacist (name unavailable)';
                                            const dispensedAt = dispenseRecord?.dispensedAt || dispenseRecord?.createdAt;
                                            const dispenseTime = dispensedAt
                                              ? new Date(dispensedAt).toLocaleString()
                                              : 'unknown time';
                                            title = dispenseRecord?.quantityReturned > 0
                                              ? `Issued by ${pharmacistName} at ${dispenseTime}; ${dispenseRecord.quantityReturned} returned`
                                              : `Dispensed by ${pharmacistName} at ${dispenseTime}`;
                                            showCheck = true;
                                          } else if (pharmacyTappable) {
                                            btnClass += 'border-primary/40 hover:bg-primary/20 hover:border-primary cursor-pointer text-primary bg-base-100';
                                            title = `Tap to dispense ${slotName} dose`;
                                          } else if (isFuture) {
                                            btnClass += 'border-base-300 opacity-30 bg-base-200/50 cursor-not-allowed shadow-none';
                                            title = 'Not yet due';
                                          } else {
                                            btnClass += 'border-base-300 opacity-30 bg-base-200/50 cursor-not-allowed shadow-none';
                                            title = dispensedCount >= frequencyCount ? 'Daily dispensing limit reached' : 'Cannot dispense';
                                          }
                                        } else {
                                          if (isAdministered) {
                                            btnClass += 'bg-success border-success text-white cursor-default shadow-md';
                                            const recordedNurseName = String(adminRecord?.nurseName || '').trim();
                                            const nurseName = recordedNurseName
                                              ? (/^nurse\b/i.test(recordedNurseName) ? recordedNurseName : `Nurse ${recordedNurseName}`)
                                              : 'Nurse (name unavailable)';
                                            const administeredAt = adminRecord?.administeredAt || adminRecord?.createdAt;
                                            const administeredTime = administeredAt
                                              ? new Date(administeredAt).toLocaleString()
                                              : 'unknown time';
                                            title = `Administered by ${nurseName} at ${administeredTime}`;
                                            showCheck = true;
                                          } else if (isDispensed) {
                                            if (nurseTappable) {
                                              btnClass += 'border-success/40 hover:bg-success/20 hover:border-success cursor-pointer text-success bg-base-100';
                                              title = `Tap to log ${slotName} administration`;
                                            } else {
                                              btnClass += 'border-success/30 text-success/40 bg-success/5 cursor-not-allowed shadow-none';
                                              title = isDoctor
                                                ? 'Dispensed, pending administration'
                                                : adminCount >= frequencyCount
                                                ? 'Daily administration limit reached'
                                                : 'Cannot administer';
                                            }
                                          } else if (isReturned) {
                                            btnClass += 'border-warning/30 text-warning/50 bg-warning/5 cursor-not-allowed shadow-none';
                                            title = 'Unused dose returned to pharmacy';
                                          } else if (hasDispenseRecord) {
                                            btnClass += 'border-success/30 text-success/40 bg-success/5 cursor-not-allowed shadow-none';
                                            title = 'Issued quantity has already been administered';
                                          } else if (isFuture) {
                                            btnClass += 'border-base-300 opacity-30 bg-base-200/50 cursor-not-allowed shadow-none';
                                            title = 'Not yet due';
                                          } else {
                                            btnClass += 'border-base-300 opacity-40 bg-base-200/50 cursor-not-allowed shadow-none text-base-content/20';
                                            title = 'Waiting for Pharmacy to dispense';
                                          }
                                        }

                                        return (
                                          <td key={slotIdx} className="text-center align-middle border-l border-base-100">
                                            <button
                                              type="button"
                                              disabled={!tappable}
                                              title={title}
                                              onClick={() => {
                                                const slot = {
                                                  prescriptionId: getId(prescription),
                                                  medicationId: getId(med),
                                                  medicationIndex: mIdx,
                                                  drugName: med.drugName,
                                                  date: dayDate,
                                                  dayIdx: dayIdx,
                                                  slotIdx: slotIdx,
                                                  slotName: slotName,
                                                  dosage: med.dosage,
                                                  defaultDose: availableDispenseQuantity,
                                                  dispenseSlotId: isPharmacy || !isDispensed ? undefined : getId(dispenseRecord),
                                                };
                                                if (isPharmacy) {
                                                  setManualQuantity('');
                                                  setActiveSlot(slot);
                                                }
                                                else handleLogAction(null, slot, slot.defaultDose);
                                              }}
                                              className={btnClass}
                                            >
                                              {showCheck && <FaCheckCircle className="w-3.5 h-3.5" />}
                                              {!showCheck && !isPharmacy && !hasDispenseRecord && !isFuture && (
                                                <span className="text-[10px] font-bold opacity-30">P</span>
                                              )}
                                            </button>
                                          </td>
                                        );
                                      })}
                                      {overflow > 0 && (
                                        <td colSpan={0}>
                                          <span className="badge badge-ghost badge-xs shadow-sm">+{overflow} more</span>
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}

          {/* Completed Treatment Plans */}
          {completedPrescriptions.length > 0 && (
            <div className="pt-2 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-base-content/60 flex items-center gap-2">
                <FaCheckCircle className="text-success" />
                Completed Treatment Plans ({completedPrescriptions.length})
              </h3>
              <div className="space-y-3">
                {completedPrescriptions.map((prescription, cIdx) => {
                  const prescriptionId = getId(prescription) || `completed-rx-${cIdx}`;
                  const completedAtTime = prescription.completedAt
                    ? new Date(prescription.completedAt).getTime()
                    : Number.NaN;
                  const hasCompletionTime = Number.isFinite(completedAtTime);
                  const canReactivate =
                    hasCompletionTime &&
                    completedAtTime <= now &&
                    now - completedAtTime < REACTIVATION_WINDOW_MS;
                  const prescriptionAdministrations = administrations.filter(
                    (administration) => administration.prescriptionId === getId(prescription)
                  );
                  const completedAt = prescription.completedAt
                    ? new Date(prescription.completedAt).toLocaleString()
                    : 'time unavailable';
                  return (
                    <div
                      key={prescriptionId}
                      className="collapse collapse-arrow border border-base-200 rounded-xl overflow-hidden bg-base-50/60 opacity-85"
                    >
                      <input type="checkbox" defaultChecked={false} className="peer" />
                      <div className="collapse-title bg-base-200/40 p-3 px-4 flex justify-between items-center gap-2 border-b border-base-200">
                        <div className="pr-4">
                          <p className="text-xs font-semibold text-base-content/60 uppercase tracking-wider">
                            Prescription Details
                          </p>
                          <p className="text-sm font-medium mt-0.5">
                            Prescribed by {prescription.doctorName || 'Doctor'} •{' '}
                            {new Date(prescription.createdAt || Date.now()).toLocaleString(undefined, {
                              weekday: 'short',
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                          <p className="text-xs text-base-content/70 mt-1">
                            Completed by {prescription.completedByName || 'staff details unavailable'} • {completedAt}
                            {' · '}
                            {prescriptionAdministrations.length} administration record
                            {prescriptionAdministrations.length === 1 ? '' : 's'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 z-10 mr-6">
                          {canManage && canReactivate && (
                            <button
                              type="button"
                              onClick={(e) => handleReactivateTreatmentPlan(e, prescription)}
                              disabled={updatingPrescriptionId !== null}
                              className="btn btn-xs btn-outline btn-primary rounded-lg gap-1 font-semibold"
                              title="Reactivate this treatment plan within 4 hours of completion"
                            >
                              <FaUndoAlt className="w-3 h-3" />
                              {updatingPrescriptionId === prescriptionId ? 'Reactivating...' : 'Reactivate Plan'}
                            </button>
                          )}
                          {canManage && !canReactivate && (
                            <span
                              className="text-[10px] text-base-content/50"
                              title={hasCompletionTime
                                ? 'Treatment plans cannot be reactivated more than 4 hours after completion'
                                : 'Completion time is unavailable, so this plan cannot be reactivated'}
                            >
                              {hasCompletionTime ? 'Reactivation window expired' : 'Reactivation unavailable'}
                            </span>
                          )}
                          <div className="badge badge-success badge-outline font-semibold">
                            Completed
                          </div>
                        </div>
                      </div>
                      <div className="collapse-content p-4 space-y-2">
                        {getTreatmentMedications(prescription).map(({ medication: med, index: mIdx }) => {
                          const medicationId = getId(med);
                          const medicationAdministrations = administrations
                            .filter(
                              (administration) =>
                                administration.prescriptionId === getId(prescription) &&
                                (medicationId
                                  ? administration.medicationId === medicationId
                                  : administration.medicationIndex === mIdx)
                            )
                            .sort(
                              (a, b) =>
                                new Date(a.administeredAt || a.createdAt || 0) -
                                new Date(b.administeredAt || b.createdAt || 0)
                            );

                          return (
                            <div
                              key={medicationId || mIdx}
                              className="text-sm bg-base-100 p-2.5 rounded-lg border border-base-200"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-base-content">{med.drugName}</span>
                                <span className="text-xs text-base-content/70">
                                  {med.dosage || `${med.dosageAmount || ''} ${med.dosageUnit || ''}`.trim()} •{' '}
                                  {med.frequency} • {med.duration || '—'}
                                </span>
                              </div>
                              <div className="mt-2 border-t border-base-200 pt-2">
                                <p className="text-xs font-semibold text-base-content/70">
                                  Administration history ({medicationAdministrations.length})
                                </p>
                                {medicationAdministrations.length > 0 ? (
                                  <ul className="mt-1 space-y-1">
                                    {medicationAdministrations.map((administration) => {
                                      const recordedName = String(administration.nurseName || '').trim();
                                      const nurseName = recordedName
                                        ? (/^nurse\b/i.test(recordedName) ? recordedName : `Nurse ${recordedName}`)
                                        : 'Nurse name unavailable';
                                      const administeredAt =
                                        administration.administeredAt || administration.createdAt;

                                      return (
                                        <li
                                          key={getId(administration)}
                                          className="text-xs text-base-content/70"
                                        >
                                          {nurseName} •{' '}
                                          {administeredAt
                                            ? new Date(administeredAt).toLocaleString()
                                            : 'time unavailable'}
                                          {administration.doseGiven
                                            ? ` • Dose: ${administration.doseGiven}${administration.doseUnit && administration.doseUnit !== 'dose' ? ` ${administration.doseUnit}` : ''}`
                                            : ''}
                                        </li>
                                      );
                                    })}
                                  </ul>
                                ) : (
                                  <p className="mt-1 text-xs text-base-content/50">
                                    No administration records are available for this medication.
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Treatment Plan Consumables Section */}
        <div className="p-4 border-t border-base-200 bg-base-50/40 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-base-100 p-4 rounded-xl border border-base-200 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold text-lg">
                <FaBoxOpen />
              </div>
              <div>
                <h3 className="font-bold text-base text-base-content flex items-center gap-2">
                  Treatment Plan Consumables
                  <span className="badge badge-primary badge-sm font-semibold">
                    {treatmentConsumables.length} {treatmentConsumables.length === 1 ? 'order' : 'orders'}
                  </span>
                  {pendingConsumablesCount > 0 && (
                    <span className="badge badge-warning badge-sm font-semibold">
                      {pendingConsumablesCount} pending
                    </span>
                  )}
                </h3>
                <p className="text-xs text-base-content/70">
                  Consumables ordered by nurses for treatment, medication administration & procedures.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {canDispense && (
                <button
                  type="button"
                  onClick={handleOpenBulkConsumablesModal}
                  disabled={!selectedPendingConsumableOrders.length || loadingConsumableNurses || bulkDispensingConsumables}
                  className="btn btn-sm btn-primary text-white rounded-xl gap-1.5 shadow-sm font-medium"
                >
                  {bulkDispensingConsumables ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <FaCheck className="w-3 h-3" />
                  )}
                  Bulk Dispense{selectedPendingConsumableOrders.length ? ` (${selectedPendingConsumableOrders.length})` : ''}
                </button>
              )}
              {canManage && (
                <button
                  type="button"
                  onClick={() => setShowConsumablesModal(true)}
                  className="btn btn-sm btn-primary text-white rounded-xl gap-1.5 shadow-sm font-medium"
                >
                  <FaPlus className="w-3 h-3" /> Order Consumables
                </button>
              )}
            </div>
          </div>

          {/* Consumables Orders List */}
          {pendingConsumableOrders.length === 0 ? (
            <div className="bg-base-100 rounded-xl border border-dashed border-base-300 p-8 text-center space-y-2">
              <FaBoxOpen className="w-8 h-8 text-base-300 mx-auto" />
              <p className="text-sm font-medium text-base-content/70">No Pending Consumable Orders</p>
              <p className="text-xs text-base-content/50 max-w-sm mx-auto">
                New nurse orders awaiting pharmacist issue will appear here.
              </p>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setShowConsumablesModal(true)}
                  className="btn btn-xs btn-outline btn-primary rounded-lg mt-2 gap-1"
                >
                  <FaPlus className="w-2.5 h-2.5" /> Order Consumables Now
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {pendingConsumableOrders.map((order, orderIdx) => {
                const orderId = getId(order) || `tc-${orderIdx}`;
                const isStat = Boolean(order.isStat || String(order.priority || '').toLowerCase() === 'stat');

                const consumableStatus = getConsumablePaymentStatus(order);

                return (
                  <div
                    key={orderId}
                    className={`bg-base-100 rounded-xl border overflow-hidden shadow-xs hover:border-primary/30 transition-all ${
                      isStat ? 'border-error/50' : 'border-base-200'
                    }`}
                  >
                    {/* Order Header */}
                    <div className="p-3 px-4 bg-base-200/40 border-b border-base-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {isStat && (
                          <span className="badge badge-error text-white text-[11px] font-black tracking-wide shadow-xs">
                            STAT
                          </span>
                        )}
                        <span className="text-xs font-bold text-base-content">
                          Ordered by {order.orderedByName || 'Nurse'}
                        </span>
                        <span className="text-xs text-base-content/50">•</span>
                        <span className="text-xs text-base-content/70">
                          {new Date(order.orderedAt || order.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {order.prescriptionName && (
                          <span className="badge badge-ghost badge-sm text-[11px] font-medium">
                            Rx: {order.prescriptionName}
                          </span>
                        )}
                        {canDispense && (
                          <label className="flex items-center gap-1.5 text-xs font-medium text-primary cursor-pointer">
                            <input
                              type="checkbox"
                              className="checkbox checkbox-primary checkbox-sm"
                              checked={selectedConsumableOrderIds.includes(orderId)}
                              onChange={(event) => {
                                setSelectedConsumableOrderIds((current) =>
                                  event.target.checked
                                    ? [...new Set([...current, orderId])]
                                    : current.filter((id) => id !== orderId)
                                );
                              }}
                              aria-label={`Select consumable order from ${order.orderedByName || 'Nurse'}`}
                            />
                            Select
                          </label>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <PaymentHmoStatusBadge
                          hmoStatus={consumableStatus.hmoStatus}
                          paymentStatus={consumableStatus.paymentStatus}
                          hasHmo={consumableStatus.hasHmo}
                          isPaid={consumableStatus.isPaid}
                        />
                        <span className="badge badge-warning text-xs font-bold gap-1 shadow-xs">
                          <FaClock className="w-3 h-3" /> Pending Dispense
                        </span>
                        {order.isBilled && (
                          <span className="badge badge-info text-white text-xs font-bold shadow-xs">
                            Billed
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Order Items */}
                    <div className="p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {(order.items || []).map((item, itemIdx) => (
                          <div
                            key={item._id || itemIdx}
                            className="flex flex-wrap items-center justify-between gap-2 bg-base-200/30 p-2.5 rounded-lg border border-base-200"
                          >
                            <span className="text-sm font-semibold text-base-content truncate pr-2">
                              {item.itemName}
                            </span>
                            <span className="badge badge-neutral badge-sm font-bold shrink-0">
                              Qty: {item.quantity}
                            </span>
                          </div>
                        ))}
                      </div>

                      {order.notes && (
                        <p className="text-xs text-base-content/70 bg-base-200/40 p-2 rounded-lg italic">
                          <strong className="not-italic text-base-content/80">Note:</strong> {order.notes}
                        </p>
                      )}
                    </div>

                    {/* Pharmacist Action Bar */}
                  </div>
                );
              })}
            </div>
          )}

          <section className="space-y-3 rounded-xl border border-base-200 bg-base-100 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-base-content">Dispensed Consumables History</h4>
                <p className="text-xs text-base-content/60">
                  Orders issued by pharmacy to nurses for this admission.
                </p>
              </div>
              <span className="badge badge-success badge-outline">
                {dispensedConsumableOrders.length} issued
              </span>
            </div>

            {dispensedConsumableOrders.length === 0 ? (
              <p className="rounded-lg bg-base-200/50 p-4 text-center text-sm text-base-content/60">
                No consumable orders have been dispensed yet.
              </p>
            ) : (
              <div className="space-y-3">
                {dispensedConsumableOrders.map((order) => (
                  <article
                    key={getId(order)}
                    className="rounded-xl border border-success/20 bg-success/5 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-base-content">
                          Ordered by {order.orderedByName || 'Nurse'}
                        </p>
                        <p className="text-xs text-base-content/60">
                          Ordered: {order.orderedAt || order.createdAt
                            ? new Date(order.orderedAt || order.createdAt).toLocaleString()
                            : 'Time unavailable'}
                        </p>
                      </div>
                      <div className="text-xs text-base-content/70 sm:text-right">
                        <p className="font-semibold text-success">
                          Issued to {order.dispensedToNurseName || 'Nurse'}
                        </p>
                        <p>
                          By {order.dispensedByName || 'Pharmacist'} ·{' '}
                          {order.dispensedAt
                            ? new Date(order.dispensedAt).toLocaleString()
                            : 'Time unavailable'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {(order.items || []).map((item, index) => (
                        <div
                          key={item._id || index}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-base-200 bg-base-100 p-3"
                        >
                          <span className="text-sm font-medium">{item.itemName}</span>
                          <span className="badge badge-neutral badge-sm">Issued: {item.quantity}</span>
                          {Number(item.quantityReturned) > 0 && (
                            <span className="badge badge-warning badge-sm">
                              Returned: {item.quantityReturned}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>

                    {order.returns?.length > 0 && (
                      <div className="mt-3 space-y-1 rounded-lg border border-warning/20 bg-warning/5 p-3">
                        {order.returns.map((returnEvent) => (
                          <p key={getId(returnEvent)} className="text-xs text-base-content/70">
                            Returned by {returnEvent.returnedByNurseName} · received by {returnEvent.receivedByPharmacistName}
                            {' · '}{(returnEvent.items || []).map((item) => `${item.quantity} × ${item.itemName}`).join(', ')}
                          </p>
                        ))}
                      </div>
                    )}

                    {isPharmacy && (order.items || []).some((item) => getConsumableReturnableQuantity(item) > 0) && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-success/20 pt-3">
                        <span className="text-xs text-base-content/70">
                          Record unused quantities returned by the receiving nurse.
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenConsumableReturn(order)}
                          disabled={loadingConsumableNurses || savingConsumableReturn}
                          className="btn btn-sm btn-outline btn-warning rounded-xl font-bold shadow-xs gap-1.5"
                        >
                          <FaUndoAlt className="w-3 h-3" />
                          Return Unused
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {showBulkConsumablesModal && (
        <div className="modal modal-open modal-bottom sm:modal-middle z-50">
          <div className="modal-box max-w-2xl bg-base-100 rounded-3xl shadow-2xl border border-base-200 p-0 overflow-hidden">
            <div className="p-5 border-b border-base-200 bg-primary/10">
              <h3 className="font-bold text-lg text-base-content">Bulk Dispense Treatment Consumables</h3>
              <p className="text-xs text-base-content/65 mt-1">
                Review selected orders and assign them to the receiving nurse.
              </p>
            </div>
            <form onSubmit={handleBulkDispenseConsumables} className="p-5 space-y-4">
              <div className="max-h-52 overflow-y-auto space-y-2">
                {selectedPendingConsumableOrders.map((order) => (
                  <div key={getId(order)} className="rounded-xl border border-base-200 p-3">
                    <p className="text-sm font-bold">{order.items?.map((item) => item.itemName).join(', ')}</p>
                    <p className="text-xs text-base-content/60">
                      Ordered by {order.orderedByName || 'Nurse'} · {(order.items || []).map((item) => `${item.quantity} × ${item.itemName}`).join(', ')}
                    </p>
                  </div>
                ))}
              </div>
              <label className="form-control">
                <span className="label-text font-semibold mb-1.5">Dispense to nurse</span>
                <select
                  className="select select-bordered w-full rounded-xl"
                  value={selectedDispenseNurseId}
                  onChange={(event) => setSelectedDispenseNurseId(event.target.value)}
                  required
                >
                  <option value="">Select a nurse</option>
                  {treatmentConsumableNurses.filter((nurse) => nurse.isActive).map((nurse) => (
                    <option key={nurse.id} value={nurse.id}>{nurse.name}</option>
                  ))}
                </select>
                {!treatmentConsumableNurses.some((nurse) => nurse.isActive) && (
                  <span className="text-xs text-error mt-1">No active nurses are available to receive this batch.</span>
                )}
              </label>
              <p className="text-xs text-base-content/70 bg-base-200/50 rounded-xl p-3">
                Stock will be deducted for all selected orders together. Each order records the pharmacist and nurse receiving it.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBulkConsumablesModal(false)}
                  disabled={bulkDispensingConsumables}
                  className="btn btn-ghost rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkDispensingConsumables || !selectedDispenseNurseId || !treatmentConsumableNurses.some((nurse) => nurse.isActive)}
                  className="btn btn-primary text-white rounded-xl gap-2"
                >
                  {bulkDispensingConsumables && <span className="loading loading-spinner loading-sm" />}
                  Confirm &amp; Dispense
                </button>
              </div>
            </form>
          </div>
          <div
            className="modal-backdrop bg-black/60 backdrop-blur-sm"
            onClick={() => !bulkDispensingConsumables && setShowBulkConsumablesModal(false)}
          />
        </div>
      )}

      {returningConsumableOrder && (
        <div className="modal modal-open modal-bottom sm:modal-middle z-50">
          <div className="modal-box max-w-xl bg-base-100 rounded-3xl shadow-2xl border border-base-200 p-0 overflow-hidden">
            <div className="p-5 border-b border-base-200 bg-warning/10">
              <h3 className="font-bold text-lg text-base-content">Return Unused Consumables</h3>
              <p className="text-xs text-base-content/65 mt-1">
                Enter the unused quantities physically returned to pharmacy.
              </p>
            </div>
            <form onSubmit={handleReturnConsumableItems} className="p-5 space-y-4">
              <label className="form-control">
                <span className="label-text font-semibold mb-1.5">Returning nurse</span>
                <select
                  className="select select-bordered w-full rounded-xl"
                  value={returningNurseId}
                  onChange={(event) => setReturningNurseId(event.target.value)}
                  required
                >
                  <option value="">Select a nurse</option>
                  {treatmentConsumableNurses.map((nurse) => (
                    <option key={nurse.id} value={nurse.id}>{nurse.name}</option>
                  ))}
                </select>
              </label>
              <div className="max-h-64 overflow-y-auto space-y-2">
                {(returningConsumableOrder.items || []).map((item) => {
                  const itemId = getId(item);
                  const available = getConsumableReturnableQuantity(item);
                  if (available <= 0) return null;
                  return (
                    <label key={itemId} className="flex items-center justify-between gap-3 rounded-xl border border-base-200 p-3">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold truncate">{item.itemName}</span>
                        <span className="block text-xs text-base-content/60">{available} unused available</span>
                      </span>
                      <input
                        type="number"
                        min="0"
                        max={available}
                        step="any"
                        value={consumableReturnQuantities[itemId] ?? ''}
                        onChange={(event) => setConsumableReturnQuantities((current) => ({
                          ...current,
                          [itemId]: event.target.value,
                        }))}
                        className="input input-bordered input-sm w-28 rounded-lg"
                        aria-label={`Quantity of ${item.itemName} being returned`}
                      />
                    </label>
                  );
                })}
              </div>
              <p className="text-xs text-base-content/70 bg-base-200/50 rounded-xl p-3">
                The return record will include the selected nurse, the logged-in pharmacist, quantities, and restored inventory lots.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReturningConsumableOrder(null)}
                  disabled={savingConsumableReturn}
                  className="btn btn-ghost rounded-xl"
                >
                  Cancel
                </button>
                <button type="submit" disabled={savingConsumableReturn || !returningNurseId} className="btn btn-warning rounded-xl gap-2">
                  {savingConsumableReturn ? <span className="loading loading-spinner loading-sm" /> : <FaUndoAlt />}
                  Record Return
                </button>
              </div>
            </form>
          </div>
          <div
            className="modal-backdrop bg-black/60 backdrop-blur-sm"
            onClick={() => !savingConsumableReturn && setReturningConsumableOrder(null)}
          />
        </div>
      )}

      {isPharmacy && pendingMedicationBatch && (
        <div className="modal modal-open modal-bottom sm:modal-middle z-50">
          <div className="modal-box max-w-2xl bg-base-100 rounded-3xl shadow-2xl border border-base-200 p-0 overflow-hidden">
            <div className="p-5 border-b border-base-200 bg-primary/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center">
                  <FaPills className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-base-content">Issue Today’s Medication Batch</h3>
                  <p className="text-xs text-base-content/65">
                    {pendingMedicationBatch.items.length} dose slots · {pendingMedicationBatch.collectionDate}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingMedicationBatch(null)}
                disabled={issuingMedicationBatch}
                className="btn btn-sm btn-ghost btn-circle"
                aria-label="Close medication batch review"
              >
                ×
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto p-4 space-y-4">
              <div className="divide-y divide-base-200 rounded-xl border border-base-200">
                {pendingMedicationBatch.items.map((item) => (
                  <div
                    key={`${item.prescriptionId}:${item.medicationId || item.medicationIndex}:${item.scheduledSlot}`}
                    className="flex items-center justify-between gap-3 p-3"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-base-content truncate">{item.drugName}</p>
                      <p className="text-xs text-base-content/60">
                        {item.scheduledSlot} · {item.scheduledTime}
                      </p>
                    </div>
                    <span className="badge badge-primary badge-outline shrink-0">
                      {item.dosage || '1 dose'}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-base-content/70 bg-base-200/50 rounded-xl p-3">
                Confirming records these doses as dispensed and checks them in the pharmacist’s treatment plan. Stock is deducted now; medication is billed only after a nurse records administration.
              </p>
            </div>

            <div className="p-4 border-t border-base-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingMedicationBatch(null)}
                disabled={issuingMedicationBatch}
                className="btn btn-ghost rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmIssueMedicationBatch}
                disabled={issuingMedicationBatch}
                className="btn btn-primary text-white rounded-xl gap-2"
              >
                {issuingMedicationBatch ? (
                  <span className="loading loading-spinner loading-sm" />
                ) : (
                  <FaCheck className="w-3.5 h-3.5" />
                )}
                Confirm &amp; Issue Batch
              </button>
            </div>
          </div>
          <div
            className="modal-backdrop bg-black/60 backdrop-blur-sm"
            onClick={() => !issuingMedicationBatch && setPendingMedicationBatch(null)}
          />
        </div>
      )}

      {/* Medication Slot Action Modal (Dispense or Administer) */}
      {isPharmacy && activeSlot && (
        <div className="modal modal-open modal-bottom sm:modal-middle">
          <div className="modal-box bg-base-100 rounded-2xl shadow-2xl border border-base-200 p-0 overflow-hidden">
            <div className={`p-5 border-b border-base-200 ${isPharmacy ? 'bg-primary/10' : 'bg-success/10'}`}>
              <h3 className={`font-bold text-xl flex items-center gap-2 ${isPharmacy ? 'text-primary' : 'text-success'}`}>
                {isPharmacy ? <FaPills /> : <FaSyringe />}
                {isPharmacy ? 'Dispense Medication' : 'Log Administration'}
              </h3>
              <p className="text-sm mt-1.5 text-base-content/80">
                Drug: <strong className="text-base-content font-bold">{activeSlot.drugName}</strong>
                <span className="opacity-70">
                  {' '} Day {activeSlot.dayIdx + 1} ({activeSlot.slotName})
                </span>
              </p>
            </div>

            <form onSubmit={handleLogAction} className="p-6 space-y-5">
              <div className="form-control w-full">
                <label className="label pb-1.5">
                  <span className="label-text font-bold text-base-content">
                    Quantity from stock <span className="text-base-content/50 font-normal">(Optional)</span>
                  </span>
                </label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  placeholder={`Leave empty for one dose${activeSlot.dosage ? ` of ${activeSlot.dosage}` : ''}`}
                  className={`input input-bordered w-full rounded-xl focus:outline-none focus:ring-2 ${
                    isPharmacy ? 'focus:ring-primary focus:border-primary' : 'focus:ring-success focus:border-success'
                  }`}
                  value={manualQuantity}
                  onChange={(e) => setManualQuantity(e.target.value)}
                />
                <p className="text-xs text-base-content/60 mt-1.5">
                  The system works out the tablets, ampoules or bottles from the prescription. Only type a number to
                  change it, e.g. 2 for two tablets, or 1 to issue another bottle.
                </p>
              </div>

              <div className="form-control w-full">
                <label className="label pb-1.5">
                  <span className="label-text font-bold text-base-content">
                    {isPharmacy ? 'Dispense Notes' : 'Administration Notes'}{' '}
                    <span className="text-base-content/50 font-normal">(Optional)</span>
                  </span>
                </label>
                <textarea
                  className={`textarea textarea-bordered h-28 rounded-xl focus:outline-none focus:ring-2 ${
                    isPharmacy ? 'focus:ring-primary focus:border-primary' : 'focus:ring-success focus:border-success'
                  }`}
                  placeholder={isPharmacy ? 'E.g., Dispensed partial packet...' : 'E.g., Patient responded well...'}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                ></textarea>
              </div>

              <div className="modal-action mt-8 pt-5 border-t border-base-200 flex gap-3">
                <button
                  type="button"
                  className="btn btn-ghost rounded-xl flex-1 hover:bg-base-200"
                  onClick={() => setActiveSlot(null)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`btn rounded-xl flex-1 text-white shadow-sm hover:shadow-md transition-all ${
                    isPharmacy ? 'btn-primary' : 'btn-success'
                  }`}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <span className="loading loading-spinner loading-sm"></span>
                  ) : isPharmacy ? (
                    'Confirm Dispense'
                  ) : (
                    'Confirm Log'
                  )}
                </button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop bg-black/60 backdrop-blur-sm" onClick={() => !isSubmitting && setActiveSlot(null)}></div>
        </div>
      )}

      {/* Order Consumables Modal */}
      {showConsumablesModal && (
        <div className="modal modal-open modal-bottom sm:modal-middle">
          <div className="modal-box bg-base-100 rounded-3xl shadow-2xl border border-base-200 max-w-2xl p-0 overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-base-200 bg-primary/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center font-bold">
                  <FaBoxOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-lg text-base-content">Order Consumables &amp; STAT Meds</h3>
                  <p className="text-xs text-base-content/70">
                    Order syringes, needles, giving sets, dressings, consumables, or STAT medications needed urgently.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowConsumablesModal(false);
                  setSelectedConsumables([]);
                  setConsumableSearch('');
                }}
                className="btn btn-sm btn-ghost btn-circle"
              >
                âœ•
              </button>
            </div>

            <form onSubmit={handleSubmitConsumablesOrder} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Optional prescription link */}
              {prescriptions.length > 0 && (
                <div className="form-control w-full">
                  <label className="label pb-1.5">
                    <span className="label-text font-bold text-base-content text-xs uppercase tracking-wider">
                      Associated Prescription (Optional)
                    </span>
                  </label>
                  <select
                    className="select select-bordered w-full rounded-xl text-sm"
                    value={selectedPrescriptionId}
                    onChange={(e) => setSelectedPrescriptionId(e.target.value)}
                  >
                    <option value="">General Treatment Plan Consumables</option>
                    {prescriptions.map((rx, idx) => {
                      const rxId = getId(rx);
                      const medNames = (rx.medications || []).map((m) => m.drugName).join(', ');
                      return (
                        <option key={rxId || idx} value={rxId}>
                          {medNames || `Prescription #${idx + 1}`} ({rx.doctorName || 'Doctor'})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Order Priority (Normal vs STAT) */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-base-200 bg-base-200/30">
                <div>
                  <p className="text-xs font-bold text-base-content uppercase tracking-wider">
                    Order Urgency / Priority
                  </p>
                  <p className="text-[11px] text-base-content/60">
                    Flag as STAT if the nurse needs this medication or consumable immediately.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsStatOrder(false)}
                    className={`btn btn-xs rounded-lg ${
                      !isStatOrder ? 'btn-neutral text-white' : 'btn-ghost border border-base-300'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsStatOrder(true)}
                    className={`btn btn-xs rounded-lg font-bold ${
                      isStatOrder ? 'btn-error text-white' : 'btn-outline btn-error'
                    }`}
                  >
                    STAT (Urgent)
                  </button>
                </div>
              </div>

              {/* Search hospital inventory */}
              <div className="form-control w-full space-y-2">
                <label className="label pb-0">
                  <span className="label-text font-bold text-base-content text-xs uppercase tracking-wider">
                    Search Hospital Inventory
                  </span>
                  {loadingInventory && <span className="loading loading-spinner loading-xs text-primary"></span>}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search consumable or STAT medication (e.g. syringe, cannula, paracetamol, hydrocortisone)..."
                    className="input input-bordered w-full rounded-xl pl-10 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary text-sm"
                    value={consumableSearch}
                    onChange={(e) => setConsumableSearch(e.target.value)}
                  />
                  <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base-content/40 w-4 h-4" />
                </div>

                {/* Search results dropdown */}
                {consumableSearch.trim() && (
                  <div className="bg-base-100 border border-base-200 rounded-xl shadow-lg max-h-48 overflow-y-auto p-2 space-y-1 z-10">
                    {filteredInventory.length === 0 ? (
                      <p className="text-xs text-base-content/50 p-3 text-center">
                        No items matching "{consumableSearch}" found in inventory.
                      </p>
                    ) : (
                      filteredInventory.map((item) => {
                        const invId = getId(item);
                        const isAlreadySelected = selectedConsumables.some(
                          (c) => (c.inventoryId && c.inventoryId === invId) || c.itemName.toLowerCase() === item.name.toLowerCase()
                        );
                        return (
                          <div
                            key={invId}
                            className="flex items-center justify-between p-2.5 rounded-lg hover:bg-base-200/60 transition-colors"
                          >
                            <div className="min-w-0 flex-1 pr-3">
                              <p className="font-semibold text-sm text-base-content truncate">{item.name}</p>
                              <div className="flex items-center gap-3 text-xs text-base-content/60 mt-0.5">
                                <span>
                                  Stock:{' '}
                                  <strong className={item.stock > 0 ? 'text-success font-bold' : 'text-error font-bold'}>
                                    {formatStock(item)}
                                  </strong>
                                </span>
                                {item.form && <span>Form: {item.form}</span>}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddConsumableItem(item)}
                              className={`btn btn-xs rounded-lg ${isAlreadySelected ? 'btn-primary btn-outline' : 'btn-primary text-white'}`}
                            >
                              {isAlreadySelected ? '+ Add More' : '+ Add'}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Selected Items List */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-base-content uppercase tracking-wider flex items-center justify-between">
                  <span>Selected Consumables ({selectedConsumables.length})</span>
                  {selectedConsumables.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedConsumables([])}
                      className="text-error text-[11px] font-semibold hover:underline"
                    >
                      Clear All
                    </button>
                  )}
                </h4>

                {selectedConsumables.length === 0 ? (
                  <div className="bg-base-200/40 border border-dashed border-base-300 rounded-xl p-6 text-center text-xs text-base-content/60">
                    Search and add consumable items above.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedConsumables.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between bg-base-200/50 p-3 rounded-xl border border-base-200 gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-base-content truncate">{item.itemName}</p>
                          <p className="text-xs text-base-content/60">
                            Available stock: {item.stockLabel}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-base-content/70">Qty:</span>
                          <input
                            type="number"
                            min="1"
                            className="input input-xs input-bordered w-16 text-center font-bold rounded-lg"
                            value={item.quantity}
                            onChange={(e) => handleUpdateConsumableQuantity(idx, e.target.value)}
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveConsumableItem(idx)}
                            className="btn btn-ghost btn-xs btn-circle text-error"
                            title="Remove item"
                          >
                           X
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Order Notes */}
              <div className="form-control w-full">
                <label className="label pb-1.5">
                  <span className="label-text font-bold text-base-content text-xs uppercase tracking-wider">
                    Order Notes / Purpose <span className="text-base-content/50 font-normal lowercase">(optional)</span>
                  </span>
                </label>
                <textarea
                  className="textarea textarea-bordered rounded-xl h-20 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary text-sm"
                  placeholder="E.g., 2ml syringes for ceftriaxone injection, sterile dressing pack..."
                  value={consumableNotes}
                  onChange={(e) => setConsumableNotes(e.target.value)}
                ></textarea>
              </div>

              <div className="bg-primary/5 p-3 rounded-xl border border-primary/20 text-xs text-base-content/70">
                <p>
                  <strong>Note:</strong> Once submitted, this order will be sent to the Pharmacist for dispensation to the ward and recorded in the patient&apos;s treatment bill.
                </p>
              </div>

              {/* Modal Actions */}
              <div className="modal-action pt-4 border-t border-base-200 flex gap-3">
                <button
                  type="button"
                  className="btn btn-ghost rounded-xl flex-1"
                  onClick={() => {
                    setShowConsumablesModal(false);
                    setSelectedConsumables([]);
                    setConsumableSearch('');
                  }}
                  disabled={submittingConsumables}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary text-white rounded-xl flex-1 shadow-sm font-bold"
                  disabled={submittingConsumables || selectedConsumables.length === 0}
                >
                  {submittingConsumables ? (
                    <span className="loading loading-spinner loading-sm"></span>
                  ) : (
                    'Place Consumables Order'
                  )}
                </button>
              </div>
            </form>
          </div>
          <div
            className="modal-backdrop bg-black/60 backdrop-blur-sm"
            onClick={() => !submittingConsumables && setShowConsumablesModal(false)}
          ></div>
        </div>
      )}

      {/* Schedule Medication Modal */}
      <ScheduleMedicationModal
        isOpen={scheduleModalData.isOpen}
        onClose={() =>
          setScheduleModalData({ isOpen: false, prescription: null, medication: null, medicationIndex: 0 })
        }
        admissionId={admissionId}
        prescription={scheduleModalData.prescription}
        medication={scheduleModalData.medication}
        medicationIndex={scheduleModalData.medicationIndex}
        onScheduleSuccess={fetchData}
      />
      <ConfirmationModal
        isOpen={Boolean(pendingCompletionPrescriptionId)}
        onClose={() => {
          if (!updatingPrescriptionId) setPendingCompletionPrescriptionId(null);
        }}
        onConfirm={confirmCompleteTreatmentPlan}
        title="Complete treatment plan"
        message="Mark this active treatment plan as completed?"
        confirmText="Complete Plan"
        isSubmitting={Boolean(updatingPrescriptionId && pendingCompletionPrescriptionId)}
      />
      {inventoryBatchSelection && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg space-y-3 rounded-2xl bg-base-100 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-base-content">Choose an inventory batch</h3>
                <p className="text-sm text-base-content/60">
                  Multiple inventory records match {inventoryBatchSelection.medication?.drugName}. Check the form and strength, then select the correct record.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setInventoryBatchSelection(null)}
              >
                Close
              </button>
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {inventoryBatchSelection.candidates.map((item) => (
                <button
                  type="button"
                  key={getId(item)}
                  onClick={() => {
                    setInventoryBatchSelection(null);
                    setStockAdjustmentItem(item);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-base-300 p-3 text-left hover:border-primary hover:bg-primary/5"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">{item.name}</span>
                    <span className="block text-xs text-base-content/60">
                      {[item.form, item.strength, item.batchNumber && `Batch ${item.batchNumber}`]
                        .filter(Boolean)
                        .join(' · ') || 'Inventory record'}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-bold">
                    {formatStock(item)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {stockAdjustmentItem && (
        <MedicationStockAdjustmentModal
          inventoryItem={stockAdjustmentItem}
          onClose={() => setStockAdjustmentItem(null)}
          onSubmit={handleStockAdjustment}
          isSaving={savingStockAdjustment}
        />
      )}
      {creatingInventoryForMedication && (
        <InventoryFormModal
          title={`Add ${creatingInventoryForMedication.drugName} to Inventory`}
          item={{
            name: creatingInventoryForMedication.drugName,
            form: getInventoryFormForMedication(creatingInventoryForMedication),
            strength: creatingInventoryForMedication.strength || '',
          }}
          onClose={() => setCreatingInventoryForMedication(null)}
          onSubmit={handleCreateMedicationInventory}
        />
      )}
    </div>
  );
};

export default TreatmentPlanTab;

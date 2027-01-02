import { todayText } from '@/utils/serverClock';
import React, { useState, useEffect, useMemo } from 'react'
import toast from 'react-hot-toast'
import ivFluidApi from '@/services/api/ivFluidApi'
import { getInventories } from '@/services/api/inventoryAPI'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import {
  FaTint,
  FaPlus,
  FaCalendarAlt,
  FaTrashAlt,
  FaArrowDown,
  FaArrowUp,
  FaBalanceScale,
  FaUserMd,
  FaUserNurse,
  FaCheckCircle,
  FaPrescriptionBottleAlt,
  FaShieldAlt,
  FaClock,
  FaSearch,
  FaExclamationTriangle,
  FaMoneyBillWave,
} from 'react-icons/fa'
import { formatStock, getContainerVolume, getStockNoun, pluralNoun } from '@/utils/stockLabel'


const IvFluidTab = ({
  patientId,
  dependantId,
  consultationId,
  admissionId,
  // The admission on screen. The server refuses changes once it is view only.
  viewedAdmissionId,
  isDoctor = false,
  isNurse = false,
  isPharmacist = false,
}) => {
  const todayStr = todayText()
  const [selectedDate, setSelectedDate] = useState(todayStr)
  const [data, setData] = useState({
    entries: [],
    orders: [],
    dailyTotalInput: 0,
    dailyTotalOutput: 0,
    date: todayStr,
  })
  const [loading, setLoading] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showOrderModal, setShowOrderModal] = useState(false)
  const [showConsumablesModal, setShowConsumablesModal] = useState(null)
  const [confirmLogInfusionModal, setConfirmLogInfusionModal] = useState(null)
  const [confirmCompleteModal, setConfirmCompleteModal] = useState(null)
  const [historyModalOrder, setHistoryModalOrder] = useState(null)
  const [historyEntries, setHistoryEntries] = useState([])
  const [loadingHistoryEntries, setLoadingHistoryEntries] = useState(false)
  const [historyEntriesError, setHistoryEntriesError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [updatingOrderId, setUpdatingOrderId] = useState(null)
  const [dispensingId, setDispensingId] = useState(null)
  const [dispensingOrderId, setDispensingOrderId] = useState(null)
  // Consumables ordering
  const [consumableSearch, setConsumableSearch] = useState('')
  const [selectedConsumables, setSelectedConsumables] = useState([])
  const [inventoryList, setInventoryList] = useState([])
  const [loadingInventory, setLoadingInventory] = useState(false)

  // Laboratory service charges
  const [labServices, setLabServices] = useState([])
  const [loadingServices, setLoadingServices] = useState(false)
  const [serviceSearch, setServiceSearch] = useState('')
  const [selectedService, setSelectedService] = useState(null)

  // Doctor order form
  const [orderForm, setOrderForm] = useState({
    fluidName: '',
    customFluidName: '',
    volumeMl: 500,
    rateOrFrequency: '',
    instructions: '',
    units: 1,
    unitPrice: 0,
    amount: 0,
  })

  // Nurse intake/output form
  const [entryForm, setEntryForm] = useState({
    time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    inputFluid: '',
    inputAmountMl: '',
    outputType: '',
    outputAmountMl: '',
    notes: '',
  })

  const loadOrders = async () => {
    try {
      setLoading(true)
      const res = await ivFluidApi.getIvFluidByPatient(patientId, {
        ...(dependantId ? { dependantId } : {}),
      })
      setData(prev => ({ ...prev, orders: res?.data?.orders || (Array.isArray(res?.data) ? res.data : []) }))
    } catch (err) {
      console.error('Failed to load IV fluid orders', err)
    } finally {
      setLoading(false)
    }
  }

  const loadConsumablesInventory = async () => {
    try {
      setLoadingInventory(true)
      const res = await getInventories()
      const raw = res?.data ?? res ?? []
      const list = Array.isArray(raw) ? raw : raw?.data ?? []
      setInventoryList(list)
    } catch (error) {
      console.error('Error fetching inventory:', error)
    } finally {
      setLoadingInventory(false)
    }
  }

  useEffect(() => {
    if (showConsumablesModal && inventoryList.length === 0) {
      loadConsumablesInventory()
    }
  }, [showConsumablesModal])

  const filteredConsumables = useMemo(() => {
    const q = consumableSearch.trim().toLowerCase()
    if (!q) return []
    return inventoryList.filter((item) => {
      const name = String(item?.name || item?.itemName || '').toLowerCase()
      return name.includes(q)
    })
  }, [inventoryList, consumableSearch])

  const loadData = async (dateToFetch = selectedDate) => {
    try {
      setLoading(true)
      const res = await ivFluidApi.getIvFluidByPatient(patientId, {
        date: dateToFetch,
        ...(dependantId ? { dependantId } : {}),
      })
      const payload = res?.data ?? res ?? {}
      setData({
        entries: Array.isArray(payload.entries) ? payload.entries : [],
        orders: Array.isArray(payload.orders) ? payload.orders : [],
        dailyTotalInput: Number(payload.dailyTotalInput || 0),
        dailyTotalOutput: Number(payload.dailyTotalOutput || 0),
        date: payload.date || dateToFetch,
      })
    } catch (err) {
      console.error('Failed to load IV fluid records', err)
      toast.error('Failed to load fluid balance records')
    } finally {
      setLoading(false)
    }
  }

  const openRegimenHistory = async (order) => {
    setHistoryModalOrder(order)
    setHistoryEntries([])
    setHistoryEntriesError(false)
    setLoadingHistoryEntries(true)

    try {
      const res = await ivFluidApi.getIvFluidByPatient(patientId, {
        ...(dependantId ? { dependantId } : {}),
      })
      const payload = res?.data ?? res ?? {}
      setHistoryEntries(Array.isArray(payload.entries) ? payload.entries : [])
    } catch (error) {
      console.error('Failed to load IV fluid history:', error)
      setHistoryEntriesError(true)
      toast.error('Failed to load infusion history')
    } finally {
      setLoadingHistoryEntries(false)
    }
  }

  const loadPharmacyInventory = async () => {
    try {
      setLoadingServices(true)
      const res = await getInventories()
      const raw = res?.data ?? res ?? []
      const list = Array.isArray(raw) ? raw : raw?.data ?? []
      setLabServices(list)
    } catch (err) {
      console.error('Failed to load pharmacy inventory for IV fluids', err)
    } finally {
      setLoadingServices(false)
    }
  }

  useEffect(() => {
    loadData(selectedDate)
  }, [patientId, dependantId, selectedDate])

  useEffect(() => {
    if (showOrderModal && labServices.length === 0) {
      loadPharmacyInventory()
    }
  }, [showOrderModal])

  const filteredLabServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase()
    if (!q) {
      return [...labServices].sort((a, b) => {
        const aName = (a.name || '').toLowerCase()
        const bName = (b.name || '').toLowerCase()
        return aName.localeCompare(bName)
      })
    }
    return labServices.filter((s) => {
      const name = String(s?.name || '').toLowerCase()
      const batch = String(s?.batchNumber || '').toLowerCase()
      return name.includes(q) || batch.includes(q)
    })
  }, [labServices, serviceSearch])

  const handleSelectService = (service) => {
    setSelectedService(service)
    const unitPrice = Number(service?.sellingPrice || 0)
    const currentUnits = Number(orderForm.units || 1)
    setOrderForm((prev) => ({
      ...prev,
      fluidName: service.name || prev.fluidName,
      volumeMl: parseFloat(getContainerVolume(service)) || prev.volumeMl,
      unitPrice,
      amount: unitPrice * currentUnits,
    }))
  }

  const handleUnitsChange = (newUnits) => {
    const units = Math.max(1, Number(newUnits) || 1)
    setOrderForm((prev) => ({
      ...prev,
      units,
      amount: prev.unitPrice ? prev.unitPrice * units : prev.amount,
    }))
  }

  const handleOrderChange = (e) => {
    const { name, value } = e.target
    setOrderForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleEntryChange = (e) => {
    const { name, value } = e.target
    setEntryForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleSaveOrder = async (e) => {
    e.preventDefault()
    const fluidToPrescribe = orderForm.fluidName?.trim() || ''

    if (!fluidToPrescribe) {
      return toast.error('Please specify an IV fluid description')
    }
    if (!orderForm.rateOrFrequency.trim()) {
      return toast.error('Please specify the rate or infusion frequency')
    }

    setSaving(true)
    try {
      const units = Number(orderForm.units || 1)
      const calculatedAmount = orderForm.amount || (orderForm.unitPrice ? orderForm.unitPrice * units : 0)

      await ivFluidApi.createIvFluidOrder({
        patientId,
        ...(dependantId ? { dependantId } : {}),
        consultationId,
        admissionId,
        fluidName: fluidToPrescribe,
        volumeMl: Number(orderForm.volumeMl || 500),
        rateOrFrequency: orderForm.rateOrFrequency.trim(),
        instructions: orderForm.instructions.trim(),
        serviceChargeId: selectedService?.id || selectedService?._id || undefined,
        amount: calculatedAmount > 0 ? calculatedAmount : undefined,
        units,
      }, viewedAdmissionId)

      toast.success('IV fluid regimen prescribed and queued for pharmacy and admission billing')
      setShowOrderModal(false)
      setOrderForm({
        fluidName: 'Normal Saline 0.9%',
        customFluidName: '',
        volumeMl: 500,
        rateOrFrequency: '500ml 8-hourly',
        instructions: '',
        units: 1,
        unitPrice: 0,
        amount: 0,
      })
      setSelectedService(null)
      setServiceSearch('')
      await loadData(selectedDate)
    } catch (err) {
      console.error('Failed to prescribe fluid', err)
      toast.error(err?.response?.data?.error || 'Failed to prescribe fluid')
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateOrderStatus = async (orderId, newStatus, ord) => {
    if (newStatus === 'completed' && ord) {
      const isCleared = ord.isPaid || ord.paymentStatus === 'paid' || ord.paymentStatus === 'approved'
      if (!isCleared) {
        setConfirmCompleteModal(ord)
        return
      }
    }
    executeUpdateOrderStatus(orderId, newStatus)
  }

  const executeUpdateOrderStatus = async (orderId, newStatus) => {
    setUpdatingOrderId(orderId)
    try {
      await ivFluidApi.updateIvFluidOrderStatus(orderId, newStatus, viewedAdmissionId)
      toast.success(`Fluid regimen marked as ${newStatus}`)
      setConfirmCompleteModal(null)
      await loadData(selectedDate)
    } catch (err) {
      console.error('Failed to update status', err)
      toast.error('Failed to update regimen status')
    } finally {
      setUpdatingOrderId(null)
    }
  }

  const handleDispenseOrder = async (order) => {
    const orderId = order._id || order.id
    setDispensingOrderId(orderId)
    try {
      const result = await ivFluidApi.dispenseIvFluidOrder(orderId)
      toast.success(result?.message || 'IV fluid dispensed')
      await loadData(selectedDate)
    } catch {
      // The API client has already shown the reason
    } finally {
      setDispensingOrderId(null)
    }
  }

  const handleOrderConsumables = async (e) => {
    e.preventDefault();
    if (!showConsumablesModal) return;
    if (selectedConsumables.length === 0) {
      return toast.error('Please select at least one consumable item');
    }

    setSaving(true);
    const orderId = showConsumablesModal._id || showConsumablesModal.id;
    try {
      const items = selectedConsumables.map(c => ({
        itemName: c.name || c.itemName,
        quantity: c.quantity || 1
      }));
      
      await ivFluidApi.orderIvFluidConsumables(orderId, { items }, viewedAdmissionId);
      toast.success('Consumables ordered and sent to Pharmacy');
      setShowConsumablesModal(null);
      setSelectedConsumables([]);
      setConsumableSearch('');
      await loadData(selectedDate);
    } catch (err) {
      console.error('Failed to order consumables', err);
      toast.error(err?.response?.data?.error || 'Failed to order consumables');
    } finally {
      setSaving(false);
    }
  };

  const handleDispenseConsumable = async (orderId, consumableId) => {
    setDispensingId(consumableId)
    try {
      await ivFluidApi.dispenseIvFluidConsumables(orderId, consumableId)
      toast.success('Consumables marked as dispensed')
      await loadOrders()
    } catch (err) {
      console.error('Failed to dispense consumables', err)
      toast.error(err?.response?.data?.error || 'Failed to dispense')
    } finally {
      setDispensingId(null)
    }
  }

  const renderPaymentBadge = (ord) => {
    const status = ord.paymentStatus || (ord.isPaid ? 'paid' : 'pending')
    if (status === 'paid' || ord.isPaid) {
      return (
        <span className="badge badge-success text-white font-bold text-xs py-1.5 px-2.5 flex items-center gap-1 shadow-xs">
          <FaCheckCircle className="w-2.5 h-2.5" /> Paid
        </span>
      )
    }
    if (status === 'approved') {
      return (
        <span className="badge badge-info text-white font-bold text-xs py-1.5 px-2.5 flex items-center gap-1 shadow-xs">
          <FaShieldAlt className="w-2.5 h-2.5" /> HMO Approved
        </span>
      )
    }
    return (
      <span className="badge badge-warning text-base-content font-bold text-xs py-1.5 px-2.5 flex items-center gap-1 shadow-xs">
        <FaClock className="w-2.5 h-2.5" /> Awaiting Payment / Approval
      </span>
    )
  }

  const handleSaveEntry = async (e) => {
    e.preventDefault()
    if (!entryForm.inputAmountMl && !entryForm.outputAmountMl) {
      return toast.error('Please enter either an intake or output amount')
    }

    setSaving(true)
    try {
      await ivFluidApi.createIvFluidEntry({
        patientId,
        ...(dependantId ? { dependantId } : {}),
        consultationId,
        date: selectedDate,
        time:
          entryForm.time ||
          new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        inputFluid: entryForm.inputFluid.trim(),
        inputAmountMl: entryForm.inputAmountMl ? Number(entryForm.inputAmountMl) : 0,
        outputType: entryForm.outputType.trim(),
        outputAmountMl: entryForm.outputAmountMl ? Number(entryForm.outputAmountMl) : 0,
        notes: entryForm.notes.trim(),
      }, viewedAdmissionId)

      toast.success('Fluid intake/output balance entry recorded')
      setShowAddModal(false)
      setEntryForm({
        time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        inputFluid: '',
        inputAmountMl: '',
        outputType: '',
        outputAmountMl: '',
        notes: '',
      })
      await loadData(selectedDate)
    } catch (err) {
      console.error('Failed to save fluid entry', err)
      toast.error(err?.response?.data?.error || 'Failed to save entry')
    } finally {
      setSaving(false)
    }
  }

  const netBalance = data.dailyTotalInput - data.dailyTotalOutput
  const activeOrders = (data.orders || []).filter((o) => o.status === 'active')
  const completedOrders = (data.orders || []).filter((o) => o.status === 'completed')

  return (
    <div className="space-y-6">
      {/* Header & Role-specific actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-base-100 p-4 rounded-2xl border border-base-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-primary/10 text-primary rounded-xl">
            <FaTint className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-base-content">
              IV Fluid Regimen & Intake/Output Balance
            </h3>
            <p className="text-xs text-base-content/60">
              Physician infusion directives and nursing cumulative fluid balance ledger
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Picker */}
          <div className="flex items-center gap-1.5 bg-base-200/70 px-3 py-1.5 rounded-xl border border-base-200">
            <FaCalendarAlt className="text-base-content/50 text-xs" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-xs font-semibold text-base-content focus:outline-none"
            />
          </div>

          {/* Doctor Order Regimen Button */}
          <div className="flex gap-2">
            {isDoctor && (
              <button
                onClick={() => setShowOrderModal(true)}
                className="btn btn-sm btn-primary rounded-xl gap-2 font-semibold shadow-sm"
              >
                <FaPlus className="w-3 h-3" /> Prescribe IV Regimen
              </button>
            )}
            {/* Nurse Log Balance Button */}
            {isNurse && (
              <button
                onClick={() => setShowAddModal(true)}
                className="btn btn-sm btn-success rounded-xl text-white gap-2 font-semibold shadow-sm"
              >
                <FaPlus className="w-3 h-3" /> Log Intake / Output
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Active Regimen Banner (Doctors & Nurses) */}
      <div className="bg-base-100 rounded-2xl border border-base-200 p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-base-200 pb-2">
          <h4 className="font-bold text-sm text-base-content flex items-center gap-2">
            <FaPrescriptionBottleAlt className="text-primary" />
            Active Physician IV Fluid Regimens ({activeOrders.length})
          </h4>
          {isDoctor && (
            <button
              onClick={() => setShowOrderModal(true)}
              className="btn btn-xs btn-outline btn-primary rounded-lg"
            >
              + New Regimen
            </button>
          )}
        </div>

        {activeOrders.length === 0 ? (
          <div className="text-xs text-base-content/50 py-3 text-center">
            No active IV fluid regimens prescribed for this patient.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeOrders.map((ord) => {
              const isCleared = ord.isPaid || ord.paymentStatus === 'paid' || ord.paymentStatus === 'approved'

              return (
                <div
                  key={ord._id || ord.id}
                  className="p-4 rounded-xl bg-primary/5 border border-primary/20 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm text-base-content">
                        {ord.fluidName} ({ord.volumeMl || 500}ml)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="badge badge-primary badge-xs font-bold uppercase">
                          {ord.rateOrFrequency}
                        </span>
                        {ord.isDispensed ? (
                          <span className="badge badge-success badge-xs text-white">Dispensed</span>
                        ) : isPharmacist ? (
                          <span className="badge badge-warning badge-xs">Awaiting Pharmacy</span>
                        ) : null}
                        {ord.isDispensed && ord.dispensedByName && (
                          <span className="text-[10px] text-base-content/60">By {ord.dispensedByName}</span>
                        )}
                        {renderPaymentBadge(ord)}
                      </div>
                    </div>

                    {ord.instructions && (
                      <p className="text-xs text-base-content/70 italic bg-base-100/60 p-2 rounded-lg border border-base-200">
                        &quot;{ord.instructions}&quot;
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-base-content/70 pt-1">
                      <span className="flex items-center gap-1 font-medium">
                        <FaUserMd className="text-primary w-3 h-3" />
                        {ord.doctorName || 'Attending Physician'}
                      </span>
                      {ord.amount !== undefined && ord.amount !== null && (
                        <div className="flex items-center gap-1 font-semibold text-base-content">
                          <FaMoneyBillWave className="w-3 h-3 text-success" />
                          <span>Billed: ₦{Number(ord.amount).toLocaleString()}</span>
                          {ord.units && <span className="text-[11px] text-base-content/60">({ord.units} {pluralNoun('bag', ord.units)})</span>}
                        </div>
                      )}
                      <span>{formatNigeriaDateTimeShort(ord.orderedAt || ord.createdAt)}</span>
                    </div>

                    {ord.isDispensed && (ord.dispensedByName || ord.dispensedAt) && (
                      <div className="rounded-lg border border-success/20 bg-success/5 px-2.5 py-1.5 text-[10px] text-base-content">
                        <span className="font-semibold">Dispensed by:</span> {ord.dispensedByName || 'Pharmacist'}
                        {ord.dispensedAt && <span className="ml-2">@ {formatNigeriaDateTimeShort(ord.dispensedAt)}</span>}
                      </div>
                    )}

                    {/* Nurse Clearance Status Indicator */}
                    {isNurse && (
                      <div className="pt-1">
                        {isCleared ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-success/10 text-success text-[11px] font-semibold border border-success/20">
                            <FaCheckCircle className="w-3 h-3" /> Payment Cleared: Approved for infusion administration
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-warning/10 text-base-content text-[11px] font-semibold border border-warning/30">
                            <FaExclamationTriangle className="w-3 h-3 text-warning" /> Payment Pending: Awaiting Cashier receipt or HMO authorization
                          </div>
                        )}
                      </div>
                    )}

                    {/* Consumables History Display */}
                    {ord.consumableOrders && ord.consumableOrders.length > 0 && (
                      <div className="mt-2 space-y-2">
                        {ord.consumableOrders.map((cons) => (
                          <div key={cons._id || cons.id} className="p-2.5 rounded-xl bg-base-200/50 border border-base-300 text-xs">
                            <div className="flex items-center justify-between mb-1.5 border-b border-base-200 pb-1.5">
                              <span className="font-semibold text-primary flex items-center gap-1.5">
                                <FaPlus className="w-3 h-3" /> Consumables Order
                              </span>
                              {cons.isDispensed ? (
                                <span className="badge badge-success text-white badge-xs font-bold gap-1">
                                  <FaCheckCircle className="w-2.5 h-2.5" /> Dispensed
                                </span>
                              ) : (
                                <span className="badge badge-warning badge-xs font-bold gap-1">
                                  <FaClock className="w-2.5 h-2.5" /> Pending Pharmacy
                                </span>
                              )}
                            </div>
                            <ul className="space-y-1 pl-1">
                              {cons.items.map((item, idx) => (
                                <li key={idx} className="font-medium text-base-content/80">• {item.quantity}x {item.itemName}</li>
                              ))}
                            </ul>
                            <div className="mt-1.5 pt-1.5 border-t border-base-200/50 text-[10px] text-base-content/60 flex flex-wrap justify-between gap-2">
                              <span>Ordered by {cons.orderedByName}</span>
                              {cons.isDispensed && <span className="text-success">Dispensed by {cons.dispensedByName}</span>}
                            </div>
                            
                            {/* Pharmacist Action */}
                            {isPharmacist && !cons.isDispensed && (
                              <div className="mt-2 pt-2 border-t border-base-200 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleDispenseConsumable(ord._id || ord.id, cons._id || cons.id)}
                                  disabled={dispensingId === (cons._id || cons.id)}
                                  className="btn btn-xs btn-primary rounded-lg font-bold shadow-sm"
                                >
                                  {dispensingId === (cons._id || cons.id) ? 'Marking...' : 'Mark Dispensed'}
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {isPharmacist && !ord.isDispensed && (
                    <button
                      type="button"
                      onClick={() => handleDispenseOrder(ord)}
                      disabled={dispensingOrderId === (ord._id || ord.id)}
                      className="btn btn-sm btn-primary rounded-xl font-bold"
                    >
                      {dispensingOrderId === (ord._id || ord.id) ? 'Marking...' : 'Mark IV Fluid Dispensed'}
                    </button>
                  )}

                  {isNurse && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-primary/10">
                      <button
                        onClick={() => setShowConsumablesModal(ord)}
                        className="btn btn-xs btn-outline rounded-lg gap-1"
                      >
                        <FaPlus className="w-2.5 h-2.5" /> Order Consumables
                      </button>
                      <button
                        onClick={() => {
                          if (!isCleared) {
                            setConfirmLogInfusionModal(ord)
                            return
                          }
                          setEntryForm((prev) => ({
                            ...prev,
                            inputFluid: ord.fluidName,
                            inputAmountMl: ord.volumeMl || 500,
                          }))
                          setShowAddModal(true)
                        }}
                        className={`btn btn-xs text-white rounded-lg gap-1 ${
                          isCleared ? 'btn-success' : 'btn-warning text-black'
                        }`}
                      >
                        <FaTint className="w-2.5 h-2.5" /> Log Infusion
                      </button>
                      <button
                        onClick={() => handleUpdateOrderStatus(ord._id || ord.id, 'completed', ord)}
                        disabled={updatingOrderId === (ord._id || ord.id)}
                        className="btn btn-xs btn-outline rounded-lg gap-1"
                      >
                        <FaCheckCircle className="w-2.5 h-2.5" /> Mark Completed
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Daily Total Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Intake */}
        <div className="bg-base-100 p-4 rounded-2xl border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-info flex items-center gap-1.5">
              <FaArrowDown className="w-3.5 h-3.5" /> Total Intake (Input)
            </span>
            <div className="text-2xl font-black text-base-content mt-1">
              {data.dailyTotalInput} <span className="text-sm font-semibold text-base-content/50">ml</span>
            </div>
            <p className="text-[11px] text-base-content/50 mt-0.5">Cumulative infusion for {selectedDate}</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-info/10 text-info flex items-center justify-center font-bold">
            IN
          </div>
        </div>

        {/* Total Output */}
        <div className="bg-base-100 p-4 rounded-2xl border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-warning flex items-center gap-1.5">
              <FaArrowUp className="w-3.5 h-3.5" /> Total Output
            </span>
            <div className="text-2xl font-black text-base-content mt-1">
              {data.dailyTotalOutput} <span className="text-sm font-semibold text-base-content/50">ml</span>
            </div>
            <p className="text-[11px] text-base-content/50 mt-0.5">Urine, drainage & losses</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-warning/10 text-warning flex items-center justify-center font-bold">
            OUT
          </div>
        </div>

        {/* Net Fluid Balance */}
        <div className="bg-base-100 p-4 rounded-2xl border border-base-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-base-content/70 flex items-center gap-1.5">
              <FaBalanceScale className="w-3.5 h-3.5 text-primary" /> Net Fluid Balance
            </span>
            <div
              className={`text-2xl font-black mt-1 ${
                netBalance > 0 ? 'text-info' : netBalance < 0 ? 'text-warning' : 'text-base-content'
              }`}
            >
              {netBalance > 0 ? `+${netBalance}` : netBalance}{' '}
              <span className="text-sm font-semibold text-base-content/50">ml</span>
            </div>
            <p className="text-[11px] text-base-content/50 mt-0.5">
              {netBalance > 0 ? 'Positive balance (retaining)' : netBalance < 0 ? 'Negative balance (deficit)' : 'Even balance'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
            NET
          </div>
        </div>
      </div>

      {/* Fluid Balance Log Table */}
      <div className="bg-base-100 rounded-2xl border border-base-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-base-200 flex items-center justify-between">
          <h4 className="font-bold text-base text-base-content">
            Fluid Balance Log for {selectedDate} ({data.entries.length} entries)
          </h4>
        </div>

        {loading ? (
          <div className="p-8 text-center">
            <span className="loading loading-spinner loading-md text-primary"></span>
          </div>
        ) : data.entries.length === 0 ? (
          <div className="p-10 text-center text-xs text-base-content/50">
            No fluid balance entries logged for {selectedDate}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-sm w-full text-xs min-w-[650px]">
              <thead className="bg-base-200/60 uppercase tracking-wider text-base-content/70">
                <tr>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Fluid Intake (Infusion)</th>
                  <th className="py-3 px-4 text-info">Input (ml)</th>
                  <th className="py-3 px-4">Output Classification</th>
                  <th className="py-3 px-4 text-warning">Output (ml)</th>
                  <th className="py-3 px-4">Logged By / Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-base-200">
                {data.entries.map((entry) => (
                  <tr key={entry._id || entry.id} className="hover:bg-base-200/40">
                    <td className="py-3 px-4 font-bold text-base-content">{entry.time}</td>
                    <td className="py-3 px-4 font-medium text-base-content">
                      {entry.inputFluid || '—'}
                    </td>
                    <td className="py-3 px-4 font-bold text-info">
                      {entry.inputAmountMl ? `${entry.inputAmountMl} ml` : '—'}
                    </td>
                    <td className="py-3 px-4 font-medium text-base-content">
                      {entry.outputType || '—'}
                    </td>
                    <td className="py-3 px-4 font-bold text-warning">
                      {entry.outputAmountMl ? `${entry.outputAmountMl} ml` : '—'}
                    </td>
                    <td className="py-3 px-4 text-base-content/70">
                      <div className="flex items-center gap-1 font-medium text-base-content">
                        <FaUserNurse className="text-success w-3 h-3" />
                        {entry.recordedByName || 'Nurse'}
                      </div>
                      {entry.notes && (
                        <div className="text-[11px] text-base-content/50 italic mt-0.5">{entry.notes}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* History of IV Fluid Regimens */}
      <div className="bg-base-100 rounded-2xl border border-base-200 shadow-sm overflow-hidden mt-6">
        <div className="p-4 sm:p-5 border-b border-base-200 flex items-center justify-between">
          <h4 className="font-bold text-base text-base-content flex items-center gap-2">
            <FaClock className="text-primary" /> IV Fluid Regimen History
          </h4>
        </div>
        
        {!data.orders || data.orders.length === 0 ? (
          <div className="p-10 text-center text-xs text-base-content/50">
            No IV fluid regimens found in history.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table table-sm w-full text-xs min-w-[650px]">
              <thead className="bg-base-200/60 uppercase tracking-wider text-base-content/70">
                <tr>
                  <th className="py-3 px-4">Date Ordered</th>
                  <th className="py-3 px-4">Fluid Description</th>
                  <th className="py-3 px-4">Volume (ml)</th>
                  <th className="py-3 px-4">Prescribed By</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-base-200">
                {[...data.orders].sort((a, b) => new Date(b.orderedAt || b.createdAt) - new Date(a.orderedAt || a.createdAt)).map((ord) => (
                  <tr 
                    key={ord._id || ord.id} 
                    className="hover:bg-base-200/40 cursor-pointer transition-colors"
                    onClick={() => openRegimenHistory(ord)}
                  >
                    <td className="py-3 px-4 font-medium text-base-content whitespace-nowrap">
                      {formatNigeriaDateTimeShort(ord.orderedAt || ord.createdAt)}
                    </td>
                    <td className="py-3 px-4 font-bold text-base-content">
                      {ord.fluidName}
                      <div className="text-[11px] text-base-content/60 font-normal mt-0.5">{ord.rateOrFrequency}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-base-content">
                      {ord.volumeMl || 500} ml
                    </td>
                    <td className="py-3 px-4 text-base-content">
                      <div className="flex items-center gap-1">
                        <FaUserMd className="text-primary w-3 h-3" />
                        {ord.doctorName || 'Doctor'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {ord.status === 'completed' ? (
                        <span className="badge badge-success badge-sm text-white font-semibold">Completed</span>
                      ) : (
                        <span className="badge badge-primary badge-sm font-semibold">Active</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Doctor Prescribe IV Fluid Regimen Modal */}
      {showOrderModal && (
        <div 
          className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => e.target === e.currentTarget && setShowOrderModal(false)}
        >
          <div className="bg-base-100 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-base-300 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-base-200 pb-3">
              <h3 className="text-base font-bold text-base-content flex items-center gap-2">
                <FaPrescriptionBottleAlt className="text-primary" /> Prescribe IV Fluid Regimen (Pharmacy Inventory)
              </h3>
              <button
                type="button"
                onClick={() => setShowOrderModal(false)}
                className="btn btn-sm btn-ghost btn-circle"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveOrder} className="space-y-4">
              {/* Pharmacy stock selection */}
              <div className="p-3.5 rounded-xl bg-base-200/50 border border-base-300 space-y-2">
                <label className="block text-xs font-bold text-base-content flex items-center justify-between">
                  <span>Pick from Pharmacy Inventory *</span>
                  <span className="text-[11px] text-primary font-normal">Billed under Pharmacy</span>
                </label>

                <div className="relative">
                  <FaSearch className="absolute left-3 top-2.5 text-base-content/40 text-xs" />
                  <input
                    type="text"
                    value={serviceSearch}
                    onChange={(e) => setServiceSearch(e.target.value)}
                    placeholder="Search IV fluids or pharmacy items..."
                    className="input input-bordered input-sm w-full pl-8 rounded-xl text-xs"
                  />
                </div>

                <div className="max-h-32 overflow-y-auto border border-base-300 rounded-xl bg-base-100 divide-y divide-base-200 text-xs">
                  {loadingServices ? (
                    <div className="p-3 text-center text-xs text-base-content/50">
                      Loading Pharmacy inventory...
                    </div>
                  ) : filteredLabServices.length === 0 ? (
                    <div className="p-3 text-center text-xs text-base-content/50">
                      No matching pharmacy inventory items found
                    </div>
                  ) : (
                    filteredLabServices.map((srv) => {
                      const isSel = (selectedService?.id || selectedService?._id) === (srv.id || srv._id)
                      return (
                        <div
                          key={srv.id || srv._id}
                          onClick={() => handleSelectService(srv)}
                          className={`p-2.5 cursor-pointer flex items-center justify-between transition-colors ${
                            isSel ? 'bg-primary/10 text-primary font-bold' : 'hover:bg-base-200/60'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate font-medium">
                              {srv.name} {srv.strength ? `(${srv.strength})` : ''}
                            </div>
                            <div className="text-[10px] text-base-content/50 uppercase">
                              {srv.form || 'General'} · <span className="normal-case">{Number(srv.stock) > 0 ? `${formatStock(srv)} in stock` : 'Out of stock'}</span>
                            </div>
                          </div>
                          <div className="font-bold text-xs whitespace-nowrap">
                             ₦{Number(srv.sellingPrice || 0).toLocaleString()}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                {selectedService && (
                  <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-primary">Selected: </span>
                      <span className="font-medium text-base-content">
                        {selectedService.name}{selectedService.strength ? ` (${selectedService.strength})` : ''}
                      </span>
                    </div>
                    <div className="font-bold text-primary">
                      ₦{Number(selectedService.sellingPrice || 0).toLocaleString()} per {getStockNoun(selectedService)}
                    </div>
                  </div>
                )}
              </div>

              {/* Standard Fluid Selection / Override */}
              <div>
                <label className="block text-xs font-semibold text-base-content/70 mb-1">
                  Fluid Description / Classification *
                </label>
                <input
                  type="text"
                  name="fluidName"
                  value={orderForm.fluidName}
                  onChange={handleOrderChange}
                  placeholder="e.g. 5% Dextrose in Normal Saline"
                  className="input input-bordered input-sm w-full rounded-xl text-xs"
                  required
                />
              </div>

              {/* Custom fluid input removed since description is now free text */}

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-base-content/70 mb-1">
                    Number of {pluralNoun(selectedService ? getStockNoun(selectedService) : 'bag')} *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    name="units"
                    value={orderForm.units}
                    onChange={(e) => handleUnitsChange(e.target.value)}
                    className="input input-bordered input-sm w-full rounded-xl text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-base-content/70 mb-1">
                    Volume (ml) *
                  </label>
                  <input
                    type="number"
                    name="volumeMl"
                    value={orderForm.volumeMl}
                    onChange={handleOrderChange}
                    placeholder="500"
                    className="input input-bordered input-sm w-full rounded-xl text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-base-content/70 mb-1">
                    Rate / Frequency *
                  </label>
                  <input
                    type="text"
                    name="rateOrFrequency"
                    value={orderForm.rateOrFrequency}
                    onChange={handleOrderChange}
                    placeholder="e.g. 500ml 8-hourly"
                    className="input input-bordered input-sm w-full rounded-xl text-xs"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-base-content/70 mb-1">
                  Clinical Directives / Notes
                </label>
                <textarea
                  name="instructions"
                  value={orderForm.instructions}
                  onChange={handleOrderChange}
                  placeholder="Special instructions for nursing administration, cannula site, additives..."
                  className="textarea textarea-bordered textarea-sm w-full rounded-xl text-xs h-18"
                />
              </div>

              {/* Total Billed Display */}
              <div className="p-3 rounded-xl bg-base-200/60 border border-base-300 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-base-content/80">Total billed under Pharmacy:</span>
                  <p className="text-[11px] text-base-content/50">Sent to HMO or Cashier for payment/approval</p>
                </div>
                <div className="text-base font-black text-primary">
                  ₦{Number(orderForm.amount || 0).toLocaleString()}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOrderModal(false)}
                  className="btn btn-sm btn-ghost rounded-xl"
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-sm btn-primary rounded-xl font-semibold"
                >
                  {saving ? 'Prescribing...' : 'Prescribe & Bill Regimen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Nurse Record Intake/Output Modal */}
      {showAddModal && (
        <div 
          className="fixed inset-0 z-100 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => e.target === e.currentTarget && setShowAddModal(false)}
        >
          <div className="bg-base-100 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-base-300 space-y-4">
            <div className="flex items-center justify-between border-b border-base-200 pb-3">
              <h3 className="text-base font-bold text-base-content flex items-center gap-2">
                <FaTint className="text-success" /> Record Fluid Intake & Output
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="btn btn-sm btn-ghost btn-circle"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-base-content/70 mb-1">
                    Time (HH:mm) *
                  </label>
                  <input
                    type="time"
                    name="time"
                    value={entryForm.time}
                    onChange={handleEntryChange}
                    className="input input-bordered input-sm w-full rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-base-content/70 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="input input-bordered input-sm w-full rounded-xl"
                  />
                </div>
              </div>

              {/* Intake section */}
              <div className="bg-info/5 p-3 rounded-xl border border-info/20 space-y-2">
                <h5 className="text-xs font-bold text-info uppercase tracking-wider">
                  Fluid Intake (Infusion / Oral)
                </h5>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    name="inputFluid"
                    value={entryForm.inputFluid}
                    onChange={handleEntryChange}
                    placeholder="e.g. Normal Saline, D5W, Oral Water"
                    className="input input-bordered input-sm w-full rounded-xl text-xs"
                  />
                  <input
                    type="number"
                    name="inputAmountMl"
                    value={entryForm.inputAmountMl}
                    onChange={handleEntryChange}
                    placeholder="Infused (ml) e.g. 500"
                    className="input input-bordered input-sm w-full rounded-xl text-xs"
                  />
                </div>
              </div>

              {/* Output section */}
              <div className="bg-warning/5 p-3 rounded-xl border border-warning/20 space-y-2">
                <h5 className="text-xs font-bold text-warning uppercase tracking-wider">
                  Fluid Output (Excretion / Losses)
                </h5>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    name="outputType"
                    value={entryForm.outputType}
                    onChange={handleEntryChange}
                    placeholder="e.g. Urine, Vomitus, Drain"
                    className="input input-bordered input-sm w-full rounded-xl text-xs"
                  />
                  <input
                    type="number"
                    name="outputAmountMl"
                    value={entryForm.outputAmountMl}
                    onChange={handleEntryChange}
                    placeholder="Output (ml) e.g. 350"
                    className="input input-bordered input-sm w-full rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-base-content/70 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  name="notes"
                  value={entryForm.notes}
                  onChange={handleEntryChange}
                  placeholder="e.g. Infused via 20G IV cannula; clear straw-colored urine"
                  className="input input-bordered input-sm w-full rounded-xl text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn btn-sm btn-ghost rounded-xl"
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-sm btn-success text-white rounded-xl font-semibold gap-2"
                >
                  {saving ? 'Saving...' : 'Save Balance Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Consumables Order Modal */}
      {showConsumablesModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setShowConsumablesModal(null)
              setSelectedConsumables([])
              setConsumableSearch('')
            }
          }}
        >
          <div className="bg-base-100 rounded-2xl max-w-lg w-full shadow-2xl border border-base-300 flex flex-col max-h-[90vh] animate-scaleUp">
            <div className="flex items-center justify-between p-4 border-b border-base-200">
              <div>
                <h3 className="font-bold text-lg text-base-content flex items-center gap-2">
                  <FaPlus className="text-primary w-4 h-4" /> Order Consumables
                </h3>
                <p className="text-xs text-base-content/60 mt-0.5">
                  For IV Fluid: {showConsumablesModal.fluidName} ({showConsumablesModal.volumeMl}ml)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowConsumablesModal(null)
                  setSelectedConsumables([])
                  setConsumableSearch('')
                }}
                className="btn btn-ghost btn-circle btn-sm"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Search Items */}
              <div>
                <label className="block text-xs font-semibold text-base-content/70 mb-1">
                  Search Pharmacy/Inventory Items
                </label>
                <div className="relative">
                  <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/40 w-3.5 h-3.5" />
                  <input
                    type="text"
                    value={consumableSearch}
                    onChange={(e) => setConsumableSearch(e.target.value)}
                    placeholder="e.g. IV Cannula 20G, Giving Set, Syringe..."
                    className="input input-bordered input-sm w-full pl-9 rounded-xl text-sm"
                  />
                  {loadingInventory && (
                    <span className="loading loading-spinner loading-xs absolute right-3 top-1/2 -translate-y-1/2 text-primary"></span>
                  )}
                </div>

                {/* Search Results */}
                {consumableSearch.length > 1 && filteredConsumables.length > 0 && (
                  <div className="mt-2 border border-base-200 rounded-xl overflow-hidden shadow-sm max-h-40 overflow-y-auto">
                    {filteredConsumables.map((item) => (
                      <div
                        key={item._id || item.id}
                        className="p-2 hover:bg-base-200/50 cursor-pointer text-sm flex items-center justify-between border-b border-base-200 last:border-0"
                        onClick={() => {
                          if (!selectedConsumables.find(c => (c.id || c._id) === (item.id || item._id))) {
                            setSelectedConsumables([...selectedConsumables, { ...item, quantity: 1 }])
                          }
                          setConsumableSearch('')
                        }}
                      >
                        <span className="font-medium text-base-content">{item.itemName || item.name} <span className="text-xs font-normal text-base-content/60">({formatStock(item)} in stock)</span></span>
                        <FaPlus className="w-3 h-3 text-primary" />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected Items */}
              {selectedConsumables.length > 0 && (
                <div className="bg-base-200/30 p-3 rounded-xl border border-base-200 space-y-2">
                  <h4 className="text-xs font-bold text-base-content uppercase tracking-wider">
                    Selected Items
                  </h4>
                  <div className="space-y-2">
                    {selectedConsumables.map((item, idx) => (
                      <div key={item._id || item.id || idx} className="flex flex-col sm:flex-row sm:items-center justify-between bg-base-100 p-2.5 rounded-lg border border-base-200 shadow-sm gap-2">
                        <div className="text-sm font-medium text-base-content truncate">
                          {item.itemName || item.name}
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                          <input
                            type="number"
                            min="1"
                            className="input input-bordered input-xs w-16 text-center"
                            value={item.quantity}
                            onChange={(e) => {
                              const newQty = parseInt(e.target.value) || 1
                              const updated = [...selectedConsumables]
                              updated[idx].quantity = newQty
                              setSelectedConsumables(updated)
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const updated = [...selectedConsumables]
                              updated.splice(idx, 1)
                              setSelectedConsumables(updated)
                            }}
                            className="btn btn-ghost btn-xs text-error p-1"
                          >
                            <FaTrashAlt className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  
                  {/* Manual Entry Fallback */}
                  <div className="pt-2 border-t border-base-200 mt-2">
                    <p className="text-[10px] text-base-content/50 italic text-center">
                      Note: You are currently ordering consumables without billing attached. 
                      Once confirmed, they will be sent to the Pharmacist for dispensing.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-base-200 bg-base-200/30 flex justify-end gap-3 rounded-b-2xl">
              <button
                type="button"
                onClick={() => {
                  setShowConsumablesModal(null)
                  setSelectedConsumables([])
                  setConsumableSearch('')
                }}
                className="btn btn-sm btn-ghost rounded-xl"
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleOrderConsumables}
                disabled={saving || selectedConsumables.length === 0}
                className="btn btn-sm btn-primary text-white rounded-xl font-bold shadow-sm"
              >
                {saving ? 'Placing Order...' : 'Place Consumables Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Warning Modal for Logging Infusion on Unpaid Order */}
      {confirmLogInfusionModal && (
        <div 
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => e.target === e.currentTarget && setConfirmLogInfusionModal(null)}
        >
          <div className="bg-base-100 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-warning/30 space-y-4 animate-scaleUp">
            <div className="flex items-center gap-3 text-warning">
              <div className="p-3 bg-warning/10 rounded-xl">
                <FaExclamationTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-base-content">Payment Pending</h3>
                <p className="text-xs text-base-content/60">
                  IV Fluid Regimen is awaiting clearance
                </p>
              </div>
            </div>

            <p className="text-sm text-base-content/80 leading-relaxed">
              This IV fluid regimen has not been paid for or approved by the HMO yet. Are you sure you want to proceed and log an infusion?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmLogInfusionModal(null)}
                className="btn btn-sm btn-ghost rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryForm((prev) => ({
                    ...prev,
                    inputFluid: confirmLogInfusionModal.fluidName,
                    inputAmountMl: confirmLogInfusionModal.volumeMl || 500,
                  }))
                  setConfirmLogInfusionModal(null)
                  setShowAddModal(true)
                }}
                className="btn btn-sm btn-warning text-black rounded-xl font-semibold gap-2"
              >
                Proceed & Log
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Warning Modal for Completing Unpaid Order */}
      {confirmCompleteModal && (
        <div 
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && updatingOrderId !== (confirmCompleteModal._id || confirmCompleteModal.id)) {
              setConfirmCompleteModal(null)
            }
          }}
        >
          <div className="bg-base-100 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-warning/30 space-y-4 animate-scaleUp">
            <div className="flex items-center gap-3 text-warning">
              <div className="p-3 bg-warning/10 rounded-xl">
                <FaExclamationTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-base-content">Payment Pending</h3>
                <p className="text-xs text-base-content/60">
                  Are you sure you want to mark this complete?
                </p>
              </div>
            </div>

            <p className="text-sm text-base-content/80 leading-relaxed">
              This IV fluid regimen is pending payment or HMO approval. Do you want to proceed with completing it anyway?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmCompleteModal(null)}
                className="btn btn-sm btn-ghost rounded-xl"
                disabled={updatingOrderId === (confirmCompleteModal._id || confirmCompleteModal.id)}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => executeUpdateOrderStatus(confirmCompleteModal._id || confirmCompleteModal.id, 'completed')}
                disabled={updatingOrderId === (confirmCompleteModal._id || confirmCompleteModal.id)}
                className="btn btn-sm btn-warning text-black rounded-xl font-semibold gap-2"
              >
                {updatingOrderId === (confirmCompleteModal._id || confirmCompleteModal.id) ? 'Completing...' : 'Mark Completed'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* History Regimen Details Modal */}
      {historyModalOrder && (
        <div 
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={(e) => e.target === e.currentTarget && setHistoryModalOrder(null)}
        >
          <div className="bg-base-100 rounded-2xl max-w-4xl w-full shadow-2xl border border-base-300 flex flex-col max-h-[85vh] animate-scaleUp">
            <div className="flex items-center justify-between p-4 border-b border-base-200">
              <div>
                <h3 className="font-bold text-lg text-base-content flex items-center gap-2">
                  <FaPrescriptionBottleAlt className="text-primary" /> Regimen Infusion Logs
                </h3>
                <p className="text-xs text-base-content/60 mt-0.5">
                  {historyModalOrder.fluidName} ({historyModalOrder.volumeMl}ml) - {historyModalOrder.rateOrFrequency}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalOrder(null)}
                className="btn btn-sm btn-ghost btn-circle"
              >
                ✕
              </button>
            </div>

            <div className="p-4 flex flex-wrap gap-4 border-b border-base-200 bg-base-200/30">
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold text-base-content/60">Status</span>
                {historyModalOrder.status === 'completed' ? (
                  <span className="badge badge-success badge-sm text-white font-semibold">Completed</span>
                ) : (
                  <span className="badge badge-primary badge-sm font-semibold">Active</span>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold text-base-content/60">Ordered By</span>
                <span className="text-xs font-semibold text-base-content">
                  {historyModalOrder.doctorName || 'Doctor'}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase font-bold text-base-content/60">Date</span>
                <span className="text-xs font-semibold text-base-content">
                  {formatNigeriaDateTimeShort(historyModalOrder.orderedAt || historyModalOrder.createdAt)}
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-0">
              {(() => {
                const associatedLogs = historyEntries
                  .filter(
                    (entry) =>
                      String(entry.inputFluid || '').trim().toLowerCase() ===
                      String(historyModalOrder.fluidName || '').trim().toLowerCase()
                  )
                  .sort((a, b) => {
                    const timestamp = (entry) => {
                      const dateTime = entry.date && entry.time
                        ? `${entry.date}T${entry.time}:00`
                        : entry.createdAt
                      return new Date(dateTime || 0).getTime()
                    }
                    return timestamp(b) - timestamp(a)
                  })

                if (loadingHistoryEntries) {
                  return (
                    <div className="p-8 text-center">
                      <span className="loading loading-spinner loading-md text-primary" />
                      <p className="text-xs text-base-content/60 mt-2">Loading all infusion logs...</p>
                    </div>
                  )
                }

                if (historyEntriesError) {
                  return (
                    <div className="text-center py-8 text-xs text-error m-4 border border-dashed border-error/30 rounded-xl">
                      Could not load infusion history. Close this panel and try again.
                    </div>
                  )
                }
                
                if (associatedLogs.length === 0) {
                  return (
                    <div className="text-center py-8 text-xs text-base-content/50 m-4 border border-dashed border-base-300 rounded-xl">
                      No infusion logs found for this fluid.
                    </div>
                  )
                }

                return (
                  <table className="table table-sm w-full text-xs">
                    <thead className="bg-base-200/60 uppercase tracking-wider text-base-content/70 sticky top-0 z-10">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Time</th>
                        <th className="py-3 px-4">Fluid Intake (Infusion)</th>
                        <th className="py-3 px-4 text-info">Input (ml)</th>
                        <th className="py-3 px-4">Output Classification</th>
                        <th className="py-3 px-4 text-warning">Output (ml)</th>
                        <th className="py-3 px-4">Logged By / Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-base-200">
                      {associatedLogs.map((log) => (
                        <tr key={log._id || log.id} className="hover:bg-base-200/40">
                          <td className="py-3 px-4 font-medium text-base-content whitespace-nowrap">
                            {log.date
                              ? (() => {
                                  const [year, month, day] = log.date.split('-')
                                  return `${day}/${month}/${year}`
                                })()
                              : log.createdAt
                                ? formatNigeriaDateTimeShort(log.createdAt)
                                : '—'}
                          </td>
                          <td className="py-3 px-4 font-bold text-base-content">{log.time}</td>
                          <td className="py-3 px-4 font-medium text-base-content">
                            {log.inputFluid || '—'}
                          </td>
                          <td className="py-3 px-4 font-bold text-info">
                            {log.inputAmountMl ? `${log.inputAmountMl} ml` : '—'}
                          </td>
                          <td className="py-3 px-4 font-medium text-base-content">
                            {log.outputType || '—'}
                          </td>
                          <td className="py-3 px-4 font-bold text-warning">
                            {log.outputAmountMl ? `${log.outputAmountMl} ml` : '—'}
                          </td>
                          <td className="py-3 px-4 text-base-content/70">
                            <div className="flex items-center gap-1 font-medium text-base-content">
                              <FaUserNurse className="text-success w-3 h-3" />
                              {log.recordedByName || 'Nurse'}
                            </div>
                            {log.notes && (
                              <div className="text-[11px] text-base-content/50 italic mt-0.5">{log.notes}</div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default IvFluidTab

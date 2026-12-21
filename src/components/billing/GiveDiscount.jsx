import React, { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { getPatients } from '@/services/api/patientsAPI'
import { getDependants } from '@/services/api/dependantAPI'
import {
  applyDiscount,
  cancelPendingDiscount,
  getBillingbypatientId,
  getDiscountAllowance,
  getPendingDiscount,
  savePendingDiscount,
} from '@/services/api/billingAPI'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import { FaSearch } from 'react-icons/fa'

const naira = (value) => `₦${(Number(value) || 0).toLocaleString()}`
const fullName = (person) => `${person?.firstName || ''} ${person?.lastName || ''}`.trim() || 'Patient'
const unwrapList = (value) => {
  const raw = value?.data?.data ?? value?.data ?? value ?? []
  if (Array.isArray(raw)) return raw
  if (Array.isArray(raw?.billings)) return raw.billings
  if (Array.isArray(raw?.data)) return raw.data
  return raw && typeof raw === 'object' && raw.id ? [raw] : []
}
const apiError = (error, fallback) => error?.response?.data?.error || error?.response?.data?.message || fallback

const giverText = (name, role) => [name, role && `(${role})`].filter(Boolean).join(' ')

// HR / Admin (up to ₦5,000 per patient) and the Medical Director / Super Admin (no limit).
const GiveDiscount = () => {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [patient, setPatient] = useState(null)
  const [dependants, setDependants] = useState([])
  const [dependantId, setDependantId] = useState('')
  const [allowance, setAllowance] = useState(null)
  const [bills, setBills] = useState([])
  const [pending, setPending] = useState(null)
  const [loading, setLoading] = useState(false)
  const [editingBill, setEditingBill] = useState(null)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [nextAmount, setNextAmount] = useState('')
  const [nextReason, setNextReason] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed || patient) {
      setResults([])
      return undefined
    }
    setSearching(true)
    const timer = setTimeout(async () => {
      try {
        const res = await getPatients({ search: trimmed, limit: 8 })
        setResults(Array.isArray(res?.data) ? res.data : [])
      } catch {
        setResults([])
      } finally {
        setSearching(false)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [query, patient])

  const loadSubject = useCallback(async () => {
    if (!patient?.id) return
    setLoading(true)
    const subjectDependant = dependantId || null
    try {
      const [allowanceRes, billsRes, pendingRes] = await Promise.allSettled([
        getDiscountAllowance(patient.id, subjectDependant),
        getBillingbypatientId(patient.id),
        getPendingDiscount(patient.id, subjectDependant),
      ])
      setAllowance(allowanceRes.status === 'fulfilled' ? allowanceRes.value : null)
      const list = billsRes.status === 'fulfilled' ? unwrapList(billsRes.value) : []
      setBills(
        list
          .filter((bill) => String(bill.dependantId || '') === String(subjectDependant || ''))
          .filter((bill) => !bill.isCleared)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      )
      const pendingValue = pendingRes.status === 'fulfilled' ? pendingRes.value?.data ?? pendingRes.value : null
      setPending(pendingValue && pendingValue.status === 'pending' ? pendingValue : null)
    } finally {
      setLoading(false)
    }
  }, [patient, dependantId])

  useEffect(() => {
    loadSubject()
  }, [loadSubject])

  const choosePatient = async (chosen) => {
    setPatient(chosen)
    setQuery(fullName(chosen))
    setDependantId('')
    setEditingBill(null)
    try {
      const res = await getDependants({ patientId: chosen.id, limit: 50 })
      const list = unwrapList(res).filter((d) => String(d.patientId || '') === String(chosen.id))
      setDependants(list)
    } catch {
      setDependants([])
    }
  }

  const clearPatient = () => {
    setPatient(null)
    setQuery('')
    setDependants([])
    setBills([])
    setPending(null)
    setAllowance(null)
  }

  const limitText = allowance?.limited
    ? `You can give up to ${naira(allowance.left)} more (${naira(allowance.cap)} per patient).`
    : allowance?.canGive
      ? 'No limit for your role.'
      : null

  // Changing a bill replaces its own HR/Admin discount, so that amount is available again.
  const overLimit = (value, bill = null) => {
    if (!allowance?.limited) return false
    const reusable = bill && ['HR', 'Admin'].includes(bill.discountApprovedRole) ? Number(bill.discountAmount) || 0 : 0
    return Number(value) > Number(allowance.left || 0) + reusable
  }

  const submitBillDiscount = async (bill) => {
    const value = Number(amount)
    if (!Number.isFinite(value) || value < 0) {
      toast.error('Enter an amount')
      return
    }
    setSaving(true)
    try {
      await applyDiscount(bill.id, { discountAmount: value, discountReason: reason.trim() })
      toast.success(value > 0 ? `${naira(value)} discount added` : 'Discount removed')
      setEditingBill(null)
      loadSubject()
    } catch (error) {
      toast.error(apiError(error, 'Could not save the discount'))
    } finally {
      setSaving(false)
    }
  }

  const submitNextBillDiscount = async () => {
    const value = Number(nextAmount)
    if (!Number.isFinite(value) || value <= 0) {
      toast.error('Enter an amount')
      return
    }
    setSaving(true)
    try {
      await savePendingDiscount(patient.id, {
        dependantId: dependantId || undefined,
        discountType: 'fixed',
        discountValue: value,
        discountReason: nextReason.trim(),
      })
      toast.success('The cashier will take it off the next bill')
      setNextAmount('')
      setNextReason('')
      loadSubject()
    } catch (error) {
      toast.error(apiError(error, 'Could not save the discount'))
    } finally {
      setSaving(false)
    }
  }

  const removePending = async () => {
    setSaving(true)
    try {
      await cancelPendingDiscount(pending._id || pending.id)
      toast.success('Discount removed')
      loadSubject()
    } catch (error) {
      toast.error(apiError(error, 'Could not remove the discount'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-base-content">Discounts</h1>
        <p className="text-sm text-base-content/60">The cashier sees who gave every discount.</p>
      </div>

      <div className="rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-5">
        <label className="input input-bordered flex w-full items-center gap-2">
          <FaSearch className="text-base-content/40" />
          <input
            type="text"
            className="grow"
            placeholder="Search patient by name, hospital ID or phone"
            value={query}
            onChange={(event) => {
              if (patient) clearPatient()
              setQuery(event.target.value)
            }}
          />
          {patient && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={clearPatient}>
              Change
            </button>
          )}
        </label>

        {!patient && query.trim() && (
          <ul className="mt-2 divide-y divide-base-200 rounded-xl border border-base-200">
            {searching ? (
              <li className="px-4 py-3 text-sm text-base-content/60">Searching…</li>
            ) : results.length === 0 ? (
              <li className="px-4 py-3 text-sm text-base-content/60">No patient found</li>
            ) : (
              results.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-base-200/60"
                    onClick={() => choosePatient(item)}
                  >
                    <span className="font-medium">{fullName(item)}</span>
                    <span className="text-xs text-base-content/60">{item.hospitalId || item.phone || ''}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}

        {patient && dependants.length > 0 && (
          <div className="mt-3">
            <label className="text-xs text-base-content/60" htmlFor="discount-subject">For</label>
            <select
              id="discount-subject"
              className="select select-bordered select-sm mt-1 w-full sm:w-80"
              value={dependantId}
              onChange={(event) => setDependantId(event.target.value)}
            >
              <option value="">{fullName(patient)} (patient)</option>
              {dependants.map((dep) => (
                <option key={dep.id} value={dep.id}>{fullName(dep)} (dependant)</option>
              ))}
            </select>
          </div>
        )}
        {patient && limitText && <p className="mt-3 text-sm text-base-content/70">{limitText}</p>}
      </div>

      {patient && (
        loading ? (
          <div className="flex justify-center py-10">
            <span className="loading loading-spinner loading-md" />
          </div>
        ) : (
          <>
            <section className="rounded-2xl border border-base-200 bg-base-100 shadow-sm">
              <h2 className="border-b border-base-200 px-4 py-3 text-sm font-semibold sm:px-5">Unpaid bills</h2>
              {bills.length === 0 ? (
                <p className="px-4 py-6 text-sm text-base-content/60 sm:px-5">No unpaid bills.</p>
              ) : (
                <ul className="divide-y divide-base-200">
                  {bills.map((bill) => {
                    const discount = Number(bill.discountAmount) || 0
                    const editing = editingBill === bill.id
                    return (
                      <li key={bill.id} className="px-4 py-3 sm:px-5">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="text-sm">
                            <p className="font-medium">
                              {naira(bill.outstandingBill ?? bill.totalAmount)} to pay
                              <span className="font-normal text-base-content/60"> · bill {naira(bill.subtotalAmount || bill.totalAmount)}</span>
                            </p>
                            <p className="text-xs text-base-content/60">
                              {bill.createdAt ? formatNigeriaDateTimeShort(bill.createdAt) : ''}
                              {discount > 0 && ` · ${naira(discount)} off, given by ${giverText(bill.discountApprovedBy, bill.discountApprovedRole) || 'an approver'}`}
                            </p>
                          </div>
                          {!editing && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => {
                                setEditingBill(bill.id)
                                setAmount(discount > 0 ? String(discount) : '')
                                setReason(bill.discountReason || '')
                              }}
                            >
                              {discount > 0 ? 'Change discount' : 'Give discount'}
                            </button>
                          )}
                        </div>
                        {editing && (
                          <div className="mt-3 grid gap-2 sm:grid-cols-[10rem_1fr_auto]">
                            <input
                              type="number"
                              min="0"
                              className={`input input-bordered input-sm ${overLimit(amount, bill) ? 'input-error' : ''}`}
                              placeholder="Amount (₦)"
                              value={amount}
                              onChange={(event) => setAmount(event.target.value)}
                            />
                            <input
                              type="text"
                              className="input input-bordered input-sm"
                              placeholder="Reason"
                              value={reason}
                              maxLength={200}
                              onChange={(event) => setReason(event.target.value)}
                            />
                            <div className="flex gap-2">
                              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditingBill(null)}>
                                Back
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                disabled={saving || amount === '' || overLimit(amount, bill)}
                                onClick={() => submitBillDiscount(bill)}
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-5">
              <h2 className="text-sm font-semibold">Discount on the next bill</h2>
              {pending ? (
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-base-content/70">
                    {pending.discountType === 'percentage' ? `${pending.discountValue}% off` : `${naira(pending.discountValue)} off`}
                    {' · given by '}
                    {giverText(pending.approvedByName, pending.approvedRole)}
                    {pending.discountReason ? ` · ${pending.discountReason}` : ''}
                  </p>
                  <button type="button" className="btn btn-sm btn-ghost text-error" onClick={removePending} disabled={saving}>
                    Remove
                  </button>
                </div>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-[10rem_1fr_auto]">
                  <input
                    type="number"
                    min="1"
                    className={`input input-bordered input-sm ${overLimit(nextAmount) ? 'input-error' : ''}`}
                    placeholder="Amount (₦)"
                    value={nextAmount}
                    onChange={(event) => setNextAmount(event.target.value)}
                  />
                  <input
                    type="text"
                    className="input input-bordered input-sm"
                    placeholder="Reason"
                    value={nextReason}
                    maxLength={200}
                    onChange={(event) => setNextReason(event.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={saving || !nextAmount || overLimit(nextAmount)}
                    onClick={submitNextBillDiscount}
                  >
                    Save
                  </button>
                </div>
              )}
            </section>
          </>
        )
      )}
    </div>
  )
}

export default GiveDiscount

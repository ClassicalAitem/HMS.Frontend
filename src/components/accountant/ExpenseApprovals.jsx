import React, { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import accountantAPI from '@/services/api/accountantAPI'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import { FaSearch } from 'react-icons/fa'

const CATEGORY_LABELS = {
  drugs_consumables: 'Drugs & Consumables',
  laboratory: 'Laboratory Supplies',
  salaries_wages: 'Salaries & Wages',
  utilities: 'Utilities & Power',
  equipment_maintenance: 'Equipment Maintenance',
  ambulance_fuel: 'Ambulance & Fuel',
  administrative: 'Administrative',
  patient_refunds: 'Patient Refunds',
  other: 'Other Expenses',
}

const formatNaira = (value) =>
  `₦${Number(value || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const roleLabel = (role) => String(role || '').replace(/-/g, ' ')

// MD / Super Admin review expenses an accountant has submitted, and approve or
// reject each one. Only approved expenses count toward the hospital's books.
const ExpenseApprovals = () => {
  const [view, setView] = useState('pending') // 'pending' | 'history'
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [history, setHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState(null)
  const [mode, setMode] = useState(null) // 'approve' | 'reject'
  const [note, setNote] = useState('')
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await accountantAPI.getPendingExpenses()
      setItems(Array.isArray(res?.data) ? res.data : [])
    } catch {
      toast.error('Could not load expense requests')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true)
    try {
      const res = await accountantAPI.getExpenses({ period: 'all' })
      const all = Array.isArray(res?.data) ? res.data : []
      // Only expenses that actually went through a review decision.
      const decided = all
        .filter((e) => e.reviewedAt && (e.status === 'approved' || e.status === 'rejected'))
        .sort((a, b) => new Date(b.reviewedAt) - new Date(a.reviewedAt))
      setHistory(decided)
      setHistoryLoaded(true)
    } catch {
      toast.error('Could not load decision history')
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (view === 'history' && !historyLoaded) loadHistory()
  }, [view, historyLoaded, loadHistory])

  const matchesSearch = useCallback(
    (e) => {
      const q = search.trim().toLowerCase()
      if (!q) return true
      return `${e.title || ''} ${e.reference || ''} ${e.recordedByName || ''} ${e.reviewedByName || ''}`
        .toLowerCase()
        .includes(q)
    },
    [search]
  )

  const visible = useMemo(() => items.filter(matchesSearch), [items, matchesSearch])
  const visibleHistory = useMemo(() => history.filter(matchesSearch), [history, matchesSearch])

  const closePanel = () => {
    setOpenId(null)
    setMode(null)
    setNote('')
  }

  const decide = async (expense, decision) => {
    if (decision === 'reject' && !note.trim()) {
      toast.error('Please add a reason for rejecting')
      return
    }
    const id = expense.id || expense._id
    setBusyId(id)
    try {
      await accountantAPI.decideExpense(id, decision, note.trim())
      toast.success(decision === 'approve' ? 'Expense approved' : 'Expense rejected')
      closePanel()
      setHistoryLoaded(false)
      load()
    } catch (error) {
      toast.error(error?.response?.data?.error || 'Could not save your decision')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-base-content">Expense approvals</h1>
          <p className="text-sm text-base-content/60">
            {view === 'pending'
              ? 'Expenses accountants have submitted. Approve to record it in the books, or reject with a reason.'
              : 'Past decisions — expenses you approved or rejected, with who decided and when.'}
          </p>
        </div>
        <div role="tablist" className="tabs tabs-boxed h-fit shrink-0">
          <button
            type="button"
            role="tab"
            className={`tab ${view === 'pending' ? 'tab-active' : ''}`}
            onClick={() => setView('pending')}
          >
            Pending
          </button>
          <button
            type="button"
            role="tab"
            className={`tab ${view === 'history' ? 'tab-active' : ''}`}
            onClick={() => setView('history')}
          >
            History
          </button>
        </div>
      </div>

      <label className="input input-bordered flex w-full items-center gap-2 sm:w-96">
        <FaSearch className="text-base-content/40" />
        <input
          type="text"
          className="grow"
          placeholder="Search title, reference or accountant"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>

      {view === 'history' ? (
        historyLoading ? (
          <div className="flex justify-center py-16">
            <span className="loading loading-spinner loading-md" />
          </div>
        ) : visibleHistory.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 px-6 py-14 text-center">
            <p className="font-semibold text-base-content">
              {history.length === 0 ? 'No decisions yet' : 'No request matches your search'}
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {visibleHistory.map((expense) => {
              const id = expense.id || expense._id
              const approved = expense.status === 'approved'
              return (
                <li key={id} className="rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-5">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-base-content">{expense.title}</p>
                      <span className={`badge badge-sm ${approved ? 'badge-success' : 'badge-error'}`}>
                        {approved ? 'Approved' : 'Rejected'}
                      </span>
                    </div>
                    <p className="text-lg font-bold text-base-content">{formatNaira(expense.amount)}</p>
                    <p className="text-xs text-base-content/60">
                      {[
                        CATEGORY_LABELS[expense.category] || expense.category,
                        expense.paymentMethod ? String(expense.paymentMethod).toUpperCase() : null,
                        expense.reference,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="text-xs text-base-content/60">{`Submitted by ${expense.recordedByName || 'Accountant'}`}</p>
                    <p className="text-xs text-base-content/60">
                      {`${approved ? 'Approved' : 'Rejected'} by ${expense.reviewedByName || 'approver'}${expense.reviewedByRole ? ` (${roleLabel(expense.reviewedByRole)})` : ''}`}
                      {expense.reviewedAt ? ` · ${formatNigeriaDateTimeShort(expense.reviewedAt)}` : ''}
                    </p>
                    {expense.description && (
                      <p className="text-sm text-base-content/80 whitespace-pre-wrap">{expense.description}</p>
                    )}
                    {expense.reviewNote && (
                      <p className="text-xs text-base-content/60 whitespace-pre-wrap">{`“${expense.reviewNote}”`}</p>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )
      ) : loading ? (
        <div className="flex justify-center py-16">
          <span className="loading loading-spinner loading-md" />
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 px-6 py-14 text-center">
          <p className="font-semibold text-base-content">
            {items.length === 0 ? 'No expenses are waiting for approval' : 'No request matches your search'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((expense) => {
            const id = expense.id || expense._id
            const isOpen = openId === id
            return (
              <li key={id} className="rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-base-content">{expense.title}</p>
                      <span className="badge badge-warning badge-sm">Pending</span>
                    </div>
                    <p className="text-lg font-bold text-error">{formatNaira(expense.amount)}</p>
                    <p className="text-xs text-base-content/60">
                      {[
                        CATEGORY_LABELS[expense.category] || expense.category,
                        expense.paymentMethod ? String(expense.paymentMethod).toUpperCase() : null,
                        expense.reference,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="text-xs text-base-content/60">
                      {`By ${expense.recordedByName || 'Accountant'}`}
                      {expense.expenseDate || expense.createdAt
                        ? ` · ${formatNigeriaDateTimeShort(expense.expenseDate || expense.createdAt)}`
                        : ''}
                    </p>
                    {expense.description && (
                      <p className="text-sm text-base-content/80 whitespace-pre-wrap">{expense.description}</p>
                    )}
                  </div>

                  {!isOpen && (
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost border-base-300"
                        onClick={() => {
                          setOpenId(id)
                          setMode('reject')
                          setNote('')
                        }}
                        disabled={busyId === id}
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          setOpenId(id)
                          setMode('approve')
                          setNote('')
                        }}
                        disabled={busyId === id}
                      >
                        Approve
                      </button>
                    </div>
                  )}
                </div>

                {isOpen && (
                  <div className="mt-3 space-y-2 border-t border-base-200 pt-3">
                    <textarea
                      aria-label={mode === 'reject' ? 'Reason for rejecting' : 'Note (optional)'}
                      className="textarea textarea-bordered w-full"
                      rows={2}
                      maxLength={1000}
                      placeholder={
                        mode === 'reject'
                          ? 'Why is this expense being rejected?'
                          : 'Add a note for this approval (optional)'
                      }
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" className="btn btn-sm btn-ghost" onClick={closePanel}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${mode === 'reject' ? 'btn-error' : 'btn-primary'}`}
                        disabled={busyId === id || (mode === 'reject' && !note.trim())}
                        onClick={() => decide(expense, mode)}
                      >
                        {busyId === id && <span className="loading loading-spinner loading-xs" />}
                        {mode === 'reject' ? 'Reject expense' : 'Approve expense'}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default ExpenseApprovals

import React, { useEffect, useMemo, useState } from 'react'
import { getNurseReports } from '@/services/api/admissionApi'

const TZ = 'Africa/Lagos'

const dayOf = (value) =>
  new Date(value).toLocaleDateString('en-NG', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

const timeOf = (value) =>
  new Date(value).toLocaleTimeString('en-NG', {
    timeZone: TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })

const isValidDate = (value) => value && !Number.isNaN(new Date(value).getTime())

// Read-only view of every nurse report for one admission, newest first,
// grouped by day. Nothing here can be edited.
const NurseReportsModal = ({ isOpen, onClose, admissionId, patientName }) => {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!isOpen || !admissionId) return undefined
    let active = true
    setLoading(true)
    setFailed(false)
    getNurseReports(admissionId)
      .then((res) => {
        const list = res?.data ?? res ?? []
        if (active) setReports(Array.isArray(list) ? list : [])
      })
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [isOpen, admissionId, reloadKey])

  useEffect(() => {
    if (!isOpen) return undefined
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  const groups = useMemo(() => {
    const sorted = reports
      .slice()
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    const byDay = []
    sorted.forEach((report) => {
      const day = isValidDate(report.createdAt) ? dayOf(report.createdAt) : 'Date not recorded'
      const last = byDay[byDay.length - 1]
      if (last && last.day === day) last.items.push(report)
      else byDay.push({ day, items: [report] })
    })
    return byDay
  }, [reports])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="nurse-reports-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-base-100 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-base-200 px-5 py-4">
          <div className="min-w-0">
            <h2 id="nurse-reports-title" className="text-lg font-semibold text-base-content">
              Nurse reports{reports.length > 0 ? ` (${reports.length})` : ''}
            </h2>
            {patientName && <p className="truncate text-sm text-base-content/60">{patientName}</p>}
          </div>
          <button type="button" className="btn btn-sm btn-ghost btn-circle" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <p className="py-10 text-center text-sm text-base-content/50">Loading…</p>
          ) : failed ? (
            <div className="py-10 text-center text-sm">
              <p className="text-error">Could not load the nurse reports.</p>
              <button type="button" className="btn btn-sm btn-ghost mt-2" onClick={() => setReloadKey((k) => k + 1)}>
                Try again
              </button>
            </div>
          ) : groups.length === 0 ? (
            <p className="py-10 text-center text-sm text-base-content/50">No nurse report yet.</p>
          ) : (
            <div className="space-y-6">
              {groups.map((group) => (
                <section key={group.day}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-base-content/50">
                    {group.day}
                  </h3>
                  <div className="space-y-3">
                    {group.items.map((report, index) => {
                      const edited =
                        isValidDate(report.updatedAt) &&
                        isValidDate(report.createdAt) &&
                        new Date(report.updatedAt) - new Date(report.createdAt) > 60 * 1000
                      return (
                        <article key={report._id || report.id || index} className="rounded-xl border border-base-200 p-4">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                            <p className="font-semibold text-base-content">{report.nurseName || 'Nurse'}</p>
                            <p className="text-sm text-base-content/60">
                              {isValidDate(report.createdAt) ? timeOf(report.createdAt) : ''}
                            </p>
                          </div>
                          <p className="text-sm text-base-content/60">
                            {report.shift ? `${report.shift} shift` : 'Shift not set'}
                            {report.title ? ` · ${report.title}` : ''}
                          </p>
                          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-base-content">
                            {report.report}
                          </p>
                          {edited && (
                            <p className="mt-2 text-xs text-base-content/50">
                              Edited {dayOf(report.updatedAt)}, {timeOf(report.updatedAt)}
                            </p>
                          )}
                        </article>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-base-200 px-5 py-3">
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default NurseReportsModal

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { SuperAdminLayout } from '@/layouts/superadmin'
import { getAdmissionById, getAdmissionByPatientId } from '@/services/api/admissionApi'
import { getVitalsByPatient, normalizeVitalsResponse } from '@/services/api/vitalsAPI'
import { getPatientById } from '@/services/api/patientsAPI'
import { getDependantById } from '@/services/api/dependantAPI'
import usersAPI from '@/services/api/usersAPI'
import PatientDetailsCard from '@/components/common/PatientDetailsCard'
import KolakLoader from '@/components/common/KolakLoader'
import VitalsTab from '@/components/admitted/VitalsTab'
import WardRoundTab from '@/components/admitted/WardRoundTab'
import TreatmentPlanTab from '@/components/admitted/TreatmentPlanTab'
import AdmissionClinicalSummaryTab from '@/components/admitted/AdmissionClinicalSummaryTab'
import BloodTransfusionTab from '@/components/admitted/BloodTransfusionTab'
import BloodAvailabilityTab from '@/components/admitted/BloodAvailabilityTab'
import IvFluidTab from '@/components/admitted/IvFluidTab'
import NeonatalCareTab from '@/components/admitted/NeonatalCareTab'
import TimedTherapyTab from '@/components/admitted/TimedTherapyTab'
import SurgeonSurgeryRecordsTab from '@/components/admitted/SurgeonSurgeryRecordsTab'
import useAdmissionWardName from '@/hooks/useAdmissionWardName'
import useDischargeLock from '@/hooks/useDischargeLock'
import DischargeLockNote from '@/components/admitted/DischargeLockNote'
import AdmissionBillManagerModal from '@/components/modals/AdmissionBillManagerModal'
import NurseReportModal from '@/components/modals/NurseReportModal'
import DischargePatientModal from '@/components/modals/DischargePatientModal'
import ManualBilling from '@/components/admitted/ManualBilling'
import TransferWardModal from '@/components/admitted/TransferWardModal'
import { formatNigeriaDateTimeShort, formatPatientAge } from '@/utils/formatDateTimeUtils'
import { FaArrowLeft, FaChevronDown } from 'react-icons/fa'

// Same layout as the nurse's page. Everything clinical is view-only here.
const MAIN_TABS = [
  { key: 'vitals', label: 'Vitals' },
  { key: 'treatment', label: 'Medications' },
  { key: 'ward', label: 'Ward rounds' },
]

const MORE_TABS = [
  { key: 'clinical', label: 'Clinical summary' },
  { key: 'blood', label: 'Blood transfusion' },
  { key: 'ivfluid', label: 'IV fluid' },
  { key: 'timedTherapies', label: 'Oxygen & therapies' },
  { key: 'neonatal', label: 'Newborn care (SCBU)', neonatalOnly: true },
  { key: 'surgeries', label: 'Surgery records' },
]

const idOf = (value) => (typeof value === 'object' ? value?.id || value?._id : value) || null

const nameOf = (person) =>
  person?.name || `${person?.firstName || ''} ${person?.lastName || ''}`.trim() || ''

const SuperAdminAdmittedPatient = () => {
  const { patientId, dependantId: routeDependantId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const dependantId =
    routeDependantId ||
    new URLSearchParams(location.search).get('dependantId') ||
    location?.state?.dependantId ||
    null
  const dependantSnapshot = location?.state?.dependantSnapshot || null
  const isViewingDependant = !!dependantId
  const admissionIdFromRoute = new URLSearchParams(location.search).get('admissionId')

  const [loading, setLoading] = useState(true)
  const [patient, setPatient] = useState(null)
  const [subject, setSubject] = useState(dependantSnapshot)
  const [admission, setAdmission] = useState(location?.state?.admission || null)
  const wardName = useAdmissionWardName(admission)
  const { isLocked, locksAt } = useDischargeLock(admission)
  const [vitals, setVitals] = useState([])
  const [vitalsLoading, setVitalsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState(location?.state?.activeTab || 'vitals')
  const [isBillingModalOpen, setIsBillingModalOpen] = useState(false)
  const [isReportModalOpen, setIsReportModalOpen] = useState(false)
  const [isDischargeModalOpen, setIsDischargeModalOpen] = useState(false)
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false)
  const [showPatientDetails, setShowPatientDetails] = useState(false)
  const [isMoreOpen, setIsMoreOpen] = useState(false)
  const moreMenuRef = useRef(null)

  const consultationId = idOf(admission?.consultationId || admission?.consultation)
  const doctorId = idOf(admission?.doctorId) || idOf(admission?.doctor)
  const knownDoctorName = admission?.doctorName || nameOf(admission?.doctor)
  const [fetchedDoctor, setFetchedDoctor] = useState({ id: null, name: '' })
  const doctorName = knownDoctorName || (fetchedDoctor.id === doctorId ? fetchedDoctor.name : '')

  useEffect(() => {
    if (knownDoctorName || !doctorId) return undefined
    let mounted = true
    usersAPI.getUserById(doctorId)
      .then((response) => {
        const user = response?.data?.data ?? response?.data ?? response
        if (mounted) setFetchedDoctor({ id: doctorId, name: nameOf(user) })
      })
      .catch((error) => console.warn('Failed to load admission doctor', error))
    return () => {
      mounted = false
    }
  }, [doctorId, knownDoctorName])

  // Load primary patient profile
  useEffect(() => {
    let mounted = true
    const fetchPatient = async () => {
      try {
        const res = await getPatientById(patientId)
        const pData = res?.data?.data ?? res?.data ?? res
        if (mounted) setPatient(pData)
      } catch (err) {
        console.warn('Failed to load patient profile', err)
      }
    }
    if (patientId) fetchPatient()
    return () => {
      mounted = false
    }
  }, [patientId])

  // Load dependant profile if applicable
  useEffect(() => {
    if (!isViewingDependant || !dependantId) {
      setSubject(null)
      return undefined
    }
    if (dependantSnapshot) {
      setSubject(dependantSnapshot)
      return undefined
    }
    setSubject(null)
    let mounted = true
    const loadDependant = async () => {
      try {
        const response = await getDependantById(dependantId)
        const dependant =
          response?.data?.data?.dependant ??
          response?.data?.dependant ??
          response?.data ??
          response
        if (mounted) setSubject(dependant)
      } catch (error) {
        console.warn('Failed to load dependant', error)
      }
    }
    loadDependant()
    return () => {
      mounted = false
    }
  }, [dependantId, dependantSnapshot, isViewingDependant])

  // Load admission record
  const loadAdmission = async () => {
    try {
      setLoading(true)
      if (admissionIdFromRoute) {
        const response = await getAdmissionById(admissionIdFromRoute)
        const exactAdmission = response?.data?.data ?? response?.data ?? response
        if (exactAdmission) setAdmission(exactAdmission)
        return
      }
      const res = await getAdmissionByPatientId(patientId, {
        ...(dependantId ? { dependantId } : {}),
        subjectOnly: true,
      })
      const adm = res?.data ?? res
      if (Array.isArray(adm)) {
        const subjectAdmissions = adm.filter((item) =>
          dependantId
            ? String(item?.dependantId || '') === String(dependantId)
            : !item?.dependantId
        )
        const active = subjectAdmissions.find(a => a.status === 'active') || subjectAdmissions[0];
        if (active) setAdmission(active);
      } else if (adm) {
        setAdmission(adm);
      }
    } catch (err) {
      console.warn('Failed to load admission record', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAdmission()
  }, [patientId, dependantId, admissionIdFromRoute])

  // Load vitals
  const loadVitals = async () => {
    try {
      setVitalsLoading(true)
      setVitals([])
      const res = await getVitalsByPatient(
        patientId,
        dependantId ? { dependantId } : {}
      )
      // The parent's list also holds dependants' vitals, so keep only this person's.
      const list = normalizeVitalsResponse(res).filter((vital) => {
        const dependant = vital?.dependantId || vital?.dependant
        const vitalDependantId =
          typeof dependant === 'object'
            ? dependant?.id || dependant?._id || ''
            : dependant || ''
        return dependantId
          ? String(vitalDependantId) === String(dependantId)
          : !vitalDependantId
      })
      setVitals(list)
    } catch (err) {
      console.warn('Failed to load vitals', err)
    } finally {
      setVitalsLoading(false)
    }
  }

  useEffect(() => {
    loadVitals()
  }, [patientId, dependantId])

  const summarySubject = useMemo(() => {
    if (!isViewingDependant) {
      return {
        ...(patient || {}),
        fullName:
          patient?.fullName ||
          `${patient?.firstName || ''} ${patient?.lastName || ''}`.trim() ||
          'Unknown Patient',
      }
    }
    const dep = subject || dependantSnapshot || {}
    return {
      ...dep,
      fullName:
        dep.fullName ||
        `${dep.firstName || ''} ${dep.lastName || ''}`.trim() ||
        'Dependant',
      hospitalId: dep.hospitalId || patient?.hospitalId,
    }
  }, [dependantSnapshot, isViewingDependant, patient, subject])

  // Newborn care applies to babies up to 28 days old
  const isNeonatal = useMemo(() => {
    const dob = summarySubject?.dateOfBirth || summarySubject?.dob
    if (!dob) return false
    const birthDate = new Date(dob)
    if (isNaN(birthDate.getTime())) return false
    const ageInDays = (Date.now() - birthDate.getTime()) / (1000 * 60 * 60 * 24)
    return ageInDays >= 0 && ageInDays <= 28
  }, [summarySubject])

  useEffect(() => {
    if (activeTab === 'babyDelivery') setActiveTab('surgeries')
  }, [activeTab])

  // Listen to keyboard shortcut to switch admission tabs (Alt+1 to Alt+8)
  useEffect(() => {
    const handleSwitchAdmissionTab = (e) => {
      const num = e?.detail?.tabNum
      const tabMap = {
        1: 'vitals',
        2: 'ward',
        3: 'treatment',
        4: 'blood',
        5: 'ivfluid',
        6: 'timedTherapies',
        7: 'neonatal',
        8: 'surgeries',
      }
      if (num && tabMap[num]) {
        if (tabMap[num] === 'neonatal' && !isNeonatal) return
        setActiveTab(tabMap[num])
      }
    }
    window.addEventListener('switch-admission-tab', handleSwitchAdmissionTab)
    return () => window.removeEventListener('switch-admission-tab', handleSwitchAdmissionTab)
  }, [isNeonatal])

  // Close the "More" menu when tapping anywhere else
  useEffect(() => {
    if (!isMoreOpen) return undefined
    const handleOutside = (event) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target)) setIsMoreOpen(false)
    }
    const handleEscape = (event) => {
      if (event.key === 'Escape') setIsMoreOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isMoreOpen])

  const isDischarged = admission?.status === 'discharged'
  const isCancelled = admission?.status === 'cancelled'
  const isActive = Boolean(admission) && !isDischarged && !isCancelled
  const isDischargeReady = isActive && Boolean(admission?.dischargeReady || admission?.dischargeOrderNote)
  const moreTabs = MORE_TABS.filter((tab) => !tab.neonatalOnly || isNeonatal)
  const activeMoreTab = moreTabs.find((tab) => tab.key === activeTab)

  const age = formatPatientAge(summarySubject?.dateOfBirth || summarySubject?.dob)
  const headerFacts = [
    wardName && wardName !== '—' ? wardName : null,
    admission?.bedNumber ? `Bed ${String(admission.bedNumber).replace(/^bed\s*/i, '')}` : null,
    age && age !== '—' ? age : null,
    summarySubject?.gender ? String(summarySubject.gender).replace(/^\w/, (c) => c.toUpperCase()) : null,
    summarySubject?.hospitalId ? `ID ${summarySubject.hospitalId}` : null,
    isViewingDependant && patient?.firstName
      ? `Dependant of ${patient.firstName} ${patient.lastName || ''}`.trim()
      : null,
  ].filter(Boolean)

  const statusPill = isDischarged
    ? { label: 'Discharged', className: 'bg-base-200 text-base-content/70' }
    : isCancelled
      ? { label: 'Cancelled', className: 'bg-error/10 text-error' }
      : isDischargeReady
        ? { label: 'Ready to go home', className: 'bg-warning/20 text-base-content' }
        : admission?.confirmedAt
          ? { label: 'On the ward', className: 'bg-primary/10 text-primary' }
          : { label: 'Waiting for a bed', className: 'bg-warning/20 text-base-content' }

  const tabButtonClass = (selected) =>
    `-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
      selected
        ? 'border-primary text-primary'
        : 'border-transparent text-base-content/60 hover:text-base-content'
    }`

  return (
    <SuperAdminLayout>
      {loading && <KolakLoader fullscreen />}

      <section className="min-w-0 space-y-4">
        {/* Header: who, where, and the three actions */}
        <div className="rounded-2xl border border-base-200 bg-base-100 p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <button
                onClick={() => navigate('/superadmin/admitted')}
                className="btn btn-sm btn-ghost btn-circle shrink-0"
                aria-label="Back to admitted patients"
              >
                <FaArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-semibold text-base-content sm:text-2xl">
                    {summarySubject.fullName}
                  </h1>
                  {admission && (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusPill.className}`}>
                      {statusPill.label}
                    </span>
                  )}
                </div>
                {headerFacts.length > 0 && (
                  <p className="text-sm text-base-content/60">{headerFacts.join(' · ')}</p>
                )}
                {admission && (
                  <p className="text-sm text-base-content/60">
                    Admitted {formatNigeriaDateTimeShort(admission.admittedAt || admission.createdAt)}
                    {doctorName ? ` by ${doctorName}` : ''}
                  </p>
                )}
                {admission?.reason && (
                  <p className="mt-1 text-sm text-base-content/70">Reason: {admission.reason}</p>
                )}
                {admission?.diagnosis && (
                  <p className="text-sm text-base-content/70">Diagnosis: {admission.diagnosis}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 lg:justify-end">
              <button className="btn btn-sm btn-outline" onClick={() => setIsReportModalOpen(true)}>
                Reports
              </button>
              <button className="btn btn-sm btn-outline" onClick={() => setIsBillingModalOpen(true)}>
                Bill
              </button>
              {isActive && admission.confirmedAt && (
                <button className="btn btn-sm btn-outline" onClick={() => setIsTransferModalOpen(true)}>
                  Transfer
                </button>
              )}
              {isActive && (
                <button
                  className={`btn btn-sm ${isDischargeReady ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setIsDischargeModalOpen(true)}
                >
                  Discharge
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowPatientDetails((open) => !open)}
            className="mt-3 flex items-center gap-1.5 text-sm text-base-content/60 hover:text-base-content"
            aria-expanded={showPatientDetails}
          >
            <FaChevronDown className={`h-3 w-3 transition-transform ${showPatientDetails ? 'rotate-180' : ''}`} />
            {showPatientDetails ? 'Hide patient details' : 'Show patient details'}
          </button>
        </div>

        {showPatientDetails && (
          <PatientDetailsCard
            patient={patient}
            summarySubject={summarySubject}
            isViewingDependant={isViewingDependant}
            guardian={isViewingDependant ? patient : null}
          />
        )}

        {/* Doctor has cleared the patient to go home */}
        {isDischargeReady && (
          <div className="flex flex-col gap-3 rounded-2xl border border-warning/40 bg-warning/5 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-base-content">Doctor cleared this patient to go home</p>
              <p className="text-base-content/70">
                {admission.dischargeOrderNote || 'Patient is medically fit for discharge.'}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button className="btn btn-sm btn-ghost" onClick={() => setIsReportModalOpen(true)}>
                View reports
              </button>
              <button className="btn btn-sm btn-primary" onClick={() => setIsDischargeModalOpen(true)}>
                Discharge
              </button>
            </div>
          </div>
        )}

        {isDischarged && (
          <div className="rounded-2xl border border-base-200 bg-base-100 p-4 text-sm">
            <p className="font-semibold text-base-content">
              Discharged
              {admission.dischargedAt ? ` on ${formatNigeriaDateTimeShort(admission.dischargedAt)}` : ''}
              {admission.dischargedByNurseName ? ` by ${admission.dischargedByNurseName}` : ''}
            </p>
            {admission.dischargeNotes && (
              <p className="mt-1 text-base-content/70">{admission.dischargeNotes}</p>
            )}
            <DischargeLockNote isLocked={isLocked} locksAt={locksAt} />
          </div>
        )}

        <ManualBilling admission={admission} patientName={summarySubject.fullName} onChanged={loadAdmission} canStop />

        {isCancelled && admission.cancellationReason && (
          <div className="rounded-2xl border border-base-200 bg-base-100 p-4 text-sm">
            <p className="font-semibold text-base-content">
              Cancelled{admission.cancelledAt ? ` on ${formatNigeriaDateTimeShort(admission.cancelledAt)}` : ''}
            </p>
            <p className="mt-1 text-base-content/70">{admission.cancellationReason}</p>
          </div>
        )}

        {/* Tabs: three main ones, the rest under "More" */}
        <div className="rounded-2xl border border-base-200 bg-base-100">
          <div className="flex items-end border-b border-base-200 px-2">
            <div className="flex min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
              {MAIN_TABS.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={tabButtonClass(activeTab === tab.key)}
                  aria-current={activeTab === tab.key ? 'page' : undefined}
                >
                  {tab.label}
                </button>
              ))}
              {activeMoreTab && (
                <button className={tabButtonClass(true)} aria-current="page">
                  {activeMoreTab.label}
                </button>
              )}
            </div>

            <div className="relative shrink-0" ref={moreMenuRef}>
              <button
                onClick={() => setIsMoreOpen((open) => !open)}
                className={`${tabButtonClass(false)} flex items-center gap-1.5`}
                aria-haspopup="menu"
                aria-expanded={isMoreOpen}
              >
                More
                <FaChevronDown className={`h-3 w-3 transition-transform ${isMoreOpen ? 'rotate-180' : ''}`} />
              </button>
              {isMoreOpen && (
                <ul
                  role="menu"
                  className="absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-base-200 bg-base-100 p-1 shadow-lg"
                >
                  {moreTabs.map((tab) => (
                    <li key={tab.key}>
                      <button
                        role="menuitem"
                        onClick={() => {
                          setActiveTab(tab.key)
                          setIsMoreOpen(false)
                        }}
                        className={`w-full rounded-lg px-3 py-2 text-left text-sm ${
                          activeTab === tab.key
                            ? 'bg-primary/10 font-medium text-primary'
                            : 'text-base-content hover:bg-base-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="p-3 sm:p-4">
            {activeTab === 'vitals' && (
              <VitalsTab
                patientId={patientId}
                dependantId={dependantId}
                consultationId={consultationId}
                patient={summarySubject}
                vitals={vitals}
                loading={vitalsLoading}
                onRefresh={loadVitals}
                isDoctor={false}
                isNurse={false}
              />
            )}

            {activeTab === 'ward' && (
              <WardRoundTab
                patientId={patientId}
                dependantId={dependantId}
                admission={admission}
                consultationId={consultationId}
                isDoctor={false}
                isNurse={false}
                onRoundSaved={loadAdmission}
              />
            )}

            {activeTab === 'treatment' && (
              <TreatmentPlanTab
                admissionId={admission?._id || admission?.id}
                isDoctor
                isNurse={false}
                readOnly
              />
            )}

            {activeTab === 'clinical' && <AdmissionClinicalSummaryTab admission={admission} />}

            {activeTab === 'blood' && (
              <div className="space-y-4">
                <BloodAvailabilityTab admissionId={admission?.id || admission?._id} />
                <BloodTransfusionTab
                  patientId={patientId}
                  dependantId={dependantId}
                  consultationId={consultationId}
                  admissionId={admission?.id || admission?._id}
                  isDoctor={false}
                  isNurse={false}
                />
              </div>
            )}

            {activeTab === 'ivfluid' && (
              <IvFluidTab
                patientId={patientId}
                dependantId={dependantId}
                consultationId={consultationId}
                isDoctor={false}
                isNurse={false}
              />
            )}

            {activeTab === 'timedTherapies' && (
              <TimedTherapyTab
                patientId={patientId}
                dependantId={dependantId}
                admissionId={admission?._id || admission?.id}
                isDoctor={false}
                isNurse={false}
                readOnly={isLocked}
              />
            )}

            {activeTab === 'neonatal' && isNeonatal && (
              <NeonatalCareTab
                patientId={patientId}
                dependantId={dependantId}
                consultationId={consultationId}
                admissionId={admission?._id || admission?.id}
                readOnly={isLocked}
              />
            )}

            {activeTab === 'surgeries' && (
              <SurgeonSurgeryRecordsTab
                admissionId={admission?._id || admission?.id}
                motherFirstName={summarySubject.firstName}
              />
            )}
          </div>
        </div>
      </section>

      <AdmissionBillManagerModal
        isOpen={isBillingModalOpen}
        onClose={() => setIsBillingModalOpen(false)}
        admissionId={admission?._id || admission?.id || null}
        patientId={patientId}
        dependantId={isViewingDependant ? dependantId : null}
        patientName={summarySubject.fullName}
      />

      <NurseReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        admissionId={admission?._id || admission?.id}
        patientId={patientId}
        dependantId={isViewingDependant ? dependantId : null}
        patientName={summarySubject.fullName}
        wardName={wardName}
        bedNumber={admission?.bedNumber}
        readOnly
        onReportSaved={loadAdmission}
      />

      <DischargePatientModal
        isOpen={isDischargeModalOpen}
        onClose={() => setIsDischargeModalOpen(false)}
        admission={admission}
        patientName={summarySubject.fullName}
        onDischarged={loadAdmission}
        onOpenBillingModal={() => setIsBillingModalOpen(true)}
      />

      <TransferWardModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        admission={admission}
        patientName={summarySubject.fullName}
        onTransferred={loadAdmission}
      />
    </SuperAdminLayout>
  )
}

export default SuperAdminAdmittedPatient

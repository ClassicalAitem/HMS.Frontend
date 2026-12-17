import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import {
  FaBaby,
  FaHeartbeat,
  FaPlus,
  FaPills,
  FaSave,
  FaTimes,
  FaTint,
  FaUserMd,
} from 'react-icons/fa'
import {
  createAdmissionSurgeryReport,
  getAdmissionSurgeryReports,
  updateAdmissionSurgeryReport,
} from '@/services/api/admissionApi'
import PostOperativeOrdersModal from '@/components/admitted/PostOperativeOrdersModal'

const todayDate = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const emptyBabyAssessment = () => ({
  babyId: '',
  sex: '',
  apgarScore: {
    appearance: '',
    pulse: '',
    grimace: '',
    activity: '',
    respiration: '',
  },
  weight: '',
  length: '',
  deliveryTime: '',
  headCircumference: '',
  abdominalCircumference: '',
  randomBloodSugar: '',
  vitalSign: '',
  deformity: '',
})

const emptyForm = () => ({
  operationDate: todayDate(),
  startTime: '',
  endTime: '',
  bloodPressure: '',
  pulse: '',
  respiration: '',
  temperature: '',
  anesthetist: '',
  anesthesiaType: '',
  anesthetistNotes: '',
  preOperativeIndication: '',
  procedureToBePerformed: '',
  findings: '',
  bleedingSeverity: '',
  specimenRemoved: false,
  specimenDetails: '',
  sentToPathology: false,
  surgeonName: '',
  assistantName: '',
  swabsUsed: '',
  sutureCount: '',
  sutureType: '',
  transfusionGiven: false,
  transfusionPints: '',
  recommendations: '',
  babyAssessment: [],
})

const reportToForm = (report) => {
  const form = emptyForm()
  Object.keys(form).forEach((key) => {
    if (report[key] !== undefined && report[key] !== null) {
      form[key] = report[key]
    }
  })
  form.babyAssessment = (report.babyAssessment || []).map((baby) => ({
    ...emptyBabyAssessment(),
    ...baby,
    babyId: String(baby._id || baby.babyId || ''),
    apgarScore: {
      ...emptyBabyAssessment().apgarScore,
      ...(baby.apgarScore || {}),
    },
  }))
  return form
}

const formatDuration = (minutes) => {
  if (minutes === undefined || minutes === null) return 'Not recorded'
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return [hours ? `${hours} hr${hours === 1 ? '' : 's'}` : '', remainingMinutes ? `${remainingMinutes} min` : '']
    .filter(Boolean)
    .join(' ') || '0 min'
}

const calculateDuration = (startTime, endTime) => {
  if (!startTime || !endTime) return null
  const [startHour, startMinute] = startTime.split(':').map(Number)
  const [endHour, endMinute] = endTime.split(':').map(Number)
  let duration = endHour * 60 + endMinute - (startHour * 60 + startMinute)
  if (duration < 0) duration += 24 * 60
  return duration
}

const displayValue = (value) => {
  if (value === undefined || value === null || value === '') return 'Not recorded'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}

const SurgicalReportDetails = ({ report }) => {
  const sections = [
    {
      title: 'Operation',
      fields: [
        ['Date', report.operationDate],
        ['Start time', report.startTime],
        ['End time', report.endTime],
        ['Duration', formatDuration(report.durationMinutes)],
        ['Pre-operative indication', report.preOperativeIndication],
        ['Procedure performed', report.procedureToBePerformed],
        ['Findings', report.findings],
        ['Bleeding', report.bleedingSeverity],
      ],
    },
    {
      title: 'Vitals & anesthesia',
      fields: [
        ['BP', report.bloodPressure],
        ['Pulse', report.pulse],
        ['Respiration', report.respiration],
        ['Temperature', report.temperature],
        ['Anesthetist', report.anesthetist],
        ['Type of anesthesia', report.anesthesiaType],
        ['Anesthetist notes', report.anesthetistNotes],
      ],
    },
    {
      title: 'Surgical details',
      fields: [
        ['Specimen removed', report.specimenRemoved],
        ['Specimen / pathology details', report.specimenDetails],
        ['Sent to pathology', report.sentToPathology],
        ['Surgeon', report.surgeonName],
        ['Assistant', report.assistantName],
        ['Swabs used', report.swabsUsed],
        ['Suture count', report.sutureCount],
        ['Suture type', report.sutureType],
        ['Transfusion', report.transfusionGiven],
        ['Pints transfused', report.transfusionPints],
        ['Recommendations / instructions', report.recommendations],
      ],
    },
    ...(!report.babyAssessment?.length && (report.deliveryTime || report.birthWeight || report.apgarScore || report.babySex)
      ? [{
          title: 'Delivery details',
          fields: [
            ['Time of delivery', report.deliveryTime],
            ['Birth weight', report.birthWeight],
            ['Apgar score', report.apgarScore],
            ['Sex', report.babySex],
          ],
        }]
      : []),
  ]

  return (
    <div className="space-y-5 pt-4">
      {sections.map((section) => (
        <section key={section.title}>
          <h4 className="mb-2 text-sm font-bold text-base-content">{section.title}</h4>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {section.fields.map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-lg bg-base-200/60 p-3">
                <dt className="text-xs text-base-content/60">{label}</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">
                  {displayValue(value)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}

const SurgeriesTab = ({ admissionId, patientId, dependantId, motherFirstName }) => {
  const [reports, setReports] = useState([])
  const [loadingReports, setLoadingReports] = useState(true)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editingReportId, setEditingReportId] = useState(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isPrescriptionOpen, setIsPrescriptionOpen] = useState(false)

  const loadReports = useCallback(async () => {
    if (!admissionId) {
      setReports([])
      setLoadingReports(false)
      return
    }
    setLoadingReports(true)
    try {
      const response = await getAdmissionSurgeryReports(admissionId)
      const records = response?.data?.data ?? response?.data ?? response
      setReports(Array.isArray(records) ? records : [])
    } catch (error) {
      console.error('SurgeriesTab: report load error', error)
      toast.error(error?.response?.data?.message || error?.message || 'Failed to load surgery records')
    } finally {
      setLoadingReports(false)
    }
  }, [admissionId])

  useEffect(() => {
    loadReports()
  }, [loadReports])

  const durationMinutes = useMemo(
    () => calculateDuration(form.startTime, form.endTime),
    [form.startTime, form.endTime]
  )

  const resetForm = () => {
    setForm(emptyForm())
    setEditingReportId(null)
    setIsFormOpen(false)
  }

  const startEditing = (report) => {
    setForm(reportToForm(report))
    setEditingReportId(report._id || report.id)
    setIsFormOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  const handleBabyChange = (index, field, value) => {
    setForm((current) => ({
      ...current,
      babyAssessment: current.babyAssessment.map((baby, babyIndex) =>
        babyIndex === index ? { ...baby, [field]: value } : baby
      ),
    }))
  }

  const handleApgarChange = (index, field, value) => {
    setForm((current) => ({
      ...current,
      babyAssessment: current.babyAssessment.map((baby, babyIndex) =>
        babyIndex === index
          ? { ...baby, apgarScore: { ...baby.apgarScore, [field]: value } }
          : baby
      ),
    }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!admissionId) return toast.error('Admission is required to save a surgery report')

    const payload = {
      ...form,
      babyAssessment: form.babyAssessment.map((baby) => ({
        ...(baby.babyId ? { babyId: baby.babyId } : {}),
        ...(baby.sex ? { sex: baby.sex } : {}),
        apgarScore: baby.apgarScore,
        weight: baby.weight,
        length: baby.length,
        deliveryTime: baby.deliveryTime,
        headCircumference: baby.headCircumference,
        abdominalCircumference: baby.abdominalCircumference,
        randomBloodSugar: baby.randomBloodSugar,
        vitalSign: baby.vitalSign,
        deformity: baby.deformity,
      })),
    }
    ;['pulse', 'respiration', 'temperature', 'swabsUsed', 'sutureCount', 'transfusionPints']
      .forEach((key) => {
        payload[key] = payload[key] === '' ? null : Number(payload[key])
      })

    setSaving(true)
    try {
      if (editingReportId) {
        await updateAdmissionSurgeryReport(admissionId, editingReportId, payload)
        toast.success('Surgery record updated')
      } else {
        await createAdmissionSurgeryReport(admissionId, payload)
        toast.success('Surgery record saved')
      }
      resetForm()
      await loadReports()
    } catch (error) {
      console.error('SurgeriesTab: save error', error)
      toast.error(error?.response?.data?.message || error?.message || 'Failed to save surgery record')
    } finally {
      setSaving(false)
    }
  }

  const inputClass = 'input input-bordered w-full bg-base-100 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20'
  const selectClass = 'select select-bordered w-full bg-base-100 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20'
  const textAreaClass = 'textarea textarea-bordered w-full resize-y bg-base-100 transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20'
  const renderTextField = (label, name, options = {}) => (
    <label key={name} className={options.full ? 'sm:col-span-2 lg:col-span-3' : ''}>
      <span className="mb-1.5 block text-sm font-medium text-base-content/80">{label}</span>
      {options.textarea ? (
        <textarea
          name={name}
          value={form[name]}
          onChange={handleChange}
          className={`${textAreaClass} min-h-24`}
          rows={3}
          required={options.required}
        />
      ) : (
        <input
          type={options.type || 'text'}
          name={name}
          value={form[name]}
          onChange={handleChange}
          className={inputClass}
          min={options.min}
          step={options.step}
          required={options.required}
        />
      )}
    </label>
  )

  const renderBooleanField = (label, name) => (
    <label key={name}>
      <span className="mb-1.5 block text-sm font-medium text-base-content/80">{label}</span>
      <select
        name={name}
        value={String(form[name])}
        onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value === 'true' }))}
        className={selectClass}
      >
        <option value="false">No</option>
        <option value="true">Yes</option>
      </select>
    </label>
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-base-100 to-base-100 p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-content shadow-sm">
            <FaHeartbeat className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold sm:text-xl">Surgical Records</h2>
            <p className="mt-1 max-w-2xl text-sm text-base-content/65">
              Document the operation and add post-operative medication or infusion orders.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className="btn btn-outline btn-primary gap-2"
            onClick={() => setIsPrescriptionOpen(true)}
            disabled={!admissionId}
          >
            <FaPills />
            Post-operative Orders
          </button>
          <button
            type="button"
            className="btn btn-primary gap-2"
            onClick={() => {
              setForm(emptyForm())
              setEditingReportId(null)
              setIsFormOpen(true)
            }}
          >
            <FaPlus />
            Add Surgery Record
          </button>
        </div>
      </div>

      {isFormOpen && (
        <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-base-200 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                {editingReportId ? 'Update clinical record' : 'Operation documentation'}
              </p>
              <h3 className="mt-1 text-lg font-bold">{editingReportId ? 'Edit Surgery Record' : 'New Surgery Record'}</h3>
            </div>
            <button type="button" className="btn btn-ghost btn-sm gap-1" onClick={resetForm}>
              <FaTimes /> Cancel
            </button>
          </div>

          <section className="space-y-4 rounded-xl border border-base-200 bg-base-200/20 p-4 sm:p-5">
            <h4 className="flex items-center gap-2 text-sm font-bold">
              <FaHeartbeat className="text-primary" /> Operation & anesthesia
            </h4>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {renderTextField('Date *', 'operationDate', { type: 'date', required: true })}
              {renderTextField('Start time', 'startTime', { type: 'time' })}
              {renderTextField('End time', 'endTime', { type: 'time' })}
              <div>
                <span className="mb-1.5 block text-sm font-medium text-base-content/80">Duration</span>
                <div className="flex min-h-12 w-full items-center rounded-lg border border-base-300 bg-base-200/60 px-3 text-sm text-base-content/70">
                  {durationMinutes === null ? 'Enter start and end times' : formatDuration(durationMinutes)}
                </div>
              </div>
              {renderTextField('BP', 'bloodPressure')}
              {renderTextField('Pulse', 'pulse', { type: 'number', min: 0, step: 'any' })}
              {renderTextField('Respiration', 'respiration', { type: 'number', min: 0, step: 'any' })}
              {renderTextField('Temperature', 'temperature', { type: 'number', min: 0, step: 'any' })}
              {renderTextField('Anesthetist', 'anesthetist')}
              {renderTextField('Type of anesthesia', 'anesthesiaType')}
              {renderTextField("Anesthetist's notes", 'anesthetistNotes', { textarea: true, full: true })}
              {renderTextField('Pre-operative diagnostic / indication', 'preOperativeIndication', { textarea: true, full: true })}
              {renderTextField('Procedure to be performed', 'procedureToBePerformed', { textarea: true, full: true, required: true })}
              {renderTextField('Findings during surgery', 'findings', { textarea: true, full: true })}
              <label>
                <span className="mb-1.5 block text-sm font-medium text-base-content/80">Bleeding</span>
                <select
                  name="bleedingSeverity"
                  value={form.bleedingSeverity}
                  onChange={handleChange}
                  className={selectClass}
                >
                  <option value="">Select severity</option>
                  <option value="normal">Normal</option>
                  <option value="moderate">Moderate</option>
                  <option value="severe">Severe</option>
                </select>
              </label>
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-base-200 bg-base-200/20 p-4 sm:p-5">
            <h4 className="flex items-center gap-2 text-sm font-bold">
              <FaUserMd className="text-primary" /> Specimen, surgical team & materials
            </h4>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {renderBooleanField('Surgical specimen removed', 'specimenRemoved')}
              {renderTextField('Specimen / pathology details', 'specimenDetails')}
              {renderBooleanField('Sent to pathology', 'sentToPathology')}
              {renderTextField('Surgeon name', 'surgeonName')}
              {renderTextField('Assistant name', 'assistantName')}
              {renderTextField('Exact swabs number used', 'swabsUsed', { type: 'number', min: 0, step: 1 })}
              {renderTextField('Number of sutures', 'sutureCount', { type: 'number', min: 0, step: 1 })}
              {renderTextField('Type of suture', 'sutureType')}
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-base-200 bg-base-200/20 p-4 sm:p-5">
            <h4 className="flex items-center gap-2 text-sm font-bold">
              <FaTint className="text-primary" /> Maternal transfusion
            </h4>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {renderBooleanField('Transfusion given', 'transfusionGiven')}
              {renderTextField('Number of pints', 'transfusionPints', { type: 'number', min: 0, step: 'any' })}
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-base-200 bg-base-200/20 p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h4 className="flex items-center gap-2 text-sm font-bold">
                  <FaBaby className="text-primary" /> Baby Assessment
                </h4>
                <p className="mt-1 text-xs text-base-content/60">
                  Add one assessment for each baby delivered. Each recorded baby becomes a pending Front Desk profile.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-primary btn-sm gap-2"
                onClick={() => setForm((current) => ({
                  ...current,
                  babyAssessment: [...current.babyAssessment, emptyBabyAssessment()],
                }))}
              >
                <FaPlus /> Add Baby
              </button>
            </div>

            {form.babyAssessment.length === 0 ? (
              <div className="rounded-xl border border-dashed border-base-300 bg-base-100 p-6 text-center text-sm text-base-content/60">
                No baby assessments added. Use “Add Baby” for delivery-related procedures.
              </div>
            ) : (
              <div className="space-y-4">
                {form.babyAssessment.map((baby, index) => {
                  const babyName = `Baby ${motherFirstName || 'Mother'} ${baby.birthNumber || index + 1}`
                  return (
                    <div
                      key={baby.babyId || index}
                      className="rounded-xl border border-base-300 bg-base-100 p-4 shadow-xs sm:p-5"
                    >
                      <div className="mb-4 flex items-center justify-between gap-3 border-b border-base-200 pb-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-warning/15 text-warning">
                            <FaBaby />
                          </span>
                          <div>
                            <h5 className="font-bold">{babyName}</h5>
                            <p className="text-xs text-base-content/55">Newborn assessment #{baby.birthNumber || index + 1}</p>
                          </div>
                        </div>
                        {!baby.dependantId && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs gap-1 text-error"
                            onClick={() => setForm((current) => ({
                              ...current,
                              babyAssessment: current.babyAssessment.filter((_, babyIndex) => babyIndex !== index),
                            }))}
                          >
                            <FaTimes /> Remove
                          </button>
                        )}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <label className="sm:col-span-2 lg:col-span-3">
                          <span className="mb-1.5 block text-sm font-medium text-base-content/80">Apgar Score (0–2 each)</span>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                            {[
                              ['appearance', 'Appearance'],
                              ['pulse', 'Pulse'],
                              ['grimace', 'Grimace'],
                              ['activity', 'Activity'],
                              ['respiration', 'Respiration'],
                            ].map(([field, label]) => (
                              <label key={field}>
                                <span className="mb-1 block text-xs text-base-content/60">{label}</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="2"
                                  step="1"
                                  value={baby.apgarScore[field]}
                                  onChange={(event) => handleApgarChange(index, field, event.target.value)}
                                  className={inputClass}
                                  placeholder="0–2"
                                />
                              </label>
                            ))}
                          </div>
                        </label>

                        <label>
                          <span className="mb-1.5 block text-sm font-medium text-base-content/80">Sex</span>
                          <select
                            value={baby.sex}
                            onChange={(event) => handleBabyChange(index, 'sex', event.target.value)}
                            className={selectClass}
                          >
                            <option value="">Select sex</option>
                            <option value="female">Female</option>
                            <option value="male">Male</option>
                            <option value="other">Other</option>
                          </select>
                        </label>
                        {[
                          ['weight', 'Weight'],
                          ['length', 'Length'],
                          ['deliveryTime', 'Time of Delivery'],
                          ['headCircumference', 'Head Circumference'],
                          ['abdominalCircumference', 'Abdominal Circumference'],
                          ['randomBloodSugar', 'Random Blood Sugar'],
                          ['vitalSign', 'Vital Signs'],
                          ['deformity', 'Deformity'],
                        ].map(([field, label]) => (
                          <label key={field}>
                            <span className="mb-1.5 block text-sm font-medium text-base-content/80">{label}</span>
                            <input
                              type={field === 'deliveryTime' ? 'datetime-local' : 'text'}
                              value={baby[field]}
                              onChange={(event) => handleBabyChange(index, field, event.target.value)}
                              className={inputClass}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-xl border border-base-200 bg-base-200/20 p-4 sm:p-5">
            <h4 className="flex items-center gap-2 text-sm font-bold">
              <FaTint className="text-primary" /> Post-operative care
            </h4>
            <p className="text-sm text-base-content/60">
              Add post-operative medications and infusions using the Post-operative Orders button above.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {renderTextField('Recommendation / instruction', 'recommendations', { textarea: true, full: true })}
            </div>
          </section>

          <div className="flex flex-col-reverse gap-2 border-t border-base-200 pt-4 sm:flex-row sm:justify-end">
            <button type="button" className="btn btn-ghost" onClick={resetForm}>Cancel</button>
            <button type="submit" className="btn btn-primary gap-2" disabled={saving}>
              <FaSave />
              {saving ? 'Saving...' : editingReportId ? 'Save Changes' : 'Save Surgery Record'}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        <h3 className="text-base font-bold">Previous surgery records</h3>
        {loadingReports ? (
          <div className="rounded-2xl border border-base-200 bg-base-100 p-8 text-center text-sm text-base-content/60 shadow-sm">
            Loading surgery records...
          </div>
        ) : reports.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 p-10 text-center shadow-sm">
            <p className="font-semibold">No surgery records yet</p>
            <p className="mt-1 text-sm text-base-content/60">Create a record after documenting the operation.</p>
          </div>
        ) : (
          reports.map((report) => {
            const reportId = report._id || report.id
            return (
              <details key={reportId} className="group rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm transition hover:border-primary/30 sm:p-5">
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold">{report.procedureToBePerformed || 'Surgery record'}</p>
                    <p className="mt-1 text-xs text-base-content/60">
                      {report.operationDate || 'Date not recorded'}
                      {report.startTime ? ` · ${report.startTime}` : ''}
                      {report.durationMinutes !== undefined ? ` · ${formatDuration(report.durationMinutes)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-primary btn-xs"
                    onClick={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      startEditing(report)
                    }}
                  >
                    Edit
                  </button>
                </summary>
                <SurgicalReportDetails report={report} />
                <p className="mt-4 text-xs text-base-content/50">
                  Recorded by {report.recordedByNurseName || 'Nurse'}
                </p>
              </details>
            )
          })
        )}
      </div>

      <PostOperativeOrdersModal
        isOpen={isPrescriptionOpen}
        onClose={() => setIsPrescriptionOpen(false)}
        admissionId={admissionId}
        patientId={patientId}
        dependantId={dependantId}
      />
    </div>
  )
}

export default SurgeriesTab

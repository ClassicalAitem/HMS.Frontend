import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { FaBaby, FaFileMedical } from 'react-icons/fa'
import { getAllSurgeries } from '@/services/api/surgeryAPI'
import TheatreLog from '@/components/surgeon/theatre/TheatreLog'

const getRecords = (response) => {
  const records = response?.data?.data ?? response?.data ?? response
  return Array.isArray(records) ? records : []
}

const displayValue = (value) => {
  if (value === undefined || value === null || value === '') return 'Not recorded'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}

const DetailGrid = ({ title, fields }) => (
  <section>
    <h4 className="mb-2 text-sm font-bold">{title}</h4>
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-lg bg-base-200/60 p-3">
          <dt className="text-xs text-base-content/60">{label}</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">
            {displayValue(value)}
          </dd>
        </div>
      ))}
    </dl>
  </section>
)

const BabyAssessment = ({ babies, motherFirstName }) => {
  if (!babies?.length) return null

  return (
    <section className="space-y-3">
      <h4 className="flex items-center gap-2 text-sm font-bold">
        <FaBaby className="text-warning" />
        Baby assessments
      </h4>
      <div className="grid gap-3 xl:grid-cols-2">
        {babies.map((baby, index) => {
          const apgarScore = baby.apgarScore || {}
          const apgarFields = [
            ['Appearance', apgarScore.appearance],
            ['Pulse', apgarScore.pulse],
            ['Grimace', apgarScore.grimace],
            ['Activity', apgarScore.activity],
            ['Respiration', apgarScore.respiration],
          ]
          const apgarValues = apgarFields
            .map(([, score]) => score)
            .filter((score) => score !== '' && score !== null && score !== undefined)
            .map(Number)
          const apgarTotal = apgarValues.length === apgarFields.length
            ? `${apgarValues.reduce((sum, score) => sum + score, 0)} / 10`
            : apgarValues.length
              ? `${apgarValues.reduce((sum, score) => sum + score, 0)} (${apgarValues.length}/5 recorded)`
              : 'Not recorded'

          return (
            <article
              key={baby._id || index}
              className="rounded-xl border border-warning/20 bg-warning/5 p-4"
            >
              <h5 className="font-semibold">Baby {index + 1}</h5>
              {motherFirstName && (
                <p className="mb-3 text-xs text-base-content/60">Mother: {motherFirstName}</p>
              )}
              <dl className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {apgarFields.map(([label, score]) => (
                  <div key={label} className="rounded-lg bg-base-100/80 p-2.5">
                    <dt className="text-xs text-base-content/60">Apgar · {label}</dt>
                    <dd className="mt-1 text-sm font-medium">{displayValue(score)}</dd>
                  </div>
                ))}
                <div className="rounded-lg bg-base-100/80 p-2.5">
                  <dt className="text-xs text-base-content/60">Apgar total</dt>
                  <dd className="mt-1 text-sm font-medium">{apgarTotal}</dd>
                </div>
              </dl>
              <dl className="grid gap-2 sm:grid-cols-2">
                {[
                  ['Sex', baby.sex],
                  ['Weight', baby.weight],
                  ['Length', baby.length],
                  ['Time of delivery', baby.deliveryTime],
                  ['Head circumference', baby.headCircumference],
                  ['Abdominal circumference', baby.abdominalCircumference],
                  ['Random blood sugar', baby.randomBloodSugar],
                  ['Vital signs', baby.vitalSign],
                  ['Deformity', baby.deformity],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-base-100/80 p-2.5">
                    <dt className="text-xs text-base-content/60">{label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">
                      {displayValue(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </article>
          )
        })}
      </div>
    </section>
  )
}

const SurgeonSurgeryRecordsTab = ({ admissionId, motherFirstName }) => {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const loadRecords = async () => {
      if (!admissionId) {
        setRecords([])
        setLoading(false)
        return
      }

      setLoading(true)
      try {
        const surgeries = getRecords(await getAllSurgeries({ admissionId, limit: 100 }))
        if (active) setRecords(surgeries)
      } catch (error) {
        console.error('SurgeonSurgeryRecordsTab: load error', error)
        toast.error(error?.response?.data?.message || error?.message || 'Failed to load surgeon records')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadRecords()
    return () => {
      active = false
    }
  }, [admissionId])

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <FaFileMedical className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-bold">Surgeon’s surgery and delivery records</h2>
          <p className="text-sm text-base-content/60">
            Read-only records from theatre, with who did and typed each entry. Medication orders are available in the Treatment Plan.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-base-200 bg-base-100 p-8 text-center text-sm text-base-content/60">
          Loading surgeon records...
        </div>
      ) : records.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 p-10 text-center">
          <p className="font-semibold">No surgeon records for this admission</p>
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((record) => {
            const recordId = record._id || record.id
            const anestheticNotes = (record.anesthesiaDosages || [])
              .map((item) => item.anestheticNote)
              .filter(Boolean)
              .join('\n')
            const surgeonNames = (record.surgeonTeam || [])
              .map((member) => member.surgeonName)
              .filter(Boolean)
              .join(', ')
            const assistantNames = (record.surgeonAssistants || [])
              .map((member) => member.assistantName)
              .filter(Boolean)
              .join(', ')
            const anesthetics = (record.anesthesiaDosages || [])
              .map((item) => [item.anesthesiaType, item.dosage].filter(Boolean).join(' — '))
              .filter(Boolean)
              .join('\n')
            const vitalSigns = (record.vitalSigns || [])
              .map((vital) => [
                vital.bloodPressure !== undefined && vital.bloodPressure !== '' && `BP ${vital.bloodPressure}`,
                vital.heartRate !== undefined && vital.heartRate !== '' && `Pulse ${vital.heartRate}`,
                vital.respiratoryRate !== undefined && vital.respiratoryRate !== '' && `Respiration ${vital.respiratoryRate}`,
                vital.temperature !== undefined && vital.temperature !== '' && `Temperature ${vital.temperature}`,
                vital.oxygenSaturation !== undefined && vital.oxygenSaturation !== '' && `O₂ ${vital.oxygenSaturation}%`,
              ].filter(Boolean).join(' · '))
              .filter(Boolean)
              .join('\n')
            const medicationOrders = (record.postOperativeAssessment || [])
              .map((item) => item.medication)
              .filter(Boolean)
              .join('\n')

            return (
              <details
                key={recordId}
                className="group rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:p-5"
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold">{record.procedureName || record.procedure || 'Surgery record'}</p>
                    <p className="mt-1 text-xs text-base-content/60">
                      {record.scheduledDate ? new Date(record.scheduledDate).toLocaleDateString() : 'Date not recorded'}
                      {record.startTime ? ` · ${record.startTime}` : ''}
                      {record.endTime ? `–${record.endTime}` : ''}
                    </p>
                  </div>
                  <span className="badge badge-outline capitalize">{record.status || 'recorded'}</span>
                </summary>
                <div className="space-y-5 pt-4">
                  <DetailGrid
                    title="Operation"
                    fields={[
                      ['Procedure', record.procedure],
                      ['Findings', record.surgicalFindings],
                      ['Outcome', record.outcomes],
                      ['Estimated blood loss', record.estimatedBloodLoss],
                      ['Complications', record.complications],
                      ['Swabs used', record.swabsUsed],
                      ['Specimens for histology', record.specimensForHistology],
                      ['Surgeon', surgeonNames],
                      ['Assistant', assistantNames],
                      ['Anesthesia', anesthetics],
                      ['Anesthetist notes', anestheticNotes],
                      ['Vitals', vitalSigns],
                      ['Notes / instructions', record.notes],
                      ['Post-operative medication orders', medicationOrders],
                    ]}
                  />
                  <BabyAssessment
                    babies={record.babyAssessment}
                    motherFirstName={motherFirstName}
                  />
                  <TheatreLog surgery={record} />
                </div>
              </details>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default SurgeonSurgeryRecordsTab

import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { FaBaby, FaCheckCircle, FaClock } from 'react-icons/fa'
import { getAdmissionSurgeryReports } from '@/services/api/admissionApi'

const getRecords = (response) => {
  const records = response?.data?.data ?? response?.data ?? response
  return Array.isArray(records) ? records : []
}

const valueOrFallback = (value, fallback = 'Not recorded') =>
  value === undefined || value === null || value === '' ? fallback : String(value)

const BabyProfileCard = ({ baby, number, motherFirstName }) => {
  const name = `Baby ${motherFirstName || 'Mother'} ${baby.birthNumber || number}`
  const apgarValues = Object.values(baby.apgarScore || {})
    .filter((score) => score !== '' && score !== null && score !== undefined)
    .map(Number)
  const apgarTotal = apgarValues.length
    ? `${apgarValues.reduce((sum, score) => sum + score, 0)} / 10`
    : 'Not recorded'

  const details = [
    ['Sex', baby.sex],
    ['Operation date', baby.operationDate],
    ['Delivery time', baby.deliveryTime],
    ['Apgar score', apgarTotal],
    ['Weight', baby.weight],
    ['Length', baby.length],
    ['Head circumference', baby.headCircumference],
    ['Abdominal circumference', baby.abdominalCircumference],
    ['Random blood sugar', baby.randomBloodSugar],
    ['Vital signs', baby.vitalSign],
    ['Deformity', baby.deformity],
  ]

  return (
    <article className="overflow-hidden rounded-2xl border border-base-200 bg-base-100 shadow-sm transition hover:border-primary/30">
      <header className="flex items-center justify-between gap-3 bg-gradient-to-r from-warning/10 to-base-100 p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
            <FaBaby className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate font-bold">{name}</h3>
            <p className="text-xs text-base-content/60">Newborn delivery profile</p>
          </div>
        </div>
        <span className={`badge gap-1 ${baby.dependantId ? 'badge-success' : 'badge-warning'}`}>
          {baby.dependantId ? <FaCheckCircle /> : <FaClock />}
          {baby.dependantId ? 'Profile created' : 'Pending registration'}
        </span>
      </header>
      <dl className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        {details.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-xl bg-base-200/50 p-3">
            <dt className="text-xs text-base-content/60">{label}</dt>
            <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">
              {valueOrFallback(value)}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  )
}

const BabyDeliveryTab = ({ admissionId, motherFirstName }) => {
  const [babies, setBabies] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const loadBabies = async () => {
      if (!admissionId) {
        setBabies([])
        setLoading(false)
        return
      }

      setLoading(true)
      try {
        const reports = getRecords(await getAdmissionSurgeryReports(admissionId))
        const records = reports.flatMap((report) =>
          (report.babyAssessment || []).map((baby, index) => ({
            ...baby,
            birthNumber: baby.birthNumber || index + 1,
            operationDate: report.operationDate,
          }))
        )
        if (active) setBabies(records)
      } catch (error) {
        console.error('BabyDeliveryTab: load error', error)
        toast.error(error?.response?.data?.message || error?.message || 'Failed to load baby delivery profiles')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadBabies()
    return () => {
      active = false
    }
  }, [admissionId])

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 rounded-2xl border border-warning/20 bg-gradient-to-r from-warning/10 to-base-100 p-5 shadow-sm">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-warning/15 text-warning">
          <FaBaby className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-lg font-bold">Baby Delivery Profiles</h2>
          <p className="text-sm text-base-content/60">
            Newborn assessments recorded during this admission.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-base-200 bg-base-100 p-8 text-center text-sm text-base-content/60">
          Loading baby profiles...
        </div>
      ) : babies.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 p-10 text-center">
          <FaBaby className="mx-auto h-8 w-8 text-base-content/30" />
          <p className="mt-3 font-semibold">No baby deliveries recorded</p>
          <p className="mt-1 text-sm text-base-content/60">
            Add baby assessments from the Surgeries tab after a delivery.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {babies.map((baby, index) => (
            <BabyProfileCard
              key={baby._id || `${baby.birthNumber}-${index}`}
              baby={baby}
              number={baby.birthNumber || index + 1}
              motherFirstName={motherFirstName}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default BabyDeliveryTab

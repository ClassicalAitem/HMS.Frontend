import useAdmissionLock from '@/hooks/useAdmissionLock'

/** Shows its buttons until the admission they change is view only, then the fallback. */
const AdmissionLockGate = ({ admissionId, children, fallback = null }) => {
  const { isLocked, isChecking } = useAdmissionLock(admissionId)
  if (isChecking) return null
  return isLocked ? fallback : children
}

export default AdmissionLockGate

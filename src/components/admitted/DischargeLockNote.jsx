import React from 'react'
import { FaLock } from 'react-icons/fa'
import { formatNigeriaDateTimeShort } from '@/utils/formatDateTimeUtils'
import { DISCHARGE_GRACE_HOURS } from '@/utils/dischargeLock'

/** Tells staff how long they can still change a discharged patient's record. `stillAllowed` names what stays open after. */
const DischargeLockNote = ({ isLocked, locksAt, stillAllowed = '' }) => {
  if (locksAt === null) return null
  return (
    <p className="mt-2 flex items-center gap-2 text-sm font-medium text-base-content">
      {isLocked && <FaLock className="h-3 w-3 shrink-0" />}
      {isLocked
        ? `View only. Changes closed ${DISCHARGE_GRACE_HOURS} hours after discharge.${stillAllowed ? ` ${stillAllowed}` : ''}`
        : `You can still make changes until ${formatNigeriaDateTimeShort(locksAt)}. After that this record is view only.`}
    </p>
  )
}

export default DischargeLockNote

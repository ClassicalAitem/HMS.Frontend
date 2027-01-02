import { formatNigeriaDateTime } from '@/utils/formatDateTimeUtils'
import { reviewOf } from '@/utils/hmoClaim'

const Step = ({ label, name, at, className = '' }) => (
  <div className={className}>
    {label && <p className="text-xs text-base-content/70">{label}</p>}
    <p className={`text-sm capitalize ${name ? 'font-medium' : 'text-base-content/70 normal-case'}`}>{name || 'Name not recorded'}</p>
    {at && <p className="text-xs text-base-content/70 whitespace-nowrap">{formatNigeriaDateTime(at)}</p>}
  </div>
)

/** Who approved a bill line for the HMO, and when. */
export const ApprovedBy = ({ item, bill }) => {
  if (!item.hmoStatus || item.hmoStatus === 'pending') return <span className="text-base-content/70">—</span>
  const { name, at } = reviewOf(item, bill)
  return <Step label={item.hmoStatus === 'rejected' ? 'Rejected by' : ''} name={name} at={at} />
}

/** Who claimed a bill line from the HMO, and who took the claim back if anyone did. */
export const ClaimedBy = ({ item }) => {
  if (!item.isClaimed && !item.claimedAt && !item.unclaimedAt) {
    const canClaim = item.hmoStatus === 'approved' || item.hmoStatus === 'partial'
    return <span className="text-base-content/70">{canClaim ? 'Not claimed yet' : '—'}</span>
  }
  return (
    <div className="space-y-1">
      {(item.isClaimed || item.claimedAt) && <Step name={item.claimedBy} at={item.claimedAt} />}
      {!item.isClaimed && item.unclaimedAt && <Step label="Unclaimed by" name={item.unclaimedBy} at={item.unclaimedAt} className="text-error" />}
    </div>
  )
}

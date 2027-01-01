import { personName } from './person.js'
import { hmoProvidersFor } from './hmo.js'

/** What the HMO decided on a bill as a whole. Keep in step with DECISION in the server's billing repository. */
const decisionOf = (items) => {
  const answers = ['approved', 'partial', 'rejected'].filter((answer) => items.some((item) => item.hmoStatus === answer))
  return answers.length > 1 ? 'mixed' : answers[0] || 'approved'
}

const claimStatusOf = (items) => {
  const covered = items.filter((item) => item.hmoStatus === 'approved' || item.hmoStatus === 'partial')
  if (!covered.length) return 'N/A'
  const claimed = covered.filter((item) => item.isClaimed).length
  if (claimed === covered.length) return 'Fully Claimed'
  return claimed ? 'Partially Claimed' : 'Pending Claim'
}

/** A bill the HMO has reviewed, as the HMO pages list it. */
export const toHmoClaim = (bill, noProvider) => {
  const items = bill.itemDetails || []
  return {
    id: bill.id,
    patientId: bill.patientId,
    dependantId: bill.dependantId || null,
    type: bill.dependantId ? 'dependant' : 'patient',
    relationshipType: bill.dependant?.relationshipType || null,
    name: personName(bill, 'Unknown'),
    displayId: bill.patient?.hospitalId || '—',
    decision: decisionOf(items),
    claimStatus: claimStatusOf(items),
    hmoCovered: items.reduce((sum, item) => sum + Number(item.hmoCovered || 0), 0),
    patientOwes: items.reduce(
      (sum, item) => sum + Number(item.patientOwes ?? Number(item.total || 0) - Number(item.hmoCovered || 0)),
      0
    ),
    hmoProvider: hmoProvidersFor(bill.patient, bill.dependantId, noProvider),
    approvedAt: bill.hmoReviewedAt || bill.updatedAt || null,
  }
}

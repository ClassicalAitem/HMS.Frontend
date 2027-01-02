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

/** What the patient still pays on these lines after the HMO's share. */
export const patientOwesOn = (items) =>
  items.reduce((sum, item) => sum + Number(item.patientOwes ?? Number(item.total || 0) - Number(item.hmoCovered || 0)), 0)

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
    patientOwes: patientOwesOn(items),
    hmoProvider: hmoProvidersFor(bill.patient, bill.dependantId, noProvider),
    approvedAt: bill.hmoReviewedAt || bill.updatedAt || null,
  }
}

/**
 * Who decided on a line, and when. Older lines have no name of their own and use the bill's review.
 * Nobody is named when neither was saved: the person who raised the bill is not the approver.
 */
export const reviewOf = (item, bill) => {
  if (!item.hmoStatus || item.hmoStatus === 'pending') return { name: '', at: null }
  return { name: item.hmoApprovedBy || bill?.hmoReviewedBy || '', at: item.hmoApprovedAt || bill?.hmoReviewedAt || null }
}

/** Every line of these bills as the HMO history tables list it, newest decision first. */
export const toHistoryRows = (bills) =>
  bills
    .flatMap((bill) =>
      (bill.itemDetails || []).map((item, itemIdx) => {
        const saved = String(item.hmoStatus || bill.hmoStatus || '').toLowerCase()
        const isPaid =
          ['paid', 'approved'].includes(item.paymentStatus) || Boolean(bill.isCleared || item.isCleared) || saved === 'approved'
        const review = reviewOf(item, bill)
        return {
          key: `${bill.id}-${itemIdx}`,
          billId: bill.id,
          itemIdx,
          description: item.description,
          regimenSummary: item.regimenSummary || '',
          code: item.code,
          total: Number(item.total || 0),
          status: saved && saved !== 'pending' ? saved : item.isClaimed || isPaid ? 'approved' : 'pending',
          isClaimed: Boolean(item.isClaimed),
          item,
          bill,
          review,
          sortAt: new Date(review.at || bill.updatedAt || 0).getTime(),
        }
      })
    )
    .sort((a, b) => b.sortAt - a.sortAt)

/** The bill's lines after claiming or releasing some of them. The server adds the name and time. */
export const withClaimed = (items, isClaimed, onlyIdx = null) =>
  items.map((item, idx) => (onlyIdx === null || idx === onlyIdx ? { ...item, isClaimed } : item))

/** The bill's lines after changing one decision. */
export const withDecision = (items, idx, hmoStatus, hmoCovered) =>
  items.map((item, at) =>
    at === idx
      ? { ...item, hmoStatus, hmoCovered: Number(hmoCovered), patientOwes: Number(item.total || 0) - Number(hmoCovered) }
      : item
  )

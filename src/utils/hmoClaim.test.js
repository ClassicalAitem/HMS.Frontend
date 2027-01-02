import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewOf, toHistoryRows, toHmoClaim, withClaimed, withDecision } from './hmoClaim.js'

const line = (hmoStatus, more) => ({ total: 1000, hmoStatus, ...more })
const bill = (...itemDetails) => ({ id: 'b', patientId: 'p', itemDetails, patient: { firstName: 'Adeolu', lastName: 'Ajumoko', hospitalId: 'KH-1' } })

test('one kind of answer names the decision, more than one is mixed', () => {
  assert.equal(toHmoClaim(bill(line('approved'), line('pending'))).decision, 'approved')
  assert.equal(toHmoClaim(bill(line('partial'))).decision, 'partial')
  assert.equal(toHmoClaim(bill(line('rejected'))).decision, 'rejected')
  assert.equal(toHmoClaim(bill(line('approved'), line('rejected'))).decision, 'mixed')
})

test('only what was approved can be claimed', () => {
  assert.equal(toHmoClaim(bill(line('rejected'))).claimStatus, 'N/A')
  assert.equal(toHmoClaim(bill(line('approved'), line('partial'))).claimStatus, 'Pending Claim')
  assert.equal(toHmoClaim(bill(line('approved', { isClaimed: true }), line('partial'))).claimStatus, 'Partially Claimed')
  assert.equal(toHmoClaim(bill(line('approved', { isClaimed: true }), line('rejected'))).claimStatus, 'Fully Claimed')
})

test('what the patient owes is worked out when it was not saved', () => {
  const claim = toHmoClaim(bill(line('partial', { hmoCovered: 400 }), line('approved', { hmoCovered: 1000, patientOwes: 0 })))
  assert.deepEqual([claim.hmoCovered, claim.patientOwes], [1400, 600])
})

test("a dependant's bill has the dependant's name and cover, not the main patient's", () => {
  const family = bill(line('approved'))
  family.patient.hmos = [{ provider: 'avon' }, { provider: 'hygeia', dependantId: 'd' }]
  assert.deepEqual([toHmoClaim(family).name, toHmoClaim(family).hmoProvider], ['Adeolu Ajumoko', 'avon'])
  const child = toHmoClaim({ ...family, dependantId: 'd', dependant: { firstName: 'Adeola', lastName: 'Ajumoko', relationshipType: 'child' } })
  assert.deepEqual([child.name, child.hmoProvider, child.type, child.displayId], ['Adeola Ajumoko', 'hygeia', 'dependant', 'KH-1'])
  assert.equal(toHmoClaim({ ...family, dependantId: 'd2' }, 'Self-pay').name, 'Dependant')
  assert.equal(toHmoClaim({ ...family, dependantId: 'd2' }, 'Self-pay').hmoProvider, 'Self-pay')
})

test('the approver is the person who decided, never the one who raised the bill', () => {
  const bill = { id: 'b', hmoReviewedBy: 'Ada', hmoReviewedAt: '2026-01-01', raisedBy: { firstName: 'Cashier' } }
  assert.deepEqual(reviewOf(line('approved', { hmoApprovedBy: 'Bola', hmoApprovedAt: '2026-01-02' }), bill), { name: 'Bola', at: '2026-01-02' })
  assert.deepEqual(reviewOf(line('approved'), bill), { name: 'Ada', at: '2026-01-01' })
  assert.deepEqual(reviewOf(line('approved'), { raisedBy: bill.raisedBy }), { name: '', at: null })
  assert.deepEqual(reviewOf(line('pending'), bill), { name: '', at: null })
})

test('the history lists the newest decision first', () => {
  const rows = toHistoryRows([
    { id: 'old', hmoReviewedAt: '2026-01-01', itemDetails: [line('approved'), line('rejected', { isClaimed: true })] },
    { id: 'new', hmoReviewedAt: '2026-02-01', itemDetails: [line('approved')] },
  ])
  assert.deepEqual(rows.map((row) => [row.key, row.status, row.isClaimed]), [
    ['new-0', 'approved', false], ['old-0', 'approved', false], ['old-1', 'rejected', true],
  ])
})

test('claiming and editing change only the chosen lines', () => {
  const items = [line('approved'), line('approved')]
  assert.deepEqual(withClaimed(items, true, 1).map((item) => Boolean(item.isClaimed)), [false, true])
  assert.deepEqual(withClaimed(items, true).map((item) => item.isClaimed), [true, true])
  const [first, second] = withDecision(items, 0, 'rejected', 0)
  assert.deepEqual([first.hmoStatus, first.patientOwes, second.hmoStatus], ['rejected', 1000, 'approved'])
})

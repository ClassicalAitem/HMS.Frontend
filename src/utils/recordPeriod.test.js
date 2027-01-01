import test from 'node:test'
import assert from 'node:assert/strict'
import { periodRange, recordParams } from './recordPeriod.js'
import { isDateInPeriod } from '../pages/superadmin/reports/reportUtils.js'

const inside = ({ from, to }, date) => (!from || date >= from) && (!to || date < to)

test('periods agree with the rule the pages used before', () => {
  const now = new Date()
  const days = Array.from({ length: 800 }, (_, i) => new Date(now.getTime() - i * 6 * 3600 * 1000))
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  for (const edge of [midnight, monthStart]) days.push(edge, new Date(edge.getTime() - 1))
  for (const period of ['all', 'today', 'week', 'month'])
    for (const day of days)
      assert.equal(inside(periodRange(period, '', '', now), day), isDateInPeriod(day.toISOString(), period), `${period} ${day}`)
})

test('a Sunday belongs to the week that began on the Monday before', () => {
  const { from, to } = periodRange('week', '', '', new Date(2026, 11, 27, 23, 0))
  assert.deepEqual([from, to], [new Date(2026, 11, 21), new Date(2026, 11, 28)])
})

test('December ends when January begins', () => {
  assert.deepEqual(periodRange('month', '', '', new Date(2026, 11, 31)).to, new Date(2027, 0, 1))
})

test('a custom range includes the whole last day, and either end may be left open', () => {
  assert.deepEqual(periodRange('custom', '2026-12-01', '2026-12-31'), { from: new Date(2026, 11, 1), to: new Date(2027, 0, 1) })
  assert.deepEqual(periodRange('custom', '', '2026-12-31').from, null)
  assert.deepEqual(periodRange('custom', '', ''), { from: null, to: null })
})

test('filters left on all are not sent', () => {
  const params = recordParams({ period: 'all', status: 'all', method: 'cash' })
  assert.equal(params.status, undefined)
  assert.equal(params.from, undefined)
  assert.equal(params.method, 'cash')
  assert.ok(params.todayFrom < params.todayTo)
})

test('past days are counted back from this moment', () => {
  assert.deepEqual(periodRange('past_7', '', '', new Date(2026, 11, 31, 9, 30)), { from: new Date(2026, 11, 24, 9, 30), to: null })
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { periodRange, recordParams } from './recordPeriod.js'
import { syncServerClock } from './serverClock.js'

// A time in Lagos
const lagos = (year, month, day, hour = 0, minute = 0) => new Date(Date.UTC(year, month, day, hour - 1, minute))

test('a period begins and ends at midnight in Lagos', () => {
  const now = lagos(2027, 0, 2, 9)
  const edges = { today: [lagos(2027, 0, 2), lagos(2027, 0, 3)], week: [lagos(2026, 11, 28), lagos(2027, 0, 4)], month: [lagos(2027, 0, 1), lagos(2027, 1, 1)] }
  for (const [period, [from, to]] of Object.entries(edges)) assert.deepEqual(periodRange(period, '', '', now), { from, to }, period)
  assert.deepEqual(periodRange('all', '', '', now), { from: null, to: null })
})

test('a Sunday belongs to the week that began on the Monday before', () => {
  const { from, to } = periodRange('week', '', '', lagos(2026, 11, 27, 23))
  assert.deepEqual([from, to], [lagos(2026, 11, 21), lagos(2026, 11, 28)])
})

test('December ends when January begins', () => {
  assert.deepEqual(periodRange('month', '', '', lagos(2026, 11, 31)).to, lagos(2027, 0, 1))
})

test('a custom range includes the whole last day, and either end may be left open', () => {
  assert.deepEqual(periodRange('custom', '2026-12-01', '2026-12-31'), { from: lagos(2026, 11, 1), to: lagos(2027, 0, 1) })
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
  assert.deepEqual(periodRange('past_7', '', '', lagos(2026, 11, 31, 9, 30)), { from: lagos(2026, 11, 24, 9, 30), to: null })
})

test('a month is the hospital month, whatever the time zone of the computer', () => {
  const justAfterMidnight = new Date('2026-12-31T23:30:00Z') // 00:30 on 1 January in Lagos
  const { from, to } = periodRange('month', '', '', justAfterMidnight)
  assert.deepEqual([from.toISOString(), to.toISOString()], ['2026-12-31T23:00:00.000Z', '2027-01-31T23:00:00.000Z'])
  assert.equal(periodRange('today', '', '', justAfterMidnight).from.toISOString(), '2026-12-31T23:00:00.000Z')
  assert.equal(periodRange('custom', '2027-01-01', '').from.toISOString(), '2026-12-31T23:00:00.000Z')
})

test('a computer with the wrong date still asks for the right month', () => {
  const right = recordParams({ period: 'month' })
  const real = Date.now
  Date.now = () => real() - 40 * 24 * 3600 * 1000
  try {
    syncServerClock(new Date(real()).toISOString())
    assert.deepEqual(recordParams({ period: 'month' }), right)
  } finally {
    Date.now = real
    syncServerClock(new Date().toISOString())
  }
})

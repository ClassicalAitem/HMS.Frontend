// The first moment of a period and the first moment after it, in hospital (Lagos) time by the server's clock.
// A computer with a wrong date or time zone still gets the same records and totals as everyone else.
import { serverNow } from './serverClock.js'

export const PERIOD_NAMES = {
  all: 'All Time',
  today: 'Today',
  week: 'This Week',
  month: 'This Month',
  '1_month': 'Last 1 Month',
  '3_months': 'Last 3 Months',
  custom: 'Custom Range',
}

// Lagos is always UTC+1
const LAGOS_MS = 3_600_000
const inLagos = (date) => new Date(date.getTime() + LAGOS_MS)
const lagosDay = (year, month, day) => new Date(Date.UTC(year, month, day) - LAGOS_MS)

const dayStart = (date, addDays = 0) => {
  const day = inLagos(date)
  return lagosDay(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + addDays)
}
const monthStart = (date, addMonths = 0) => {
  const day = inLagos(date)
  return lagosDay(day.getUTCFullYear(), day.getUTCMonth() + addMonths, 1)
}

const typedDay = (value, addDays = 0) => {
  const date = value ? new Date(`${value}T00:00:00+01:00`) : null
  return date && !Number.isNaN(date.getTime()) ? dayStart(date, addDays) : null
}

const monthsAgo = (now, months) => {
  const date = new Date(now)
  date.setMonth(date.getMonth() - months)
  return date
}

export const periodRange = (period, customStart, customEnd, now = new Date(serverNow())) => {
  // "past_7" is the last 7 days up to this moment
  const pastDays = Number(/^past_(\d+)$/.exec(period)?.[1])
  if (pastDays) return { from: new Date(now.getTime() - pastDays * 24 * 60 * 60 * 1000), to: null }
  switch (period) {
    case 'today':
      return { from: dayStart(now), to: dayStart(now, 1) }
    case 'week': {
      // Monday to Sunday
      const monday = -((inLagos(now).getUTCDay() + 6) % 7)
      return { from: dayStart(now, monday), to: dayStart(now, monday + 7) }
    }
    case 'month':
      return { from: monthStart(now), to: monthStart(now, 1) }
    case '1_month':
      return { from: monthsAgo(now, 1), to: null }
    case '3_months':
      return { from: monthsAgo(now, 3), to: null }
    case 'custom':
      return { from: typedDay(customStart), to: typedDay(customEnd, 1) }
    default:
      return { from: null, to: null }
  }
}

/** Today and this month, for totals that always show both. */
export const todayAndMonth = (now = new Date(serverNow())) => {
  const today = periodRange('today', '', '', now)
  const month = periodRange('month', '', '', now)
  return {
    todayFrom: today.from.toISOString(),
    todayTo: today.to.toISOString(),
    monthFrom: month.from.toISOString(),
    monthTo: month.to.toISOString(),
  }
}

/** What the server is asked for: a filter left on "all" is not sent. */
export const recordParams = ({ period, customStart, customEnd, ...filters }, now = new Date(serverNow())) => {
  const { from, to } = periodRange(period, customStart, customEnd, now)
  const today = periodRange('today', '', '', now)
  const chosen = Object.entries(filters).filter(([, value]) => value && value !== 'all')
  return {
    ...Object.fromEntries(chosen),
    ...(from && { from: from.toISOString() }),
    ...(to && { to: to.toISOString() }),
    todayFrom: today.from.toISOString(),
    todayTo: today.to.toISOString(),
  }
}

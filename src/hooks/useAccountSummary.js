import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import accountantAPI from '@/services/api/accountantAPI'
import { useAutoRefresh } from '@/hooks/useAutoRefresh'
import { recordParams } from '@/utils/recordPeriod'

const EMPTY = {
  summary: {
    totalMoneyIn: 0,
    totalExpenses: 0,
    netBalance: 0,
    pendingBillsAmount: 0,
    pendingBillsCount: 0,
    totalReceiptsCount: 0,
    totalExpensesCount: 0,
    billsCount: 0,
  },
  revenueStreams: [],
  paymentChannels: [],
}

/** The hospital's money for a period, added up by the server. */
export const useAccountSummary = (period, customStart, customEnd) => {
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const latest = useRef(0)

  const load = useCallback(async (isAutomatic) => {
    const turn = (latest.current += 1)
    if (!isAutomatic) setLoading(true)
    try {
      const response = await accountantAPI.getSummary(recordParams({ period, customStart, customEnd }), isAutomatic)
      if (turn === latest.current && response?.data) setData(response.data)
    } catch (error) {
      if (turn !== latest.current) return
      console.error('Failed to load the account totals:', error)
      // The figures on screen were right a minute ago. They are asked for again soon.
      if (isAutomatic) return
      // Totals of another period must not stay under the new one
      setData(EMPTY)
      toast.error('Failed to load the account totals')
    } finally {
      if (turn === latest.current) {
        setLoading(false)
        setHasLoadedOnce(true)
      }
    }
  }, [period, customStart, customEnd])
  const refresh = useCallback(() => load(false), [load])
  // Someone else may have recorded a payment or an expense, and a new day or month may have begun
  useAutoRefresh(() => load(true))

  useEffect(() => {
    refresh()
    return () => {
      latest.current += 1
    }
  }, [refresh])

  return { ...data, loading, isFirstLoad: loading && !hasLoadedOnce, refresh }
}

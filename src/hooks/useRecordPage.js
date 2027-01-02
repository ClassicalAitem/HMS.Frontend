import { useCallback, useEffect, useRef, useState } from 'react'
import { recordParams } from '@/utils/recordPeriod'

export const RECORD_PAGE_SIZES = [20, 50, 100]
const TYPING_PAUSE_MS = 350

/**
 * One page of a long list kept on the server, with the totals of everything that matches.
 *
 * read(params) asks the server and must keep the same identity between renders.
 * filters is { period, customStart, customEnd, ...what the server filters by }.
 * Nothing is asked for while enabled is false.
 */
export const useRecordPage = (read, filters, initialSearch = '', enabled = true) => {
  const [search, setSearch] = useState(initialSearch)
  const [typed, setTyped] = useState(initialSearch.trim())
  const [sort, setSort] = useState({ key: null, direction: 'asc' })
  const [pageSize, setPageSize] = useState(RECORD_PAGE_SIZES[0])
  const [place, setPlace] = useState({ list: '', page: 1 })
  const [result, setResult] = useState({ records: [], totals: null })
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setTyped(search.trim()), TYPING_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [search])

  // A different list starts again from its first page
  const list = JSON.stringify({ filters, search: typed, sort: sort.key ? `${sort.key}:${sort.direction}` : '', limit: pageSize })
  const page = place.list === list ? place.page : 1
  // Forget the old place, so coming back to an earlier filter also starts from its first page
  if (place.list !== list) setPlace({ list, page: 1 })
  const goTo = useCallback((next) => setPlace({ list, page: next }), [list])

  /** Resolves to whether it worked. Only the newest answer is shown. */
  const load = useCallback(async (isAutomatic) => {
    const turn = (latest.current += 1)
    const { filters: chosen, ...rest } = JSON.parse(list)
    if (!isAutomatic) setLoading(true)
    try {
      const data = (await read({ ...recordParams(chosen), ...rest, page }, isAutomatic))?.data?.data
      if (turn !== latest.current) return true
      const totals = data?.totals || null
      const lastPage = Math.max(1, Math.ceil((totals?.count || 0) / pageSize))
      if (page > lastPage) {
        goTo(lastPage)
        return true
      }
      setResult({ records: data?.records || [], totals })
      setFailed(false)
      setLoading(false)
      return true
    } catch (error) {
      console.error('Failed to load records:', error)
      if (turn === latest.current) {
        if (!isAutomatic) {
          setResult({ records: [], totals: null })
          setFailed(true)
        }
        setLoading(false)
      }
      return false
    }
  }, [read, list, page, pageSize, goTo])
  const refresh = useCallback(() => load(false), [load])
  /** Brings the same page up to date without showing it as loading. Only for a read that takes isAutomatic. */
  const refreshQuietly = useCallback(() => load(true), [load])

  useEffect(() => {
    if (!enabled) return undefined
    refresh()
    return () => {
      latest.current += 1
    }
  }, [refresh, enabled])

  /** Every record that matches, for an export. */
  const readAll = async () => {
    const { filters: chosen, sort: order } = JSON.parse(list)
    const response = await read({ ...recordParams(chosen), search: search.trim(), sort: order, limit: 'all' })
    return response?.data?.data?.records || []
  }

  return {
    ...result,
    loading,
    failed,
    search,
    setSearch,
    refresh,
    refreshQuietly,
    readAll,
    /** What DataTable needs to show a page the server prepared. */
    table: {
      search,
      onSearch: setSearch,
      sort,
      onSort: setSort,
      page,
      onPage: goTo,
      pageSize,
      onPageSize: setPageSize,
      total: result.totals?.count || 0,
      loading,
      failed,
      onRetry: refresh,
    },
  }
}

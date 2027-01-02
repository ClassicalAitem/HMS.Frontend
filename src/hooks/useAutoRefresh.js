import { useEffect, useRef } from 'react'

const EVERY_MS = 60_000

/** Asks again every minute while the page is on screen, and as soon as the person comes back to it. */
export const useAutoRefresh = (refresh) => {
  const latest = useRef(refresh)
  useEffect(() => {
    latest.current = refresh
  })

  useEffect(() => {
    const ask = () => {
      if (!document.hidden) latest.current()
    }
    const timer = setInterval(ask, EVERY_MS)
    document.addEventListener('visibilitychange', ask)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', ask)
    }
  }, [])
}

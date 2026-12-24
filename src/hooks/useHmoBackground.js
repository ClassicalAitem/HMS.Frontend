import { useEffect } from 'react'

// While a page is showing an HMO patient, we mark <body> with `hmo-patient` so a
// global rule can tint the page background (see src/styles/index.css). Several
// patient-context components can be mounted at once, so a reference count keeps
// the class on until the last HMO page unmounts.
const BODY_CLASS = 'hmo-patient'
let activeCount = 0

/**
 * Tint the page background while an HMO patient is on screen.
 * @param {boolean} isHmo whether the person being viewed is an HMO patient
 */
const useHmoBackground = (isHmo) => {
  useEffect(() => {
    if (!isHmo) return undefined
    activeCount += 1
    document.body.classList.add(BODY_CLASS)
    return () => {
      activeCount = Math.max(0, activeCount - 1)
      if (activeCount === 0) document.body.classList.remove(BODY_CLASS)
    }
  }, [isHmo])
}

export default useHmoBackground

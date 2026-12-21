// The floor a nurse is working on, shared by the admitted list and the medication-due pop-up.
export const NURSE_FLOOR_STORAGE_KEY = 'nurse:admitted:floor'
export const NURSE_FLOOR_CHANGED_EVENT = 'hms:nurse-floor-changed'

export const normalizeFloor = (floor) => String(floor || 'Main Wing').trim().toLowerCase()

export const getSavedNurseFloor = () => {
  try {
    return window.localStorage.getItem(NURSE_FLOOR_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export const saveNurseFloor = (floor) => {
  try {
    if (floor) window.localStorage.setItem(NURSE_FLOOR_STORAGE_KEY, floor)
    else window.localStorage.removeItem(NURSE_FLOOR_STORAGE_KEY)
  } catch {
    // Storage can be blocked (private mode); the floor just won't be remembered.
  }
  window.dispatchEvent(new CustomEvent(NURSE_FLOOR_CHANGED_EVENT, { detail: { floor } }))
}

export const getWardIdsOnFloor = (wards, floor) =>
  (Array.isArray(wards) ? wards : [])
    .filter((ward) => (!ward.status || ward.status === 'active') && normalizeFloor(ward.floorLocation) === floor)
    .map((ward) => String(ward.id || ward._id || ''))
    .filter(Boolean)

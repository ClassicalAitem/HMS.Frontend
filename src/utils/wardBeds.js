// Which beds in a ward are free, worked out from the confirmed active admissions in it.
export const EMPTY_BED_INFO = { capacity: 0, beds: [], availableBeds: [], occupiedList: [], isFull: false }

export const normalizeBed = (value) =>
  String(value ?? '').trim().toLowerCase().replace(/^bed\s*/i, '').replace(/^0+(?=\d)/, '').trim()

const personName = (person) =>
  person ? `${person.firstName || ''} ${person.lastName || ''}`.trim() : ''

// A dependant's admission also carries the parent, so the dependant comes first.
export const admittedPerson = (admission) =>
  admission?.dependantId ? admission.dependant : admission?.patient

export const admittedName = (admission) => personName(admittedPerson(admission)) || 'Admitted patient'

/**
 * Every bed in a ward with who is in it. Admissions that do not fit a bed are listed apart
 * instead of being hidden: the same bed given to two patients, or a bed the ward does not have.
 * Follows the same rules as the server's statistics (bedStatistics.ts).
 */
export const getWardOccupancy = (ward, admissions) => {
  const capacity = Math.max(0, Number(ward.occupancy) || 0)
  const wardId = String(ward.id || ward._id)
  const wardName = String(ward.name || '').toLowerCase()
  const slots = Array.from({ length: capacity }, (_, i) => ({ bedNumber: `Bed ${i + 1}`, admission: null }))
  const problems = []

  admissions.forEach((admission) => {
    const inWard = admission.wardId
      ? String(admission.wardId) === wardId
      : wardName && String(admission.ward || '').toLowerCase() === wardName
    if (!inWard) return
    const bed = normalizeBed(admission.bedNumber)
    const slot = slots[Number(bed) - 1]
    if (!bed || bed.includes('unassigned')) problems.push({ admission, reason: 'No bed chosen yet' })
    else if (!slot) problems.push({ admission, reason: `This ward has no bed ${bed}` })
    else if (slot.admission) problems.push({ admission, reason: `Bed ${bed} was also given to ${admittedName(slot.admission)}` })
    else slot.admission = admission
  })

  const occupied = slots.filter((slot) => slot.admission).length
  return { capacity, slots, problems, occupied, available: capacity - occupied }
}

export const getWardBedInfo = (ward, admissions, currentAdmissionId) => {
  if (!ward) return EMPTY_BED_INFO
  const capacity = Math.max(0, parseInt(ward.occupancy || ward.capacity, 10) || 0)
  const wardName = String(ward.name || '').toLowerCase()

  const occupiedMap = new Map()
  admissions.forEach((a) => {
    if (String(a._id || a.id || '') === currentAdmissionId) return
    if (['discharged', 'cancelled'].includes(String(a.status || '').toLowerCase()) || a.dischargedAt) return
    if (!a.confirmedAt || !a.bedNumber) return
    const inWard =
      (a.wardId && (a.wardId === ward.id || a.wardId === ward._id)) ||
      (a.ward && wardName && String(a.ward).toLowerCase() === wardName)
    if (!inWard) return
    occupiedMap.set(normalizeBed(a.bedNumber), {
      raw: String(a.bedNumber).trim(),
      patientName: admittedName(a),
    })
  })

  const beds = []
  for (let i = 1; i <= capacity; i++) {
    const occupant = occupiedMap.get(String(i)) || occupiedMap.get(String(i).padStart(2, '0'))
    beds.push({ label: `Bed ${i}`, occupiedBy: occupant?.patientName || null })
  }
  const occupiedList = beds
    .filter((bed) => bed.occupiedBy)
    .map((bed) => ({ bed: bed.label, patientName: bed.occupiedBy }))
  occupiedMap.forEach((occupant, norm) => {
    const num = parseInt(norm, 10)
    if (capacity === 0 || isNaN(num) || num < 1 || num > capacity) {
      occupiedList.push({ bed: occupant.raw, patientName: occupant.patientName })
    }
  })
  const availableBeds = beds.filter((bed) => !bed.occupiedBy).map((bed) => bed.label)

  return {
    capacity,
    beds,
    availableBeds,
    occupiedList,
    isFull: capacity > 0 && availableBeds.length === 0,
  }
}

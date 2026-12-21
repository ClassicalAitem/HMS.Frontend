// Which beds in a ward are free, worked out from the confirmed active admissions in it.
export const EMPTY_BED_INFO = { capacity: 0, beds: [], availableBeds: [], occupiedList: [], isFull: false }

export const normalizeBed = (value) => String(value || '').trim().toLowerCase().replace(/^bed\s*/i, '').trim()

const personName = (person) =>
  person ? `${person.firstName || ''} ${person.lastName || ''}`.trim() : ''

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
      patientName: personName(a.patient) || personName(a.dependant) || 'Admitted patient',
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

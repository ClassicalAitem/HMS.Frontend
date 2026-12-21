// True only when the record clearly says male ("male" / "m"). Unknown or empty gender is not
// treated as male, so a woman whose gender was never filled in does not lose her records.
export const isMaleGender = (gender) => {
  const value = String(gender || '').trim().toLowerCase()
  return value === 'male' || value === 'm'
}

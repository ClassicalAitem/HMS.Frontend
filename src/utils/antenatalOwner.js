const idOf = (record) => String(record?._id || record?.id || '');

/**
 * Whether the record that was opened is the one asked for. A family card holds a record for each
 * person, and one person's details must never be typed into another's. `asked` is what the page
 * before passed on: the record's id and the dependant, or null for the card holder.
 */
export const isRecordAskedFor = (record, asked) => {
  if (!idOf(record)) return false;
  if (asked?.recordId && String(asked.recordId) !== idOf(record)) return false;
  if (asked && 'dependantId' in asked) {
    return String(asked.dependantId || '') === String(record.dependantId || '');
  }
  return true;
};

export const WRONG_RECORD = 'This antenatal record could not be opened. Go back to the patient and open it again.';

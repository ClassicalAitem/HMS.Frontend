import { itemStamp } from './antenatalItems.js';

// The history of the present pregnancy is taken again at each visit, so a record holds a list of them.

/** Every answer on the form: its name there, its name on the record, and how it is asked. */
export const PREGNANCY_FIELDS = [
  { field: 'dateOfBooking', saved: 'dateOfBooking', label: 'Date of Booking', type: 'date' },
  { field: 'lmp', saved: 'LMP', label: 'LMP', type: 'date' },
  { field: 'edd', saved: 'EDD', label: 'EDD', type: 'date' },
  { field: 'bleeding', saved: 'bleeding', label: 'Bleeding', placeholder: 'Yes/No/Details' },
  { field: 'durationInWeeks', saved: 'durationOfPregnancyInWeek', label: 'EGA', placeholder: 'e.g. 28 weeks' },
  { field: 'fmf', saved: 'FMF', label: 'FMF', placeholder: 'Fetal Movement Felt' },
  { field: 'headache', saved: 'headache', label: 'Headache', placeholder: 'Yes/No/Details' },
  { field: 'vomiting', saved: 'vomiting', label: 'Vomiting', placeholder: 'Yes/No/Details' },
  { field: 'oedema', saved: 'oedema', label: 'Oedema', placeholder: 'Yes/No/Details' },
  { field: 'constipation', saved: 'constipation', label: 'Constipation', placeholder: 'Yes/No/Details' },
  { field: 'urinarySymptoms', saved: 'urinarySymptoms', label: 'Urinary Symptoms', placeholder: 'Details' },
  { field: 'jaundice', saved: 'jaundice', label: 'Jaundice', placeholder: 'Yes/No/Details' },
  { field: 'otherSymptoms', saved: 'otherSymptoms', label: 'Other Symptoms', placeholder: 'Details' },
  { field: 'vaginalDischarge', saved: 'vaginalDischarge', label: 'Vaginal Discharge', placeholder: 'Details' },
];

/** These stay the same for the whole pregnancy, so a new visit starts with them filled in. */
const CARRIED = ['dateOfBooking', 'lmp', 'edd'];

const textOf = (value) => String(value ?? '').trim();
const isFilled = (entry) => PREGNANCY_FIELDS.some(({ field }) => textOf(entry[field]));

const today = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
};

export const newPregnancyEntry = (before = []) => {
  const entry = { date: today() };
  for (const { field } of PREGNANCY_FIELDS) {
    entry[field] = CARRIED.includes(field) ? [...before].reverse().find((item) => textOf(item[field]))?.[field] || '' : '';
  }
  return entry;
};

export const pregnancyEntriesToForm = (record) =>
  (record?.presentPregnancyHistories || []).map((item) => ({
    ...itemStamp(item),
    date: item.Date ? String(item.Date).slice(0, 10) : '',
    ...Object.fromEntries(PREGNANCY_FIELDS.map(({ field, saved }) => [field, item[saved] || ''])),
  }));

export const pregnancyEntriesToSave = (entries = []) =>
  entries
    .filter((entry) => entry.itemId || isFilled(entry))
    .map((entry) => ({
      ...(entry.itemId && { itemId: entry.itemId }),
      ...(entry.date && !Number.isNaN(new Date(entry.date).getTime()) && { Date: new Date(entry.date) }),
      ...Object.fromEntries(
        PREGNANCY_FIELDS.filter(({ field }) => textOf(entry[field])).map(({ field, saved }) => [saved, textOf(entry[field])])
      ),
    }));

/**
 * Unsaved typing kept from when the form had only one set of answers. Those answers become an
 * entry of today, unless the record already has them. `loaded` is what the form shows now.
 */
export const upgradePregnancyDraft = (formData, loaded = []) => {
  if (Array.isArray(formData?.presentPregnancies)) return formData;
  const { presentPregnancy = {}, ...rest } = formData || {};
  const saved = loaded.filter((entry) => entry.itemId);
  const known = saved.some((entry) =>
    PREGNANCY_FIELDS.every(({ field }) => textOf(entry[field]) === textOf(presentPregnancy[field]))
  );
  const typed = Object.fromEntries(PREGNANCY_FIELDS.map(({ field }) => [field, presentPregnancy[field] || '']));
  const keep = !known && (isFilled(typed) || !saved.length);
  return { ...rest, presentPregnancies: keep ? [...saved, { date: today(), ...typed }] : saved };
};

/** Every history on the record, newest first. */
export const pregnancyEntriesOf = (record) => {
  const list = record?.presentPregnancyHistories?.length
    ? record.presentPregnancyHistories
    : [record?.presentPregnancy].filter(Boolean);
  return list
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => new Date(b.entry.Date || 0) - new Date(a.entry.Date || 0) || b.index - a.index)
    .map(({ entry }) => entry);
};

/** The newest history. A due date or number of weeks not asked again comes from the visit before. */
export const pregnancyOf = (record) => {
  const entries = pregnancyEntriesOf(record);
  const facts = {};
  for (const name of ['dateOfBooking', 'LMP', 'EDD', 'durationOfPregnancyInWeek']) {
    const found = entries.find((entry) => textOf(entry[name]));
    if (found) facts[name] = found[name];
  }
  return { ...entries[0], ...facts };
};

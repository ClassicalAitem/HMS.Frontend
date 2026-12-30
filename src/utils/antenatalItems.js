/** What the server keeps about an entry of a list: its id, who added it and whether it is locked. */
export const itemStamp = (item) => ({
  itemId: item.itemId,
  locked: Boolean(item.locked),
  addedByName: item.addedByName || '',
});

const LISTS = [
  ['complaints', 'complaints'],
  ['obstetricHistories', 'previousObstetricHistory'],
  ['presentPregnancyHistories', 'presentPregnancies'],
  ['anteNatalExamination', 'antenatalExaminations'],
];

/** The ids of every entry the form was opened with. */
export const loadedItemIds = (formData) =>
  LISTS.flatMap(([, list]) => (formData[list] || []).map((item) => item.itemId).filter(Boolean));

/** Entries that were there when the form was opened and are no longer in what is being saved. */
export const removedItemIds = (openedWith, toSave) => {
  const kept = new Set(LISTS.flatMap(([list]) => (toSave[list] || []).map((item) => item.itemId)));
  return openedWith.filter((id) => !kept.has(id));
};

// Filled in once, when the record is created. The form for later visits does not show them.
const ONE_TIME_SECTIONS = ['previousMedicalHistory', 'familyHistory', 'previousObstetricHistory', 'presentPregnancies'];

/** Puts unsaved typing back at a later visit, with the sections that are not shown as they are on the record. */
export const withRecordSections = (typed, onRecord) => ({
  ...typed,
  ...Object.fromEntries(ONE_TIME_SECTIONS.map((name) => [name, onRecord[name]])),
});

/** What a later visit saves. Sections that were not shown are left out, so the record keeps them, and are never taken as removed. */
export const laterVisitChanges = (openedWith, toSave) => {
  const { medicalHistories, familyHistories, obstetricHistories, presentPregnancyHistories, ...shown } = toSave;
  return { ...shown, removedItemIds: removedItemIds(openedWith, toSave) };
};

export const LOCKED_NOTICE = 'Saved, but an entry older than 24 hours was left as it was';

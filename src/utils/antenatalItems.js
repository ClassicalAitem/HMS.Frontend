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

export const LOCKED_NOTICE = 'Saved, but an entry older than 24 hours was left as it was';

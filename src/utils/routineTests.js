const LABELS = {
  ABO: 'Blood group (ABO)',
  GENOTYPE: 'Genotype',
  PCV: 'PCV',
  RVS: 'RVS',
  HBV: 'HBV',
  VDRL: 'VDRL',
};

const typedOn = (record, name) => {
  const source = record?.routineTest || record?.routineTests || record?.presentPregnancyHistories?.[0]?.routineTest;
  const typed = (Array.isArray(source) ? source[0] : source) || {};
  return String(typed[name] || typed[name.toLowerCase()] || '').trim();
};

const plain = (value) => value.toLowerCase().replace(/[\s%]/g, '');

/**
 * The routine tests of an antenatal record. The result of a lab test ordered from the record comes
 * first; what was typed by hand fills the rest, and is kept in `typed` when the lab says otherwise.
 */
export const routineTestsOf = (record) =>
  Object.entries(LABELS).map(([name, label]) => {
    const typed = typedOn(record, name);
    const lab = record?.labRoutineTests?.[name];
    if (!lab?.value) return { name, label, value: typed };
    return {
      name,
      label,
      value: lab.value,
      resultedAt: lab.resultedAt,
      ...(typed && plain(typed) !== plain(lab.value) && { typed }),
    };
  });

export const routineTestValue = (record, name) =>
  routineTestsOf(record).find((test) => test.name === name)?.value || '';

/** Only the tests that have a value, for windows that list whatever a record holds. */
export const filledRoutineTests = (record) => {
  const filled = routineTestsOf(record).filter((test) => test.value).map(({ name, value }) => [name, value]);
  return filled.length ? [Object.fromEntries(filled)] : [];
};

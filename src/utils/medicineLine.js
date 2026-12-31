// Which medicine of a prescription a bill line is for. The server uses the same rule (utils/medicineLine.ts).

const text = (value) => String(value ?? '').trim().toLowerCase();
const idOf = (value) => text(value && typeof value === 'object' ? value._id || value.id : value);
const label = (medicine) => `${medicine?.drugName || 'Medication'} (${medicine?.dosage || ''})`;
const hasLabel = (medicine, line) => text(label(medicine)) === text(line?.description);
const hasName = (medicine, line) =>
  Boolean(medicine?.drugName) && text(line?.description).includes(text(medicine.drugName));

// The inventory item decides, because a tablet and an injection can share a name and a dose. Lines saved
// before the inventory item was kept on them are told apart by their wording, then by their price.
export const findLineMedicines = (line, medicines, isNamedOn = hasName) => {
  const inventoryId = idOf(line?.inventoryId);
  const isSameItem = (medicine) => Boolean(inventoryId) && idOf(medicine?.inventoryId) === inventoryId;
  const price = Number(line?.unitPrice ?? line?.price);

  let found = (medicines || []).filter((medicine) => isSameItem(medicine) || isNamedOn(medicine, line));
  const narrow = (test) => {
    const closer = found.length > 1 ? found.filter(test) : [];
    if (closer.length) found = closer;
  };
  narrow(isSameItem);
  narrow((medicine) => hasLabel(medicine, line));
  narrow((medicine) => medicine.unitPrice != null && Math.abs(Number(medicine.unitPrice) - price) <= 0.01);
  return found;
};

const isSameMedicine = (a, b) =>
  a === b || (idOf(a?.inventoryId) === idOf(b?.inventoryId) && text(label(a)) === text(label(b)));

export const isLineForMedicine = (line, medicine, medicines) =>
  findLineMedicines(line, medicines).some((found) => isSameMedicine(found, medicine));

// The medicines of a prescription that are already on a bill. Each line accounts for one medicine.
export const findBilledMedicines = (medicines, lines) => {
  const billed = new Set();
  (lines || []).forEach((line) => {
    const left = (medicines || []).filter((medicine) => !billed.has(medicine));
    const [medicine] = findLineMedicines(line, left, hasLabel);
    if (medicine) billed.add(medicine);
  });
  return billed;
};

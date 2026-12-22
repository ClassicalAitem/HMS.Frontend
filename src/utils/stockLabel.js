// How a stock item is counted on the shelf. Almost everything is saved under the unit "tablet",
// and liquids are saved in ml, so the name comes from the form: 2,500 ml of a 500ml drip is "5 bags of 500ml".

const lower = (value) => String(value ?? '').trim().toLowerCase();
const round = (value) => Math.round(value * 100) / 100;

const NOUNS_BY_FORM = [
  [/suppositor/, 'suppository'],
  [/nebul/, 'nebule'],
  [/implant/, 'implant'],
  [/enema/, 'enema'],
  [/inhaler/, 'inhaler'],
  [/capsule/, 'capsule'],
  [/inject|vial/, 'vial'],
  [/infusion|^ivf?$|iv fluid/, 'bag'],
  [/cream|ointment|gel|tube/, 'tube'],
  [/syrup|suspension|solution|drop|gutt|lotion|liquid|mouthwash|shampoo|spray|lacquer|bottle/, 'bottle'],
];
const IV_FLUID_NAME = /d\/water|d\/saline|dextrose|normal saline|ringer/;
// Needles, gloves and lab items were saved as "Tablet" too. A real tablet has a strength.
const TABLET_STRENGTH = /\d\s*(mg|mcg|g|iu)\b|^\d+(\.\d+)?(\/\d+(\.\d+)?)?$/;

export const getStockNoun = (item) => {
  const form = lower(item?.form);
  const unit = lower(item?.unit);
  if (/syringe/.test(form)) return 'unit';
  if (unit === 'ampoule') return 'ampoule';
  if (unit === 'tube') return 'tube';

  // Some 500ml drips were saved as "Injection"
  if (unit === 'ml' && Number(item?.packSize) >= 100 && IV_FLUID_NAME.test(lower(item?.name))) return 'bag';

  const isTablet = /tablet|caplet/.test(form) || (!form && unit === 'tablet');
  if (isTablet) {
    const strength = lower(item?.strength);
    if (/tablet|caplet/.test(form) && form !== 'tablet') return 'tablet';
    if (IV_FLUID_NAME.test(lower(item?.name)) && !/mg/.test(strength)) return 'bag';
    return Number(item?.packSize) > 1 || TABLET_STRENGTH.test(strength) ? 'tablet' : 'unit';
  }
  const match = NOUNS_BY_FORM.find(([pattern]) => pattern.test(form));
  if (match) return match[1];
  return unit === 'ml' ? 'bottle' : unit === 'iu' ? 'vial' : 'unit';
};

export const pluralNoun = (noun, count = 2) => {
  if (count === 1) return noun;
  return noun.endsWith('y') ? `${noun.slice(0, -1)}ies` : `${noun}s`;
};

/** Stock units in one bag, bottle or vial (500 for a 500ml bag). Everything else counts one by one. */
export const getContainerSize = (item) => {
  const packSize = Number(item?.packSize) || 1;
  return ['ml', 'iu'].includes(lower(item?.unit)) && packSize > 1 ? packSize : 1;
};

/** "500ml" for a bag, bottle or vial whose volume is known, otherwise "" */
export const getContainerVolume = (item) => {
  if (lower(item?.unit) === 'ml' && Number(item?.packSize) > 1) return `${Number(item.packSize)}ml`;
  const volume = lower(item?.strength).match(/^(\d+(?:\.\d+)?)\s*ml$/);
  return volume && ['bag', 'bottle'].includes(getStockNoun(item)) ? `${volume[1]}ml` : '';
};

/** "5 bags of 500ml", "100 bottles", "500 tablets". `quantity` is in stock units; defaults to what is in stock. */
export const formatStock = (item, quantity = item?.stock) => {
  const noun = getStockNoun(item);
  const size = getContainerSize(item);
  const total = Number(quantity) || 0;
  const volume = getContainerVolume(item);
  const suffix = volume ? ` of ${volume}` : '';
  const isMl = size > 1 && lower(item?.unit) === 'ml';

  const whole = isMl ? Math.floor(round(total / size)) : round(total / size);
  const opened = isMl ? round(total - whole * size) : 0;
  if (opened > 0 && whole === 0) return `${opened}ml left in 1 opened ${noun}`;
  const label = `${whole.toLocaleString()} ${pluralNoun(noun, whole)}${suffix}`;
  return opened > 0 ? `${label} + ${opened}ml opened` : label;
};

/** "3 bags of 500ml" for a number of whole bags, bottles, tubes or vials */
export const formatContainers = (item, count) => formatStock(item, count * getContainerSize(item));

/** The reorder level is written in bottles, bags or tablets, as the shelf is counted. */
export const formatReorderLevel = (item) => {
  const level = Number(item?.reorderLevel) || 0;
  return `${level.toLocaleString()} ${pluralNoun(getStockNoun(item), level)}`;
};

export const isLowStock = (item) =>
  (Number(item?.stock) || 0) <= (Number(item?.reorderLevel) || 0) * getContainerSize(item);

/** "500ml per bag", "24 tablets per pack", "Single tube" */
export const formatPackSize = (item) => {
  const noun = getStockNoun(item);
  const packSize = Number(item?.packSize) || 1;
  const unit = lower(item?.unit);
  if (packSize <= 1) return `Single ${noun}`;
  if (['ml', 'iu', 'ampoule'].includes(unit)) return `${packSize}ml per ${noun}`;
  return `${packSize} ${pluralNoun(noun)} per pack`;
};

/** Price of one tablet, bag, bottle or ampoule */
export const getSinglePrice = (item) => {
  const price = Number(item?.sellingPrice) || 0;
  const isPack = !['ml', 'iu', 'ampoule'].includes(lower(item?.unit)) && Number(item?.packSize) > 1;
  return { price: isPack ? price / Number(item.packSize) : price, noun: getStockNoun(item) };
};

/** What one typed number means when stock is added or removed: the server multiplies it by the pack size. */
export const getRestockUnit = (item) => {
  const noun = getStockNoun(item);
  const packSize = Number(item?.packSize) || 1;
  if (packSize <= 1) return pluralNoun(noun);
  if (getContainerSize(item) > 1) {
    const volume = getContainerVolume(item);
    return `${pluralNoun(noun)}${volume ? ` of ${volume}` : ''}`;
  }
  return `packs (each counts as ${packSize} ${pluralNoun(noun)})`;
};

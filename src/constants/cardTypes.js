import admissionApi from "@/services/api/admissionApi";

// Centralized card type constants matching backend enum values
export const CARD_TYPE = {
  PERSONAL: "personal",
  FAMILY: "family",
  COMPANY: "company",
  EMERGENCY: "emergency",
  ANTENATAL: "antenatal",
};

export const CARD_TYPE_LABELS = {
  personal: 'Personal',
  family: 'Family',
  company: 'Company',
  emergency: 'Emergency',
  antenatal: 'Antenatal',
};

export const CARD_TYPE_STYLES = {
  personal: 'badge badge-info',
  family: 'badge badge-primary',
  company: 'badge badge-success',
  emergency: 'badge badge-error',
  antenatal: 'badge badge-warning',
};

export const MAX_CARD_LIMIT = 3;

export const normalizeCardTypes = (cardTypes, currentCardType) => {
  let parsedTypes = [];
  if (Array.isArray(cardTypes)) {
    parsedTypes = cardTypes;
  } else if (typeof cardTypes === 'string' && cardTypes.trim()) {
    parsedTypes = cardTypes.split(',').map((t) => t.trim());
  }
  const types = [...parsedTypes];
  if (currentCardType && typeof currentCardType === 'string' && currentCardType.trim()) {
    types.push(currentCardType.trim());
  }
  const unique = [...new Set(types.filter(Boolean))];
  return unique.length > 0 ? unique : ['personal'];
};

export const getDependantCardTypes = (dependant, guardianCardTypes = []) => {
  const cardTypes = Array.isArray(dependant?.cardTypes)
    ? normalizeCardTypes(dependant.cardTypes)
    : normalizeCardTypes(undefined, dependant?.cardType);
  if (
    cardTypes.length === 1 &&
    cardTypes[0] === CARD_TYPE.PERSONAL &&
    guardianCardTypes.includes(CARD_TYPE.FAMILY)
  ) {
    return [CARD_TYPE.FAMILY];
  }
  return cardTypes;
};

/** The main card: family or company. Emergency and antenatal can be added, but this one stays. The server enforces it too. */
export const getDependantFirstCard = (cardTypes = []) =>
  cardTypes.find((type) => type === CARD_TYPE.FAMILY || type === CARD_TYPE.COMPANY);

/**
 * Whether this person may add this card. On a family or company card, the only extras are
 * emergency (everyone) and antenatal (females). The server enforces it too.
 */
export const canAddCard = (type, heldCards, gender, sharedCard) => {
  if (type === CARD_TYPE.EMERGENCY) return true;
  if (type === CARD_TYPE.ANTENATAL) return String(gender || '').toLowerCase() === 'female';
  if (getDependantFirstCard(heldCards)) return false;
  return sharedCard === undefined || type === sharedCard;
};

/** The card a dependant is using now. It is their own choice, never the card the principal is using. */
export const activeCardOf = (dependant, guardian) => {
  const own = dependant?.cardType;
  if (own && own !== CARD_TYPE.PERSONAL) return own;
  return getDependantFirstCard(normalizeCardTypes(guardian?.cardTypes, guardian?.cardType)) || own || CARD_TYPE.PERSONAL;
};

export const SERVICE_CHARGE_CATEGORY = {
  LABORATORY:  "laboratory",
  ADMISSION : "admission",
  GENERAL : "general",
  PHARMACY : "pharmacy",
  RADIOLOGY : "radiology",
  CONSULTATION : "consultation",
  THERAPY : "therapy",
  SURGICAL : "surgical",
  EMERGENCY : "emergency",
  
}

export const SERVICE_CHARGE_CATEGORY_LABELS = {
  laboratory: "Laboratory",
  admission: "Admission",
  general: "General",
  pharmacy: "Pharmacy",
  radiology: "Radiology",
  consultation: "Consultation",
  therapy: "Therapy",
  surgical: "Surgical",
  emergency: "Emergency"
}



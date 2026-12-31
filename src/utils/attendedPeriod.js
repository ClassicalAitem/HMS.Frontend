// The Attended Today page can also show the whole week, Monday to Sunday.

/** The start and end of today, or of this week. The end itself is not included. */
export const periodRange = (period, now = new Date()) => {
  const [year, month, date] = [now.getFullYear(), now.getMonth(), now.getDate()];
  if (period !== 'week') {
    return { startAt: new Date(year, month, date), endAt: new Date(year, month, date + 1) };
  }
  const monday = date - ((now.getDay() + 6) % 7);
  return { startAt: new Date(year, month, monday), endAt: new Date(year, month, monday + 7) };
};

export const isInRange = (value, { startAt, endAt }) => {
  const at = new Date(value);
  return Boolean(value) && at >= startAt && at < endAt;
};

/** A dependant is counted as their own person, never as the main patient. */
export const personKey = ({ patientId, dependantId }) => (dependantId ? `dep-${dependantId}` : `pat-${patientId}`);

/** One row for each person on each day, with the latest visit of that day, newest first. */
export const visitsByPersonAndDay = (events) => {
  const rows = new Map();
  events.forEach((event) => {
    const id = `${personKey(event)}-${new Date(event.createdAt).toDateString()}`;
    const seen = rows.get(id);
    const sources = [...new Set([...(seen?.sources || []), event.source])];
    const latest = !seen || new Date(event.createdAt) > new Date(seen.createdAt) ? event : seen;
    rows.set(id, { ...latest, id, sources });
  });
  return [...rows.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

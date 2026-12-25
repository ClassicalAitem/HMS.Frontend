import { serverNow } from './serverClock.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// `npm run dev` only: open any page with ?festive=christmas or ?festive=new-year to see it early.
// The New Year one starts 15 seconds before midnight.
const PREVIEWS = { christmas: '2026-12-25T12:00:00Z', 'new-year': '2026-12-31T22:59:45Z' };
const asked = import.meta.env?.DEV ? new URLSearchParams(window.location.search).get('festive') : null;
export const isPreview = Boolean(PREVIEWS[asked]);
const previewShift = isPreview ? Date.parse(PREVIEWS[asked]) - Date.now() : 0;

export const festiveNow = () => (isPreview ? Date.now() + previewShift : serverNow());

/** Lagos is always one hour ahead of UTC, so this does not depend on the computer's time zone. */
const lagos = (now) => new Date(now + HOUR);

/** Christmas and Boxing Day, then the whole of 1 January. */
export const festiveSeason = (now) => {
  const day = lagos(now).toISOString().slice(5, 10);
  if (day === '12-25' || day === '12-26') return 'christmas';
  return day === '01-01' ? 'new-year' : null;
};

export const lagosYear = (now) => lagos(now).getUTCFullYear();

export const untilLagosMidnight = (now) => DAY - ((now + HOUR) % DAY);

/** 10 down to 1 in the last seconds of the year, otherwise null. */
export const newYearCountdown = (now) => {
  const seconds = Math.ceil(untilLagosMidnight(now) / 1000);
  return seconds <= 10 && lagos(now).toISOString().slice(5, 10) === '12-31' ? seconds : null;
};

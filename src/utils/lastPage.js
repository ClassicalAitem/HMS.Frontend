import workDraftAPI from '@/services/api/workDraftAPI';
import { isLoginPath } from './loginPath';
import { flushDrafts } from './draftKeeper';
import { isDashboardPath } from './shiftCountdown';

const KEY = 'last-page';
const WAIT_MS = 1500;
const LONGEST_WAIT_MS = 3000;
const LONGEST_PAGE = 1_000_000;

const signedIn = () => Boolean(localStorage.getItem('token'));
const isRemembered = (pathname) => pathname !== '/' && !isLoginPath(pathname) && !pathname.startsWith('/change-password');
const atMost = (ms, promise) => Promise.race([
  Promise.resolve(promise).catch(() => null),
  new Promise((resolve) => { setTimeout(() => resolve(null), ms); }),
]);

let page = null;
let sent = null;
let timer = null;

const send = async () => {
  clearTimeout(timer);
  timer = null;
  if (!page || !signedIn()) return;
  try {
    const data = JSON.stringify(page);
    if (data === sent) return;
    // Without its details a page could open for the wrong person, so it is all or nothing
    if (data.length > LONGEST_PAGE) await workDraftAPI.remove(KEY);
    else await workDraftAPI.save(KEY, data);
    sent = data;
  } catch {
    // The next page is tried again.
  }
};

const plan = () => {
  clearTimeout(timer);
  timer = setTimeout(send, WAIT_MS);
};

/** The page is kept on the server because its details can hold a patient's name. */
export const rememberPage = ({ pathname, search, state }) => {
  if (!isRemembered(pathname)) return;
  const { resumedView: _old, ...details } = state || {};
  page = { pathname, search, state: details, view: page?.pathname === pathname ? page.view : {} };
  plan();
};

/** Something open on the page, such as a tab, that should be open again after signing in. */
export const rememberOnPage = (pathname, name, value) => {
  if (page?.pathname !== pathname) page = { pathname, search: window.location.search, state: {}, view: {} };
  if (page.view[name] === value) return;
  page.view = { ...page.view, [name]: value };
  plan();
};

/** Before the app signs someone out by itself. Never holds the sign-out up for long. */
export const keepWork = () => atMost(LONGEST_WAIT_MS, Promise.all([flushDrafts(), send()]));

/** Signed out: the next person on this computer starts clean. */
export const resetPage = () => {
  clearTimeout(timer);
  timer = null;
  page = null;
  sent = null;
};

/** The person chose to log out, so next time they start from their dashboard. Typed work is kept. */
export const leaveByChoice = async () => {
  resetPage();
  await atMost(LONGEST_WAIT_MS, Promise.all([flushDrafts(), signedIn() ? workDraftAPI.remove(KEY) : null]));
};

const toTarget = (from) => ({ to: `${from.pathname}${from.search || ''}${from.hash || ''}`, state: from.state ?? null });

/** Where to go after signing in: the link they opened, else the page they were on, else the dashboard. */
export const pageAfterSignIn = async (from, dashboard) => {
  if (from?.pathname && !isDashboardPath(from.pathname)) return toTarget(from);
  const draft = await atMost(LONGEST_WAIT_MS, workDraftAPI.get(KEY));
  try {
    const last = draft && JSON.parse(draft.data);
    if (last && isRemembered(last.pathname)) {
      return { to: `${last.pathname}${last.search || ''}`, state: { ...last.state, resumedView: last.view } };
    }
  } catch {
    // The dashboard is opened.
  }
  return { to: dashboard, state: null };
};

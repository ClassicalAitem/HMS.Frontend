import { useEffect, useSyncExternalStore } from 'react';

/**
 * Tiny store shared by the sidebar, header and command palette.
 * Many pages render their own layout, so the sidebar remounts on navigation;
 * keeping this state outside React stops it resetting each time.
 */
const RAIL_KEY = 'hms-sidebar-collapsed';
const TEXT_KEY = 'hms-text-size';

export const TEXT_SIZES = [
  { id: 'small', label: 'Small', px: 15 },
  { id: 'normal', label: 'Normal', px: 16 },
  { id: 'large', label: 'Large', px: 18 },
];

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: the preference lasts for this page view only
  }
};

let state = {
  collapsed: read(RAIL_KEY) === '1',
  textSize: TEXT_SIZES.some((s) => s.id === read(TEXT_KEY)) ? read(TEXT_KEY) : 'normal',
  nav: [],
  unreadChats: 0,
};
const listeners = new Set();

const applyToDocument = () => {
  const root = document.documentElement;
  root.dataset.rail = state.collapsed ? 'collapsed' : 'open';
  root.style.fontSize = `${TEXT_SIZES.find((s) => s.id === state.textSize).px}px`;
};

const update = (patch) => {
  state = { ...state, ...patch };
  applyToDocument();
  listeners.forEach((listener) => listener());
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

applyToDocument();

export const useShell = (key) => useSyncExternalStore(subscribe, () => state[key]);

export const toggleRail = () => {
  write(RAIL_KEY, state.collapsed ? '0' : '1');
  update({ collapsed: !state.collapsed });
};

export const setTextSize = (textSize) => {
  write(TEXT_KEY, textSize);
  update({ textSize });
};

/** Chats with unread messages, for the header icon and the menu. */
export const setUnreadChats = (unreadChats) => {
  if (unreadChats !== state.unreadChats) update({ unreadChats });
};

/** Publishes the current role's menu so the header and palette can use it. */
export const usePublishNav = (items) => {
  const signature = items.map((i) => `${i.path}|${i.label}|${Boolean(i.active)}|${i.badge || 0}`).join('~');
  useEffect(() => {
    update({ nav: items });
    // The signature captures every field consumers read
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
};

export const openCommandPalette = () => window.dispatchEvent(new CustomEvent('open-command-palette'));
export const openLogoutPrompt = () => window.dispatchEvent(new CustomEvent('open-logout-prompt'));

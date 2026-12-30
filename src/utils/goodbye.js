const KEY = 'goodbye';
export const GOODBYE_EVENT = 'goodbye';

/** Call after someone chose to sign out. With `reloading`, it waits for the page that loads next. */
export const sayGoodbye = (name, { reloading = false } = {}) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ name: name || '' }));
    if (!reloading) window.dispatchEvent(new Event(GOODBYE_EVENT));
  } catch {
    // They are signed out all the same.
  }
};

/** The goodbye that is waiting to be shown, once. */
export const takeGoodbye = () => {
  try {
    const goodbye = JSON.parse(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
    return goodbye;
  } catch {
    return null;
  }
};

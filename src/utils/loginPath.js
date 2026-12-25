const KEY = 'login-page';
export const STAFF_LOGIN = '/login';
export const DEVELOPER_LOGIN = '/develop/login';

export const isLoginPath = (pathname) => pathname === STAFF_LOGIN || pathname === DEVELOPER_LOGIN;

/** Remembers which page this computer last signed in on, so signing out goes back to it. */
export const rememberLoginPath = (path) => {
  try {
    if (path === DEVELOPER_LOGIN) localStorage.setItem(KEY, path);
    else localStorage.removeItem(KEY);
  } catch {
    // The staff page is used.
  }
};

export const loginPath = () => {
  try {
    return localStorage.getItem(KEY) === DEVELOPER_LOGIN ? DEVELOPER_LOGIN : STAFF_LOGIN;
  } catch {
    return STAFF_LOGIN;
  }
};

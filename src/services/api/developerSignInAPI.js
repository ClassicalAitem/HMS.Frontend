import apiClient from './apiClient';

const send = async (method, path, body) => {
  const response = await apiClient[method](`/user/developer/${path}`, ...(body ? [body] : []), { skipErrorToast: true });
  return response.data.data;
};

export const developerSignInAPI = {
  login: (email, password) => send('post', 'login', { email, password }),
  loginWithCode: (ticket, code) => send('post', 'login/code', { ticket, code }),
  twoFactorStatus: () => send('get', 'two-factor'),
  startTwoFactor: (password) => send('post', 'two-factor/start', { password }),
  confirmTwoFactor: (code) => send('post', 'two-factor/confirm', { code }),
  turnOffTwoFactor: (password, code) => send('post', 'two-factor/off', { password, code }),
};

export default developerSignInAPI;

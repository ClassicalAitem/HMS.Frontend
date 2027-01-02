import axios from 'axios';
import { isLoginPath, loginPath } from '@/utils/loginPath';
import { askAboutDrugWarnings } from '@/utils/drugWarnings';
import toast from 'react-hot-toast';
import { config } from '../../config/env';
import { showErrorToast } from '../../utils/errorHandler';
import { makeRequestErrorClear } from '../../utils/clearError';
import { recordFailedRequest } from '../../utils/diagnostics';
import { broadcastActivity } from '../../utils/authSync';
import { serverNow, syncFromAnswer } from '../../utils/serverClock';

// Create axios instance
const apiClient = axios.create({
  baseURL: config.API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Loading a page: give up on a stuck request after 15 seconds and try once more.
const GET_TIMEOUT_MS = 15000;
const RETRY_TIMEOUT_MS = 30000;

// Several parts of a page often ask for the same thing at the same moment. Share that
// one request instead of sending it again. Nothing is kept once it has been answered.
const pendingGets = new Map();
const sendGet = apiClient.get.bind(apiClient);

apiClient.get = (url, options = {}) => {
  if (options.signal || options.responseType) return sendGet(url, options);

  const key = JSON.stringify([localStorage.getItem('token'), url, options]);
  const pending = pendingGets.get(key);
  if (pending) return pending;

  const attempt = async () => {
    try {
      return await sendGet(url, { timeout: GET_TIMEOUT_MS, ...options, willRetry: true });
    } catch (error) {
      if (error?.code !== 'ECONNABORTED') throw error;
      return sendGet(url, { ...options, timeout: RETRY_TIMEOUT_MS });
    }
  };
  const request = attempt().finally(() => {
    if (pendingGets.get(key) === request) pendingGets.delete(key);
  });
  pendingGets.set(key, request);
  return request;
};

// When the server says something changed, do not reuse a request sent before the change.
export const forgetSharedRequests = () => pendingGets.clear();

// After anything is saved, the next load must be a new request.
const forgetPendingGets = (requestConfig) => {
  if (String(requestConfig?.method || 'get').toLowerCase() !== 'get') pendingGets.clear();
};

// Request interceptor
apiClient.interceptors.request.use(
  (config) => {
    forgetPendingGets(config);
    config.sentAt = serverNow();

    // Requests a person causes keep the session alive. Automatic checks must not,
    // or an unattended computer would never be logged out.
    if (!config.background) {
      try {
        broadcastActivity();
      } catch {
        // Only the idle timer is affected.
      }
    }

    // Get token from localStorage
    const directToken = localStorage.getItem('token');
    const persistRoot = localStorage.getItem('persist:root');

    let token = directToken;

    // Fallback: try to get token from persist:root
    if (!token && persistRoot) {
      try {
        const parsedRoot = JSON.parse(persistRoot);
        const authToken = parsedRoot?.auth?.token;
        if (authToken) token = authToken.replace(/"/g, '');
      } catch {
        // malformed persist:root, skip
      }
    }

    if (token) {
      const cleanToken = token.replace(/^["']|["']$/g, '').trim();

      // Validate JWT format (should have 3 parts separated by dots)
      const jwtParts = cleanToken.split('.');
      if (jwtParts.length !== 3) {
        localStorage.removeItem('token');
      } else {
        config.headers.Authorization = `Bearer ${cleanToken}`;
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

let isRedirectingToLogin = false;

const handleExpiredSession = () => {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
    localStorage.removeItem('persist:root');
  } catch { /* storage may be off */ }

  if (!isRedirectingToLogin) {
    isRedirectingToLogin = true;
    toast.error('Your session has expired. Please log in again.', { id: 'session-expired' });
    if (!isLoginPath(window.location.pathname)) {
      setTimeout(() => {
        window.location.replace(loginPath());
      }, 300);
    } else {
      isRedirectingToLogin = false;
    }
  }
};

// Response interceptor
apiClient.interceptors.response.use(
  (response) => {
    forgetPendingGets(response.config);
    // A copy kept by the browser would carry an old time
    if (!/max-age=[1-9]/.test(response.headers?.['cache-control'] || '')) syncFromAnswer(response.headers?.date, response.config?.sentAt);
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    forgetPendingGets(originalRequest);
    syncFromAnswer(error.response?.headers?.date, originalRequest?.sentAt);

    // Timed out on the first try: it is tried again before anyone is told
    if (originalRequest?.willRetry && error.code === 'ECONNABORTED') {
      return Promise.reject(error);
    }

    // Record diagnostics for failed requests (e.g. 4xx, 5xx)
    try {
      recordFailedRequest({
        method: error.config?.method,
        url: error.config?.url,
        status: error.response?.status,
        statusText: error.response?.statusText,
        requestData: error.config?.data,
        responseData: error.response?.data,
      });
    } catch { /* storage may be off */ }

    if (error.response?.status === 401) {
      // Check if it's a genuine JWT expiration or invalid token error
      const errorMessage = String(error.response?.data?.message || error.response?.data?.error || '').toLowerCase();
      const isJwtExpired = errorMessage.includes('jwt expired') ||
                          errorMessage.includes('token expired') ||
                          errorMessage.includes('token has expired') ||
                          errorMessage.includes('jwt malformed') ||
                          errorMessage.includes('invalid token') ||
                          errorMessage.includes('no token provided');

      if (isJwtExpired) {
        handleExpiredSession();
        return Promise.reject(new Error('Session expired.'));
      }

      // For other 401 errors, try token refresh if available
      if (!originalRequest._retry) {
        originalRequest._retry = true;
        try {
          // Try to refresh token (if refresh endpoint is implemented)
          const refreshToken = localStorage.getItem('refreshToken') ||
                             JSON.parse(localStorage.getItem('persist:root') || '{}')?.auth?.refreshToken?.replace(/"/g, '');

          if (refreshToken) {
            const response = await axios.post(`${config.API_BASE_URL}/user/refresh`, { refreshToken });
            const { token: newToken, refreshToken: newRefreshToken } = response.data;

            // Update tokens in localStorage
            localStorage.setItem('token', newToken);
            localStorage.setItem('refreshToken', newRefreshToken);

            // Retry original request with new token
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return apiClient(originalRequest);
          }
        } catch (refreshError) {
          handleExpiredSession();
          return Promise.reject(refreshError);
        }
      }
    }

    // From here on, every screen that reads this error gets words staff understand
    makeRequestErrorClear(error);

    // The shift ended: the lock screen explains it once instead of an error for every request
    if (error.response?.data?.isShiftLocked) {
      window.dispatchEvent(new CustomEvent('shift-locked', { detail: error.response.data }));
      return Promise.reject(error);
    }

    // An allergy or drug clash: ask the prescriber, then send the same request again with the answer
    if (error.response?.data?.isDrugWarning) {
      const { warnings } = error.response.data;
      const reason = await askAboutDrugWarnings(warnings);
      if (reason) {
        const body = typeof originalRequest.data === 'string' ? JSON.parse(originalRequest.data) : originalRequest.data;
        return apiClient({
          ...originalRequest,
          data: { ...body, safetyOverride: { reason, keys: warnings.map((warning) => warning.key) } },
        });
      }
      error.response.data.error = 'Not saved. Change the medicine, then save again.';
    }

    if (!error.config?.skipErrorToast && error.response?.status !== 401) {
      showErrorToast(error);
    }

    return Promise.reject(error);
  }
);

// Many screens print a failed request to the browser console, which anyone at a shared computer can
// open. Once a request is finished nothing needs its sign-in token or what was typed, so they are taken out.
const forgetSecrets = (requestConfig) => {
  if (!requestConfig) return;
  delete requestConfig.headers?.Authorization;
  delete requestConfig.data;
};

apiClient.interceptors.response.use(
  (response) => {
    forgetSecrets(response.config);
    return response;
  },
  (error) => {
    forgetSecrets(error?.config);
    return Promise.reject(error);
  }
);

export default apiClient;

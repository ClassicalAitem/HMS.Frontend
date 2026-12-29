/**
 * Last check before anyone sees an error: whatever a screen tries to show, staff only ever
 * read plain words. Clear messages from the server pass through unchanged.
 */
export const GENERAL_MESSAGE = 'Something went wrong. Please try again.';
const NO_CONNECTION = 'No connection to the server. Check your internet, then try again.';

const TECHNICAL = [
  /\bundefined\b|\bnull\b|\bNaN\b|\[object \w+\]/,
  /cannot (?:read|set|destructure) propert|is not a function|is not iterable|is not defined|before initialization|circular structure|call stack/i,
  /E11000|\bER_[A-Z_]+|SQL syntax|QueryFailed|Unknown column|Duplicate entry|foreign key constraint|Mongo|ObjectId|Cast to \w+ failed|validation failed:|Path `/,
  /ECONN|ETIMEDOUT|ENOTFOUND|ERR_[A-Z_]+|status code \d{3}|^Network ?Error$|^Failed to fetch$|^timeout (?:of|exceeded)/i,
  /in JSON at position|Unexpected (?:token|end of)|is not valid JSON|<!DOCTYPE|<html/i,
  /^(?:operation failed|internal server error|error|server error)\.?$/i,
];

export const isTechnicalText = (text) => TECHNICAL.some((pattern) => pattern.test(text));

/** Cleans one message. "Failed to save: undefined" keeps the part that makes sense. */
export const clearText = (text, fallback = GENERAL_MESSAGE) => {
  const value = typeof text === 'string' ? text.trim() : '';
  if (!value) return fallback;
  if (/^Network ?Error$|^Failed to fetch$/i.test(value)) return NO_CONNECTION;
  if (!isTechnicalText(value)) return value;

  const start = value.split(/:\s/)[0].trim();
  const isUsable = start !== value && start.includes(' ') && !isTechnicalText(start);
  return isUsable ? `${start}. Please try again.` : fallback;
};

const BY_STATUS = {
  403: 'You do not have permission to do this.',
  404: 'This could not be found. Refresh the page and try again.',
  409: 'This has already been changed or added. Refresh the page and check.',
  413: 'This is too large to send. Use a smaller file and try again.',
  429: 'Too many tries. Wait a minute, then try again.',
  502: 'The system is restarting. Wait a minute, then try again.',
  503: 'The system is busy. Wait a minute, then try again.',
  504: 'The system is taking too long to answer. Wait a minute, then try again.',
};

const readBody = (data) => {
  if (!(data instanceof ArrayBuffer)) return data;
  try {
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    return null;
  }
};

const messageForFailedRequest = (error, serverText) => {
  const isLoading = String(error.config?.method || 'get').toLowerCase() === 'get';

  if (!error.response) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return isLoading
        ? 'This is taking too long to load. Check your internet, then try again.'
        : 'This is taking too long. Check whether it was saved before you try again.';
    }
    return NO_CONNECTION;
  }

  const byStatus = BY_STATUS[error.response.status] || (isLoading
    ? 'We could not load this. Refresh the page and try again.'
    : 'Something went wrong and this may not have been saved. Check the record, then try again.');
  return clearText(serverText, byStatus);
};

/**
 * Screens read a failed request in several ways (data.message, data.error, error.message).
 * This puts the same clear message in all of them.
 */
export const makeRequestErrorClear = (error) => {
  if (!error || typeof error !== 'object' || error.code === 'ERR_CANCELED') return error;

  const body = readBody(error.response?.data);
  const sent = body && typeof body === 'object' ? body.message ?? body.error : null;
  // Replies that carry details for the screen, such as the "change your default password" one
  if (sent && typeof sent === 'object') {
    error.message = messageForFailedRequest(error, sent.message);
    return error;
  }

  const message = messageForFailedRequest(error, sent);
  error.message = message;
  if (error.response) {
    error.response.data = body && typeof body === 'object' && !Array.isArray(body)
      ? { ...body, message, error: message }
      : { success: false, message, error: message };
  }
  return error;
};

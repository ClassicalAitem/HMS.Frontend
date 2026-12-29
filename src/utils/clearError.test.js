import assert from 'node:assert/strict';
import test from 'node:test';
import { clearText, GENERAL_MESSAGE, makeRequestErrorClear } from './clearError.js';

const failed = (status, data, method = 'post') =>
  Object.assign(new Error(`Request failed with status code ${status}`), { config: { method }, response: { status, data } });

test('technical text is never shown', () => {
  for (const text of [undefined, null, '', 'undefined', '[object Object]', 'Internal server error',
    "Cannot read properties of undefined (reading 'map')", 'Request failed with status code 500',
    'E11000 duplicate key error', '<!DOCTYPE html><html></html>']) {
    assert.equal(clearText(text), GENERAL_MESSAGE, String(text));
  }
  assert.match(clearText('Network Error'), /Check your internet/);
});

test('clear messages are not changed, and the clear half of a mixed one is kept', () => {
  assert.equal(clearText('This bed is taken. Choose another bed.'), 'This bed is taken. Choose another bed.');
  assert.equal(clearText('Therapy: 24-hour charge is due.'), 'Therapy: 24-hour charge is due.');
  assert.equal(clearText('Failed to delete prescription: undefined'), 'Failed to delete prescription. Please try again.');
});

test('every place a screen reads gets the same clear message', () => {
  const error = makeRequestErrorClear(failed(400, { success: false, message: 'Enter the amount' }));
  assert.equal(error.message, 'Enter the amount');
  assert.equal(error.response.data.message, 'Enter the amount');
  assert.equal(error.response.data.error, 'Enter the amount');
});

test('a failure with no usable message is explained by what happened', () => {
  assert.match(makeRequestErrorClear(failed(502, '<html>Bad Gateway</html>')).response.data.message, /restarting/);
  assert.match(makeRequestErrorClear(failed(500, { message: 'x is not defined' })).message, /may not have been saved/);
  assert.match(makeRequestErrorClear(failed(500, null, 'get')).message, /could not load/);
  const slow = Object.assign(new Error('timeout of 30000ms exceeded'), { code: 'ECONNABORTED', config: { method: 'post' } });
  assert.match(makeRequestErrorClear(slow).message, /Check whether it was saved/);
  assert.match(makeRequestErrorClear(new Error('Network Error')).message, /internet/);
});

test('details meant for the screen and cancelled requests are left alone', () => {
  const details = { message: { message: 'Please change your default password', data: '7' } };
  assert.deepEqual(makeRequestErrorClear(failed(403, details)).response.data, details);
  const cancelled = Object.assign(new Error('canceled'), { code: 'ERR_CANCELED' });
  assert.equal(makeRequestErrorClear(cancelled).message, 'canceled');
});

test('an error inside a file download is read', () => {
  const data = new TextEncoder().encode(JSON.stringify({ message: 'File not found' })).buffer;
  assert.equal(makeRequestErrorClear(failed(404, data, 'get')).message, 'File not found');
});

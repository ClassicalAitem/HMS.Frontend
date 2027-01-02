import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { syncFromAnswer, isTokenExpired, lagosToday, serverNow, syncFromNewToken, syncServerClock } from './serverClock.js';

const DAY = 86_400_000;
const token = (body) => `x.${Buffer.from(JSON.stringify(body)).toString('base64url')}.y`;
const seconds = (ms) => Math.floor(ms / 1000);

test('never signs anyone out by the computer clock alone', () => {
  assert.equal(isTokenExpired(token({ exp: 1 })), false);
});

test('a computer three days wrong still gets the server time, even if its clock is changed later', () => {
  const realNow = Date.now;
  const server = realNow();
  try {
    for (const wrong of [3 * DAY, -400 * DAY]) {
      Date.now = () => realNow() + wrong;
      syncServerClock(new Date(server).toISOString());
      assert.ok(Math.abs(serverNow() - server) < 1000);
      Date.now = () => realNow() - wrong;
      assert.ok(Math.abs(serverNow() - server) < 1000);
    }
  } finally {
    Date.now = realNow;
  }
});

test('a fresh sign-in is not treated as expired on a computer that is far ahead', () => {
  const realNow = Date.now;
  const server = realNow();
  const fresh = token({ iat: seconds(server), exp: seconds(server + DAY) });
  try {
    Date.now = () => realNow() + 30 * DAY;
    syncFromNewToken(fresh);
    assert.equal(isTokenExpired(fresh), false);
    assert.equal(isTokenExpired(token({ exp: seconds(server) - 60 })), true);
  } finally {
    Date.now = realNow;
  }
});

test('today is the Lagos day, which starts an hour before midnight UTC', () => {
  syncServerClock('2026-12-31T23:30:00Z');
  assert.deepEqual([lagosToday().getFullYear(), lagosToday().getMonth(), lagosToday().getDate()], [2027, 0, 1]);
  syncServerClock('2026-12-31T22:30:00Z');
  assert.equal(lagosToday().getDate(), 31);
});

test('the time in an answer sets the clock only when the clock is wrong', () => {
  syncServerClock('2027-01-02T09:00:00Z');
  const sentAt = serverNow();
  syncFromAnswer('Sat, 02 Jan 2027 09:00:01 GMT', sentAt);
  assert.ok(Math.abs(serverNow() - sentAt) < 1000, 'a slow answer changes nothing');
  syncFromAnswer('Sat, 02 Jan 2027 17:00:00 GMT', sentAt);
  assert.ok(Math.abs(serverNow() - Date.UTC(2027, 0, 2, 17)) < 1000, 'a computer that slept is put right');
  syncFromAnswer(undefined, sentAt);
  assert.ok(Math.abs(serverNow() - Date.UTC(2027, 0, 2, 17)) < 1000);
});

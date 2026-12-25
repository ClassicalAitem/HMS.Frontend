import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRotaFile, rotaSheets } from './rotaExport.js';

const days = ['2026-12-25', '2026-12-26', '2026-12-27'];
const shift = (kind, start, end) => ({ shift: kind, startsAt: start, endsAt: end });
const rota = {
  'a:2026-12-25': shift('morning', '2026-12-25T07:00:00Z', '2026-12-26T07:00:00Z'),
  'a:2026-12-26': shift('off', '2026-12-25T23:00:00Z', '2026-12-26T23:00:00Z'),
  'b:2026-12-25': shift('night', '2026-12-25T18:30:00Z', '2026-12-26T06:00:00Z'),
  'b:2026-12-27': shift('morning', null, null),
};
const data = {
  people: [{ id: 'a', name: 'ada obi', role: 'Cashier' }, { id: 'b', name: '=1+1 <b> & "co"', role: 'Nurse' }],
  days,
  entryFor: (id, day) => rota[`${id}:${day}`],
  isOnLeave: (id, day) => id === 'b' && day === '2026-12-26',
  holidayName: (day) => (day === '2026-12-25' ? 'Christmas' : ''),
};

test('the grid shows Lagos times, leave, 24 hour shifts and totals', () => {
  const [grid] = rotaSheets(data);
  assert.equal(grid.rows[0][2], 'Fri 25 Dec\nChristmas');
  assert.deepEqual(grid.rows[1], ['Ada Obi', 'Cashier', '24 hours\n08:00 to 08:00', 'Off', '', 0, 0, 0, 1, 1, 0, 24]);
  assert.deepEqual(grid.rows[2].slice(2), ['Night\n19:30 to 07:00', 'On leave', 'Morning', 1, 0, 1, 0, 0, 1, 11.5]);
});

test('the list has one row for each shift, by date', () => {
  const [, list] = rotaSheets(data);
  assert.equal(list.rows.length, 6);
  const dates = list.rows.slice(1).map((row) => row[0].day);
  assert.deepEqual(dates, [...dates].sort((x, y) => x - y));
});

test('names are escaped and stay text, never a formula', () => {
  const text = new TextDecoder().decode(buildRotaFile(data));
  assert.ok(text.startsWith('PK'));
  assert.ok(text.includes('=1+1 &lt;B&gt; &amp; &quot;co&quot;') || text.includes('=1+1 &lt;b&gt; &amp; &quot;co&quot;'));
  assert.ok(!text.includes('<f>'));
});

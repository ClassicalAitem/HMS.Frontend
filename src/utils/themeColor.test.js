import test from 'node:test';
import assert from 'node:assert/strict';
import { contrast, deriveCustomTheme } from './themeColor.js';

const steps = ['00', '33', '66', '99', 'cc', 'ff'];
const colors = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)));
const lowest = (theme) => Math.min(contrast(theme.baseContent, theme.base100), contrast(theme.baseContent, theme.base200));

test('automatic text can be read on every background', () => {
  for (const color of colors) assert.ok(lowest(deriveCustomTheme(color)) >= 4.5, `${color} ${lowest(deriveCustomTheme(color))}`);
});

test('green, red and other colored text can be read on every background', () => {
  for (const color of colors) {
    const theme = deriveCustomTheme(color);
    for (const [name, text] of Object.entries(theme.meaning)) assert.ok(lowest({ ...theme, baseContent: text }) >= 4.5, `${name} on ${color}`);
  }
  assert.equal(deriveCustomTheme('#ffffff').meaning.error, '#c9303a');
});

test('a picked text color is never less readable than it can be', () => {
  for (const page of colors) {
    const best = lowest(deriveCustomTheme(page));
    for (const text of ['#ff0000', '#00ff00', '#808080', page]) {
      assert.ok(lowest(deriveCustomTheme(page, text)) >= Math.min(4.5, best), `${text} on ${page}`);
    }
  }
});

test('a readable pick is kept exactly, and a bad one is ignored', () => {
  const theme = deriveCustomTheme('#ffffff', '#1E3A8A');
  assert.equal(theme.baseContent, '#1e3a8a');
  assert.equal(theme.textAdjusted, false);
  assert.equal(deriveCustomTheme('#ffffff', '#eeeeee').textAdjusted, true);
  assert.equal(deriveCustomTheme('#ffffff', 'blue-ish').baseContent, '#111827');
  assert.equal(deriveCustomTheme('nope'), null);
});

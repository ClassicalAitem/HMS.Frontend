import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewBuild, mainFileOf } from './appVersion.js';

test('reads the main file of a build', () => {
  assert.equal(mainFileOf('<script type="module" src="/assets/index-Crks07ld.js"></script>'), '/assets/index-Crks07ld.js');
  assert.equal(mainFileOf('<h1>502 Bad Gateway</h1>'), '');
});

test('reloads once for a new build, and never in a loop', () => {
  assert.equal(isNewBuild('/a.js', '/b.js', null), true);
  assert.equal(isNewBuild('/a.js', '/a.js', null), false);
  assert.equal(isNewBuild('/a.js', '/b.js', '/b.js'), false);
  assert.equal(isNewBuild('/a.js', '', null), false);
  assert.equal(isNewBuild('', '/b.js', null), false);
});

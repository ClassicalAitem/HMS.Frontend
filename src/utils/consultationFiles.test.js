import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_TOTAL_BYTES, fitConsultationFiles, nameFromHeader } from './consultationFiles.js';

const file = (name, type, size) => ({ name, type, size });
const shrinkTo = async (picture, maxBytes) => ({ ...picture, size: Math.min(picture.size, Math.floor(maxBytes)) });
const total = (files) => files.reduce((sum, { size }) => sum + size, 0);

test('files that fit are sent untouched, whatever their type', async () => {
  const files = [file('a.pdf', 'application/pdf', 1000), file('b.xyz', '', 1000), file('c.png', 'image/png', 1000)];
  assert.equal(await fitConsultationFiles(files, shrinkTo), files);
});

test('large pictures are made smaller, other files are not, and the order stays', async () => {
  const files = [file('big.jpg', 'image/jpeg', 6e6), file('letter.pdf', 'application/pdf', 300000), file('small.png', 'image/png', 50000), file('big2.jpg', 'image/jpeg', 5e6)];
  const ready = await fitConsultationFiles(files, shrinkTo);
  assert.deepEqual(ready.map((f) => f.name), files.map((f) => f.name));
  assert.equal(ready[1].size, 300000);
  assert.equal(ready[2].size, 50000);
  assert.ok(total(ready) <= MAX_TOTAL_BYTES);
});

test('what cannot fit is refused in plain words', async () => {
  await assert.rejects(fitConsultationFiles([file('big.pdf', 'application/pdf', 2e6)], shrinkTo), /900KB/);
  await assert.rejects(fitConsultationFiles([file('odd.heic', 'image/heic', 2e6)], async (f) => f), /too large/);
  await assert.rejects(fitConsultationFiles([file('none.pdf', 'application/pdf', 0)], shrinkTo), /empty/);
  await assert.rejects(fitConsultationFiles(Array(6).fill(file('a.txt', 'text/plain', 1)), shrinkTo), /up to 5/);
});

test('the name is read from every form the server sends', () => {
  assert.equal(nameFromHeader('inline; filename="my letter.pdf"', 'x'), 'my letter.pdf');
  assert.equal(nameFromHeader("attachment; filename=\"r?sum?.pdf\"; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf", 'x'), 'résumé.pdf');
  assert.equal(nameFromHeader('attachment; filename=scan.zip', 'x'), 'scan.zip');
  assert.equal(nameFromHeader(undefined, 'File 1'), 'File 1');
});

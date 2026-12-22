import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { gallons } = createRequire(import.meta.url)('../../hot-tub-calculator/gallons.js');

test('gallons match hand worked sizes, to the nearest 5', () => {
  assert.equal(gallons('fill', { bucket: 5, seconds: 40, minutes: 50 }), 375); // the page's example
  assert.equal(gallons('rect', { length: 84, width: 84, depth: 36 }), 1100); // the page's box
  assert.equal(gallons('round', { across: 72, depth: 30 }), 530);
  assert.equal(gallons('octagon', { across: 72, depth: 30 }), 560);
});
test('no answer while a number is missing, zero or negative', () => {
  assert.equal(gallons('fill', { bucket: 5, seconds: 0, minutes: 50 }), null);
  assert.equal(gallons('fill', { bucket: 5, seconds: NaN, minutes: 50 }), null);
  assert.equal(gallons('round', { across: -72, depth: 30 }), null);
});

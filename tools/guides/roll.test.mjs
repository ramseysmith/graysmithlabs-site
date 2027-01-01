import test from 'node:test';
import assert from 'node:assert/strict';
import { roll, rollText } from './roll.mjs';

test('weekdays and the year move, other months stay', () => {
  assert.equal(rollText('Festivus, Wednesday, December 23, December 2026', 12, 2027), 'Festivus, Thursday, December 23, December 2027');
  assert.equal(rollText('Friday, January 1', 12, 2027), 'Friday, January 1');
});

test('lines a person must read are listed', () => {
  const { guide, looks } = roll({ title: 'December 2026', list: ['Hanukkah begins Friday, December 4', 'Pie', 'Computer Day, Tuesday, December 7. A good Monday for it.'] }, 12, 2027, '2027-01-01');
  assert.equal(guide.updated, '2027-01-01');
  assert.equal(looks.length, 2);
});

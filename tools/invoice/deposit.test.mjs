// Deposit line on the estimate generator. Runs the real invoice.js against a tiny fake page.
//   node --test tools/invoice/deposit.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../../invoice-generator/invoice.js', import.meta.url), 'utf8');

function render(saved, kind = 'estimate') {
  const el = () => ({ innerHTML: '', textContent: '', value: '', addEventListener() {}, querySelectorAll: () => [], appendChild() {} });
  const nodes = {};
  const get = (id) => (nodes[id] ||= el());
  get('ig-form').elements = {};
  const state = { currency: 'USD', date: '2026-12-21', due: '2027-01-20', tax: '', items: [{ d: 'Paint', q: '1', r: '100' }], ...saved };
  vm.runInNewContext(code, {
    window: { IG_DOC: { kind } },
    document: { getElementById: get, createElement: el },
    localStorage: { getItem: () => JSON.stringify(state), setItem() {} },
    Intl,
  });
  const html = get('ig-sheet').innerHTML;
  const row = (label) => (html.match(new RegExp(`<td>${label}</td><td>([^<]*)</td>`)) || [])[1];
  return { html, note: get('ig-dep-note').textContent, due: row('Deposit due'), balance: row('Balance') };
}
const pick = ({ due, balance }) => [due, balance];

test('percent of the total', () => {
  assert.deepEqual(pick(render({ deposit: '25', depType: 'percent' })), ['$25.00', '$75.00']);
  assert.deepEqual(pick(render({ deposit: '25%' })), ['$25.00', '$75.00']);
});
test('rounds to the cent and the two rows add up', () => {
  const items = [{ d: 'x', q: '1', r: '10.05' }];
  assert.deepEqual(pick(render({ items, deposit: '10' })), ['$1.01', '$9.04']);
  assert.deepEqual(pick(render({ deposit: '33.33' })), ['$33.33', '$66.67']);
});
test('percent is worked out after tax', () => {
  assert.deepEqual(pick(render({ tax: '8.25', deposit: '50' })), ['$54.13', '$54.12']);
});
test('amount', () => {
  assert.deepEqual(pick(render({ deposit: '$40', depType: 'amount' })), ['$40.00', '$60.00']);
});
test('blank, zero, negative and junk print exactly what no deposit prints', () => {
  const plain = render({}).html;
  assert.ok(!plain.includes('Deposit') && !plain.includes('Balance'));
  for (const deposit of ['', '0', '-20', 'abc']) {
    for (const depType of ['percent', 'amount']) assert.equal(render({ deposit, depType }).html, plain, `${deposit} ${depType}`);
  }
});
test('no deposit rows on an empty estimate', () => {
  assert.equal(render({ items: [{ d: '', q: '1', r: '' }], deposit: '50', depType: 'amount' }).due, undefined);
});
test('more than the total is capped, balance never negative, and the form says so', () => {
  for (const s of [{ deposit: '150' }, { deposit: '500', depType: 'amount' }]) {
    const r = render(s);
    assert.deepEqual(pick(r), ['$100.00', '$0.00']);
    assert.match(r.note, /more than the total/);
  }
  assert.equal(render({ deposit: '100' }).note, '');
});
test('only the estimate shows a deposit', () => {
  for (const kind of ['invoice', 'receipt', 'workorder']) assert.ok(!render({ deposit: '50' }, kind).html.includes('Deposit due'), kind);
});
test('a rate typed with a minus sign comes off the total (deposit already paid)', () => {
  const total = (html) => (html.match(/<tr class="g"><td>[^<]*<\/td><td>([^<]*)<\/td>/) || [])[1];
  for (const r of ['-600', '\u2212600', '-$600.00', '$-600']) {
    const items = [{ d: 'Porch', q: '1', r: '1200' }, { d: 'Less deposit paid', q: '1', r }];
    assert.equal(total(render({ items }, 'invoice').html), '$600.00', r);
  }
  assert.equal(total(render({ items: [{ d: 'Porch', q: '1', r: '1,200' }] }, 'invoice').html), '$1,200.00');
});

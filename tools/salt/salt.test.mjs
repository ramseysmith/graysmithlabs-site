import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { calc, G_PER_LB } = createRequire(import.meta.url)('../../hot-tub-salt-calculator/salt.js');

test('FreshWater maker dose: 660 g for 380 L is about 1,737 ppm', () => {
  const r = calc({ system: 'freshwater', unit: 'L', volume: 380, ppmNow: 0, target: 1737 });
  assert.equal(r.action, 'add');
  assert.ok(Math.abs(r.grams - 660) < 1, `got ${r.grams}`);
  const ppm = (660 / 380) * 1000;
  assert.ok(Math.abs(ppm - 1737) < 1);
});
test('Gecko maker dose: 1.2 lb per 100 gal is about 1,440 ppm sodium bromide', () => {
  const r = calc({ system: 'gecko', unit: 'gal', volume: 100, ppmNow: 0 });
  assert.equal(r.action, 'add');
  assert.ok(Math.abs(r.pounds - 1.2) < 0.02, `got ${r.pounds}`);
  assert.equal(r.system.salt, 'sodium bromide');
});
test('purity raises the amount', () => {
  const a = calc({ system: 'freshwater', unit: 'L', volume: 400, ppmNow: 0 });
  const b = calc({ system: 'freshwater', unit: 'L', volume: 400, ppmNow: 0, purity: 0.5 });
  assert.ok(Math.abs(b.grams - 2 * a.grams) < 1e-6);
});
test('too high drains a fraction, in range does nothing', () => {
  const r = calc({ system: 'freshwater', unit: 'L', volume: 400, ppmNow: 2500 });
  assert.equal(r.action, 'drain');
  assert.ok(Math.abs(r.drainLiters - 400 * (1 - 1750 / 2500)) < 1e-6);
  assert.equal(calc({ system: 'ace', unit: 'L', volume: 400, ppmNow: 1000 }).action, 'ok');
  assert.equal(calc({ system: 'ace', unit: 'L', volume: 400, ppmNow: 1500 }).action, 'ok');
});

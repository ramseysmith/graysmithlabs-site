/* Hot tub salt calculator math. One pure function, tested by tools/salt/salt.test.mjs.
   Ranges come from the makers' own owner's manuals (HQ docs/research/tubtender-salt-and-water-age.md). */
(function (root) {
  var L_PER_GAL = 3.785411784;
  var G_PER_LB = 453.59237;
  // min, max, target in ppm. kind: what the cell makes. Sodium chloride and sodium bromide are kept apart.
  var SYSTEMS = {
    freshwater: { label: 'FreshWater (Hot Spring, Caldera)', salt: 'sodium chloride', makes: 'chlorine', min: 1500, max: 2000, target: 1750 },
    ace: { label: 'ACE (older Hot Spring)', salt: 'sodium chloride', makes: 'chlorine', min: 750, max: 1500, target: 1000 },
    gecko: { label: 'Gecko in.clear', salt: 'sodium bromide', makes: 'bromine', min: 1400, max: 1500, target: 1440 },
    kit: { label: 'Drop in kit (for example KT1012)', salt: 'sodium chloride', makes: 'chlorine', min: 2000, max: 3000, target: 2500 }
  };
  function calc(o) {
    var s = SYSTEMS[o.system];
    if (!s) throw new Error('Unknown system');
    var liters = o.unit === 'gal' ? o.volume * L_PER_GAL : o.volume;
    var now = Number(o.ppmNow) || 0;
    var target = o.target != null ? o.target : s.target;
    var purity = o.purity || 1;
    var out = { liters: liters, target: target, system: s, ppmNow: now };
    if (now > s.max) {
      // Fresh water carries almost no salt, so draining a fraction f leaves now * (1 - f) after the refill.
      var f = 1 - target / now;
      out.action = 'drain';
      out.drainFraction = f;
      out.drainLiters = f * liters;
      out.drainGallons = out.drainLiters / L_PER_GAL;
    } else if (now < target && now < s.min) {
      out.action = 'add';
      out.ppmToAdd = target - now;
      out.grams = out.ppmToAdd * liters / 1000 / purity;
      out.pounds = out.grams / G_PER_LB;
    } else {
      out.action = 'ok';
    }
    return out;
  }
  var api = { calc: calc, SYSTEMS: SYSTEMS, L_PER_GAL: L_PER_GAL, G_PER_LB: G_PER_LB };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SaltCalc = api;
})(typeof window !== 'undefined' ? window : globalThis);

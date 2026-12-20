(function () {
  var S = window.SaltCalc, $ = function (id) { return document.getElementById(id); };
  var form = $('salt-form'), out = $('salt-result'), sys = $('salt-system');
  if (!S || !form) return;
  Object.keys(S.SYSTEMS).forEach(function (k) {
    var o = document.createElement('option'); o.value = k; o.textContent = S.SYSTEMS[k].label; sys.appendChild(o);
  });
  function note() {
    var s = S.SYSTEMS[sys.value];
    $('salt-sysnote').textContent = 'Uses ' + s.salt + ' and makes ' + s.makes + '. Range ' + s.min.toLocaleString('en-US') + ' to ' + s.max.toLocaleString('en-US') + ' ppm.';
  }
  sys.addEventListener('change', note); note();
  var n0 = function (v) { return Math.round(v).toLocaleString('en-US'); };
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var r = S.calc({ system: sys.value, unit: $('salt-unit').value, volume: parseFloat($('salt-vol').value), ppmNow: parseFloat($('salt-now').value) || 0, purity: (parseFloat($('salt-purity').value) || 100) / 100 });
    var html;
    if (!(r.liters > 0)) html = '<p>Enter your tub size.</p>';
    else if (r.action === 'add') html = '<h2>Add ' + n0(r.grams) + ' g of ' + r.system.salt + '</h2><p>That is ' + r.pounds.toFixed(2) + ' lb, to go from ' + n0(r.ppmNow) + ' to about ' + n0(r.target) + ' ppm in ' + n0(r.liters) + ' liters. Add it in two or three parts with the pump running, then retest.</p>';
    else if (r.action === 'drain') html = '<h2>Drain about ' + n0(r.drainLiters) + ' liters (' + n0(r.drainGallons) + ' gallons)</h2><p>That is ' + n0(r.drainFraction * 100) + ' percent of the tub. Refill with fresh water to bring ' + n0(r.ppmNow) + ' ppm down to about ' + n0(r.target) + ' ppm, then retest.</p>';
    else html = '<h2>Your salt is in range</h2><p>' + n0(r.ppmNow) + ' ppm sits inside the ' + n0(r.system.min) + ' to ' + n0(r.system.max) + ' ppm range for this system. Nothing to add.</p>';
    out.innerHTML = html; out.hidden = false;
  });
})();

// Hot tub service dose sheet. Every amount comes from TubEngine
// (../hot-tub-calculator/engine.js, TubTender's own chemistry engine) with the
// same default products as the calculator page. Typed names and readings stay in
// this browser; the counts below never carry them.
(() => {
  const E = window.TubEngine;
  const $ = (id) => document.getElementById(id);
  if (!$('tubs')) return;

  // Counting: the visit, first table use, the team button and the email, once per tab.
  function count(event) {
    try {
      if (!/(^|\.)graysmithlabs\.com$/.test(location.hostname) || navigator.webdriver) return;
      if (sessionStorage.getItem(event)) return;
      sessionStorage.setItem(event, '1');
      let id = sessionStorage.getItem('gl_tech_id');
      if (!id) { id = 'web-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); sessionStorage.setItem('gl_tech_id', id); }
      const props = { page: location.pathname, $process_person_profile: false };
      if (/[?&]utm_source=gltest(&|$)/.test(location.search)) props.test = true;
      fetch('https://us.i.posthog.com/i/v0/e/', { method: 'POST', keepalive: true, body: JSON.stringify({
        api_key: 'phc_vMLLD6ip4tqbFEKexKPgbqgaG45ScfsZcBfvfULsNC8L', event, distinct_id: id, properties: props
      }) }).catch(() => {});
    } catch (e) {}
  }
  count('web_tech_visit');
  $('team-tap').addEventListener('click', () => {
    count('web_tech_team_tap');
    $('team-more').hidden = false;
    $('team-tap').setAttribute('aria-expanded', 'true');
  });
  $('team-mail').addEventListener('click', () => count('web_tech_email_open'));

  if (!E) { $('out').innerHTML = '<p class="hts-error">The dose engine did not load. Reload the page.</p>'; return; }

  const KEY = 'gl_tech_tubs';
  const ROLES = ['sanitizer', 'phDown', 'phUp', 'alkalinityUp', 'calciumUp'];
  const FIELDS = [
    ['sanitizerPpm', 'Sanitizer (ppm)', 0, 50, 0.5],
    ['ph', 'pH', 6, 9, 0.1],
    ['taPpm', 'Alkalinity (ppm)', 0, 400, 10],
    ['chPpm', 'Calcium (ppm)', 0, 1500, 10],
    ['cyaPpm', 'Stabilizer CYA (ppm)', 0, 400, 10],
    ['tempF', 'Water (°F)', 50, 115, 1],
  ];
  const AIM = {
    sanitizerPpm: { chlorine: '3 to 10 ppm', bromine: '4 to 8 ppm' },
    ph: '7.2 to 7.8', taPpm: '80 to 120 ppm', chPpm: '150 to 400 ppm', cyaPpm: 'Under 50 ppm', tempF: 'No hotter than 104°F',
  };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const blank = () => ({ name: '', gallons: '', sanitizer: 'bromine' });
  // Invented readings for the example. Always labeled as example data on screen and on paper.
  const EXAMPLE = [
    { name: 'Example tub A', gallons: '400', sanitizer: 'bromine', sanitizerPpm: '2', ph: '7.8', taPpm: '80', chPpm: '100' },
    { name: 'Example tub B', gallons: '350', sanitizer: 'chlorine', sanitizerPpm: '1', ph: '7.2', taPpm: '40', chPpm: '250' },
    { name: 'Example tub C', gallons: '500', sanitizer: 'bromine', sanitizerPpm: '6', ph: '7.5', taPpm: '80', chPpm: '250' },
  ];
  const fresh = () => ({ tubs: [blank(), blank(), blank()], products: {}, example: false, by: '', date: today(), note: '' });
  let state = fresh();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.tubs) && saved.tubs.length) state = Object.assign(state, saved, { date: today() });
  } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

  // Products: one shelf for the whole route, a sanitizer for each kind of tub.
  const PRODUCTS = [
    ['bromine', 'sanitizer', 'Shock for bromine tubs'],
    ['chlorine', 'sanitizer', 'Sanitizer for chlorine tubs'],
  ].concat(ROLES.slice(1).map((r) => ['all', r, E.roleLabel(r, 'bromine')]));
  const defaultKind = (scope, role) => (role === 'sanitizer' && scope === 'chlorine' ? 'liquid_chlorine' : E.ROLE_KINDS[role][0]);
  function product(scope, role) {
    const kept = state.products[scope + '.' + role] || {};
    const kind = E.ROLE_KINDS[role].includes(kept.kind) ? kept.kind : defaultKind(scope, role);
    const base = E.DEFAULT_PRODUCTS[kind];
    const pct = Number(kept.pct);
    return Object.assign({}, base, { strengthPct: pct > 0 && pct <= 100 ? pct : base.strengthPct });
  }
  const shelf = (san) => Object.fromEntries(ROLES.map((r) => [r, product(r === 'sanitizer' ? san : 'all', r)]));

  function renderProducts() {
    $('products').innerHTML = PRODUCTS.map(([scope, role, label]) => {
      const p = product(scope, role);
      return `<div class="hts-field" data-product="${scope}.${role}"><span>${esc(label)}</span>
        <select aria-label="${esc(label)} product">${E.ROLE_KINDS[role].map((k) => `<option value="${k}"${k === p.kind ? ' selected' : ''}>${esc(E.DEFAULT_PRODUCTS[k].name)}</option>`).join('')}</select>
        <label class="hts-pct"><input type="number" min="1" max="100" step="0.1" inputmode="decimal" value="${p.strengthPct}" aria-label="${esc(label)} strength in percent"> % on the label</label></div>`;
    }).join('');
  }
  $('products').addEventListener('input', (e) => {
    const row = e.target.closest('[data-product]');
    const sel = row.querySelector('select');
    const pct = row.querySelector('input');
    if (e.target === sel) pct.value = E.DEFAULT_PRODUCTS[sel.value].strengthPct;
    state.products[row.dataset.product] = { kind: sel.value, pct: pct.value };
    save();
    render();
  });

  function renderTubs() {
    $('tubs').innerHTML = state.tubs.map((t, i) => `<fieldset class="hts-tub" data-i="${i}">
      <legend>Tub ${i + 1}</legend>
      <div class="hts-grid">
        <label class="hts-field hts-wide">Name or address<input data-k="name" maxlength="60" autocomplete="off" value="${esc(t.name || '')}"></label>
        <label class="hts-field">Gallons<input data-k="gallons" type="number" inputmode="numeric" min="50" max="3000" value="${esc(t.gallons || '')}"></label>
        <label class="hts-field">Sanitizer<select data-k="sanitizer"><option value="bromine">Bromine</option><option value="chlorine"${t.sanitizer === 'chlorine' ? ' selected' : ''}>Chlorine</option></select></label>
        ${FIELDS.map(([k, label, min, max, step]) => `<label class="hts-field"${k === 'cyaPpm' && t.sanitizer !== 'chlorine' ? ' hidden' : ''}>${label}<input data-k="${k}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${esc(t[k] ?? '')}"></label>`).join('')}
      </div>
      <button class="hts-link" type="button" data-remove="${i}">Remove this tub</button>
    </fieldset>`).join('');
  }
  $('tubs').addEventListener('input', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    const card = e.target.closest('[data-i]');
    state.tubs[card.dataset.i][k] = e.target.value;
    if (k === 'sanitizer') { renderTubs(); }
    save();
    render();
  });
  $('tubs').addEventListener('click', (e) => {
    const i = e.target.dataset.remove;
    if (i === undefined) return;
    state.tubs.splice(Number(i), 1);
    if (!state.tubs.length) { state.tubs = [blank()]; state.example = false; }
    save(); renderTubs(); render();
  });
  $('add').addEventListener('click', () => {
    state.tubs.push(blank()); save(); renderTubs(); render();
    $('tubs').lastElementChild.querySelector('input').focus();
  });
  $('example').addEventListener('click', () => {
    const typed = !state.example && state.tubs.some((t) => t.name || t.gallons || FIELDS.some(([k]) => t[k]));
    if (typed && !confirm('Replace your tubs with the example?')) return;
    state.tubs = EXAMPLE.map((t) => Object.assign({}, t));
    state.example = true;
    save(); renderTubs(); render();
  });
  $('clear').addEventListener('click', () => {
    if (!confirm('Erase every tub and report note saved in this browser?')) return;
    state = fresh();
    try { localStorage.removeItem(KEY); } catch (e) {}
    syncReportInputs(); renderProducts(); renderTubs(); render();
  });

  // One tub to a result: the engine's plan, or why there is none.
  function work(t, i) {
    const label = (t.name || '').trim() || `Tub ${i + 1}`;
    const reading = {};
    const bad = [];
    FIELDS.forEach(([k, name, min, max]) => {
      if (t[k] === undefined || t[k] === '' || (k === 'cyaPpm' && t.sanitizer !== 'chlorine')) return;
      const v = Number(t[k]);
      if (!Number.isFinite(v) || v < min || v > max) bad.push(`${name} should be ${min} to ${max}`);
      else reading[k] = v;
    });
    const given = ['sanitizerPpm', 'ph', 'taPpm', 'chPpm', 'cyaPpm'].filter((k) => reading[k] !== undefined);
    const used = t.name || t.gallons || given.length;
    const gallons = Number(t.gallons);
    if (!used) return null;
    const r = { label, gallons: Math.round(gallons), sanitizer: t.sanitizer, reading };
    if (!(gallons >= 50 && gallons <= 3000)) return Object.assign(r, { problem: 'Enter a size between 50 and 3,000 gallons.' });
    if (bad.length) return Object.assign(r, { problem: bad.join('. ') + '.' });
    if (!given.length) return Object.assign(r, { problem: 'Enter at least one reading.' });
    const tub = { id: 'web' + i, name: label, gallons: r.gallons, sanitizer: t.sanitizer, avgDailyBathers: 2, createdAt: new Date().toISOString() };
    r.status = E.waterStatus(reading, t.sanitizer);
    r.plan = E.buildDosePlan(tub, reading, shelf(t.sanitizer));
    return r;
  }

  function steps(r) {
    if (r.problem) return `<p class="hts-error">${esc(r.problem)}</p>`;
    const { plan, reading } = r;
    let html = '';
    if (plan.allGood) {
      if (reading.taPpm !== undefined && reading.ph === undefined) html = '<p>Add the pH reading. The alkalinity dose needs both.</p>';
      else if (reading.sanitizerPpm === undefined || reading.ph === undefined || reading.taPpm === undefined) html = '<p>Nothing to add for the readings entered.</p>';
      else html = '<p>Nothing to add. Readings are in range.</p>';
    } else {
      html = '<ol class="hts-doses">' + plan.steps.map((st) => st.kind === 'dose'
        ? `<li><b>${esc(st.amount.primary)}</b> ${esc(st.productName)}${st.amount.hint ? ` <small>${esc(st.amount.hint)}</small>` : ''}${st.splitInHalf ? ' <small>Add in two halves, retest between.</small>' : ''}<small>Jets ${st.waitMinutes} minutes.</small></li>`
        : `<li><b>${esc(st.title)}</b><small>${esc(st.why)}</small></li>`).join('') + '</ol>';
    }
    if (plan.notes.length) html += `<ul class="hts-notes">${plan.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`;
    return html;
  }

  function reportFor(r) {
    const rows = FIELDS.filter(([k]) => r.reading[k] !== undefined).map(([k, name]) => {
      const aim = k === 'sanitizerPpm' ? AIM[k][r.sanitizer] : AIM[k];
      const label = k === 'sanitizerPpm' ? (r.sanitizer === 'chlorine' ? 'Free chlorine (ppm)' : 'Total bromine (ppm)') : name;
      return `<tr><th scope="row">${label}</th><td>${r.reading[k]}</td><td>${aim}</td></tr>`;
    }).join('');
    const soak = r.plan.soakAfterMinutes !== null && r.plan.steps.some((s) => s.kind === 'dose')
      ? `<p><b>Soaking:</b> about ${r.plan.soakAfterMinutes} minutes after the last addition, once a retest agrees.</p>` : '';
    return `<article class="hts-report">
      ${state.example ? '<p class="hts-sample">Sample report. Example data, not a real customer.</p>' : ''}
      <h3>Hot tub water report</h3>
      <p class="hts-meta">${esc(r.label)} &middot; ${r.gallons} gallons &middot; ${esc(r.sanitizer)}<br>Visit: ${esc(state.date || '')}${state.by ? ` &middot; Serviced by ${esc(state.by)}` : ''}</p>
      <p><b>Water when tested:</b> ${esc(r.status.headline)}</p>
      <table><thead><tr><th scope="col">Reading</th><th scope="col">Result</th><th scope="col">Range</th></tr></thead><tbody>${rows}</tbody></table>
      <h4>Doses worked out for this tub</h4>
      ${steps(r)}
      ${soak}
      ${state.note ? `<p><b>Note:</b> ${esc(state.note)}</p>` : ''}
      <p class="hts-fine">Amounts are calculated from the readings and label strengths entered. Follow the label on each product.</p>
    </article>`;
  }

  function render() {
    const results = state.tubs.map(work).filter(Boolean);
    if (!state.example && results.some((r) => r.plan)) count('web_tech_table_use');
    $('example-flag').hidden = !state.example;
    $('out').innerHTML = results.length ? `<div class="hts-scroll"><table class="hts-table">
      <thead><tr><th scope="col">Tub</th><th scope="col">Add, in this order</th></tr></thead>
      <tbody>${results.map((r) => `<tr><th scope="row">${esc(r.label)}<small>${r.gallons >= 50 ? r.gallons + ' gal &middot; ' : ''}${esc(r.sanitizer)}</small>${r.status ? `<small>${esc(r.status.headline)}</small>` : ''}</th><td>${steps(r)}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="hts-empty">Fill in a tub above to see its doses here.</p>';

    const ready = results.filter((r) => r.plan);
    const pick = $('pick');
    const was = pick.value;
    pick.innerHTML = ready.map((r, i) => `<option value="${i}">${esc(r.label)}</option>`).join('');
    if (ready[was]) pick.value = was;
    $('report').innerHTML = ready.length ? reportFor(ready[pick.value || 0])
      : '<p class="hts-empty">The report appears once one tub has a size and a reading.</p>';
    $('print-table').disabled = !results.length;
    $('print-report').disabled = !ready.length;
  }
  $('pick').addEventListener('change', render);

  function syncReportInputs() { ['by', 'date', 'note'].forEach((k) => { $('r-' + k).value = state[k] || ''; }); }
  ['by', 'date', 'note'].forEach((k) => $('r-' + k).addEventListener('input', (e) => { state[k] = e.target.value; save(); render(); }));

  function print(what) {
    document.body.dataset.print = what;
    window.print();
  }
  $('print-table').addEventListener('click', () => print('table'));
  $('print-report').addEventListener('click', () => print('report'));
  window.addEventListener('afterprint', () => { delete document.body.dataset.print; });

  syncReportInputs();
  renderProducts();
  renderTubs();
  render();
})();

// Hot tub chemical calculator. Every amount comes from TubEngine (engine.js),
// TubTender's own chemistry engine; this file only collects inputs and shows
// the plan. Strip values match the app's test screen.
(() => {
  const E = window.TubEngine;
  const $ = (id) => document.getElementById(id);
  const form = $('htc-form');
  const out = $('htc-result');
  if (!E || !form) return;

  const STRIP = {
    chlorine: [0, 0.5, 1, 3, 5, 10],
    bromine: [0, 1, 2, 4, 6, 10, 20],
    ph: [6.2, 6.8, 7.2, 7.5, 7.8, 8.4],
    ta: [0, 40, 80, 120, 180, 240],
    ch: [0, 100, 250, 500, 1000],
    cya: [0, 30, 50, 100, 150, 300],
  };
  const ROLES = ['sanitizer', 'phDown', 'phUp', 'alkalinityUp', 'calciumUp'];
  // Amazon Associates search links for the product type each step names. The
  // engine still decides every amount; these only help find the product.
  const AMAZON_TAG = 'graysmithlabs-20';
  const AMAZON_SEARCH = {
    dichlor: 'spa dichlor chlorine granules',
    liquid_chlorine: 'unscented bleach',
    sodium_bisulfate: 'spa ph decreaser',
    muriatic_acid: 'muriatic acid',
    soda_ash: 'spa ph increaser',
    sodium_bicarbonate: 'spa alkalinity increaser',
    calcium_chloride: 'spa calcium hardness increaser',
    bromine_shock: 'spa shock for bromine hot tubs',
    test_strips: 'hot tub test strips',
  };
  const amazon = (key, label) => AMAZON_TAG && AMAZON_SEARCH[key]
    ? `<a class="htc-buy" href="https://www.amazon.com/s?k=${encodeURIComponent(AMAZON_SEARCH[key])}&amp;tag=${AMAZON_TAG}" target="_blank" rel="sponsored nofollow noopener">${esc(label)}</a>`
    : '';
  const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function fill(select, values, preferred) {
    select.innerHTML = '<option value="">Skip</option>' +
      values.map((v) => `<option value="${v}"${v === preferred ? ' selected' : ''}>${fmt(v)}</option>`).join('');
  }
  const sanitizer = () => form.querySelector('input[name="htc-san"]:checked').value;

  function syncSanitizer() {
    const s = sanitizer();
    $('htc-san-label').textContent = s === 'chlorine' ? 'Free chlorine (ppm)' : 'Total bromine (ppm)';
    fill($('htc-sanitizer'), STRIP[s]);
    $('htc-cya-wrap').hidden = s !== 'chlorine';
    syncStoreLink(s);
    renderProducts();
  }

  // Bromine tubs open TubTender's approved Bromine hot tub custom product page
  // (HQ data/cpp/tubtender-bromine.json); chlorine opens the default page.
  const BROMINE_PPID = 'cb3986ef-9032-495e-b6e0-a058b67c6f99';
  function syncStoreLink(s) {
    const a = $('htc-store');
    if (!a) return;
    const url = new URL(a.href);
    if (s === 'bromine') url.searchParams.set('ppid', BROMINE_PPID);
    else url.searchParams.delete('ppid');
    url.searchParams.delete('mt');
    url.searchParams.set('mt', '8');
    a.href = url.toString();
  }

  function renderProducts() {
    const box = $('htc-products');
    const keep = {};
    box.querySelectorAll('[data-role]').forEach((el) => { keep[el.dataset.role] = { kind: el.querySelector('select').value, pct: el.querySelector('input').value, chosen: el.dataset.chosen === '1' }; });
    box.innerHTML = ROLES.map((role) => {
      const kinds = E.ROLE_KINDS[role];
      // Chlorine starts on bleach (CDC advises against dichlor in hot tubs) until the person picks a product
      const was = role === 'sanitizer' && keep[role] && !keep[role].chosen ? null : keep[role];
      const kind = was && kinds.includes(was.kind) ? was.kind : role === 'sanitizer' && sanitizer() === 'chlorine' ? 'liquid_chlorine' : kinds[0];
      const pct = keep[role] && keep[role].kind === kind ? keep[role].pct : E.DEFAULT_PRODUCTS[kind].strengthPct;
      return `<div class="htc-field htc-product" data-role="${role}"${keep[role] && keep[role].chosen ? ' data-chosen="1"' : ''}>
        <span>${esc(E.roleLabel(role, sanitizer()))}</span>
        <select aria-label="${esc(E.roleLabel(role, sanitizer()))} product">${kinds.map((k) => `<option value="${k}"${k === kind ? ' selected' : ''}>${esc(E.DEFAULT_PRODUCTS[k].name)}</option>`).join('')}</select>
        <label class="htc-pct"><input type="number" min="1" max="100" step="0.1" value="${pct}" inputmode="decimal" aria-label="Strength in percent"> % on the label</label>
      </div>`;
    }).join('');
    box.querySelectorAll('[data-role]').forEach((row) => row.addEventListener('change', () => { row.dataset.chosen = '1'; }));
    box.querySelectorAll('select').forEach((sel) => sel.addEventListener('change', (e) => {
      const row = e.target.closest('[data-role]');
      row.querySelector('input').value = E.DEFAULT_PRODUCTS[e.target.value].strengthPct;
    }));
  }

  function shelf() {
    const s = {};
    $('htc-products').querySelectorAll('[data-role]').forEach((el) => {
      const kind = el.querySelector('select').value;
      const pct = Number(el.querySelector('input').value);
      const base = E.DEFAULT_PRODUCTS[kind];
      s[el.dataset.role] = Object.assign({}, base, { strengthPct: pct > 0 && pct <= 100 ? pct : base.strengthPct });
    });
    return s;
  }

  function num(id) {
    const v = $(id).value;
    return v === '' ? undefined : Number(v);
  }

  function render(e) {
    if (e) e.preventDefault();
    const gallons = Number($('htc-gallons').value);
    if (!Number.isFinite(gallons) || gallons < 50 || gallons > 3000) {
      out.hidden = false;
      out.innerHTML = '<p class="htc-error">Enter a size between 50 and 3,000 gallons.</p>';
      $('htc-gallons').focus();
      return;
    }
    const s = sanitizer();
    const reading = {
      sanitizerPpm: num('htc-sanitizer'),
      ph: num('htc-ph'),
      taPpm: num('htc-ta'),
      chPpm: num('htc-ch'),
      cyaPpm: s === 'chlorine' ? num('htc-cya') : undefined,
      tempF: num('htc-temp'),
    };
    const tub = { id: 'web', name: 'Hot tub', gallons: Math.round(gallons), sanitizer: s, avgDailyBathers: 2, createdAt: new Date().toISOString() };
    const now = E.waterStatus(reading, s);
    const shelfNow = shelf();
    const plan = E.buildDosePlan(tub, reading, shelfNow);
    const buyKey = (st) => {
      const role = Object.keys(shelfNow).find((r) => shelfNow[r].name === st.productName);
      const kind = role ? shelfNow[role].kind : Object.keys(E.DEFAULT_PRODUCTS).find((k) => E.DEFAULT_PRODUCTS[k].name === st.productName);
      return role === 'sanitizer' && s === 'bromine' ? 'bromine_shock' : kind;
    };

    let html = `<div class="htc-status htc-${now.level}"><b>Right now: ${esc(now.headline)}</b>`;
    if (now.issues.length) html += `<ul>${now.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
    if (now.level === 'unknown') html += '<p>Add a sanitizer and a pH reading for a verdict.</p>';
    html += '</div>';

    if (plan.allGood) {
      // The engine has no steps both when readings are fine and when it could not use them
      // (alkalinity is dosed together with pH), so only call water in range when it was judged.
      const given = ['sanitizerPpm', 'ph', 'taPpm', 'chPpm', 'cyaPpm'].filter((k) => reading[k] !== undefined);
      if (!given.length) html += '<p>Pick at least one reading from your strip to get a plan.</p>';
      else if (reading.taPpm !== undefined && reading.ph === undefined) html += '<p>Add your pH reading too. Alkalinity and pH move together, so the alkalinity dose needs both.</p>';
      else if (reading.sanitizerPpm === undefined || reading.ph === undefined || reading.taPpm === undefined) html += '<p class="htc-good">Nothing to add for the readings you entered.</p>';
      else html += '<p class="htc-good">Nothing to add. Your readings are in range.</p>';
    } else {
      html += `<h2>Your plan for ${tub.gallons} gallons</h2><ol class="htc-steps">`;
      plan.steps.forEach((st) => {
        if (st.kind === 'dose') {
          html += `<li><div class="htc-step-head"><b>${esc(st.title)}</b><span class="htc-amount">${esc(st.amount.primary)}</span></div>
            <p class="htc-product-name">${esc(st.productName)}${st.amount.hint ? ` &middot; ${esc(st.amount.hint)}` : ''}</p>
            <p>${esc(st.why)}</p>
            ${amazon(buyKey(st), 'Find it on Amazon') ? `<p class="htc-buy-row">${amazon(buyKey(st), 'Find it on Amazon')}</p>` : ''}
            ${st.splitInHalf ? '<p class="htc-tip">Add it in two halves, retesting between them.</p>' : ''}
            <p class="htc-wait">Then run the jets and wait ${st.waitMinutes} minutes.</p></li>`;
        } else {
          html += `<li><div class="htc-step-head"><b>${esc(st.title)}</b></div><p>${esc(st.why)}</p></li>`;
        }
      });
      html += '</ol>';
      if (plan.soakAfterMinutes !== null && plan.steps.some((st) => st.kind === 'dose')) {
        html += `<p class="htc-good">Safe to soak about ${plan.soakAfterMinutes} minutes after the last step, once a retest agrees.</p>`;
      }
    }
    if (plan.notes.length) html += `<ul class="guide-list htc-notes">${plan.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`;
    if (AMAZON_TAG) html += `<p class="htc-buy-row">Retest with fresh strips: ${amazon('test_strips', 'hot tub test strips on Amazon')}</p>`;
    html += '<p class="guide-note">Amounts are calculated from your readings and the product strengths above. Measure with a kitchen scale or measuring cup, never more than the label allows. Follow the label on your product.</p>';
    out.innerHTML = html;
    out.hidden = false;
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  form.querySelectorAll('input[name="htc-san"]').forEach((r) => r.addEventListener('change', syncSanitizer));
  fill($('htc-ph'), STRIP.ph);
  fill($('htc-ta'), STRIP.ta);
  fill($('htc-ch'), STRIP.ch);
  fill($('htc-cya'), STRIP.cya);
  syncSanitizer();
  form.addEventListener('submit', render);
})();

// Free invoice generator. Everything stays in this browser: the form is saved to
// localStorage so a refresh keeps the invoice, and "Download PDF" uses the browser's
// own print to PDF with a print stylesheet that shows only the invoice.
// Money math matches the Tallyhand app engine: integer cents, quantities to two
// decimals, each line rounded to the cent, tax on the rounded subtotal.
// The estimate generator (/estimate-generator/) sets window.IG_DOC = { kind: 'estimate' }:
// the same form and math, saved under its own key, with Valid until in place of Due,
// Prepared for in place of Bill to and Estimated total in place of Amount due.
// The receipt generator (/receipt-generator/) sets window.IG_DOC = { kind: 'receipt' }:
// Paid on in place of Date, no due date, Received from, the payment method in the
// header, Amount paid with a zero balance line and a PAID stamp on the sheet.
// The estimate also takes a deposit, as a percent of the total with tax or as an amount,
// and prints Deposit due and Balance. It never exceeds the total. Blank or zero prints nothing.
// The work order generator (/work-order-generator/) sets window.IG_DOC = { kind: 'workorder' }:
// Scheduled in place of Due, Customer in place of Bill to, Job site and instructions in
// place of How to pay, and a sign off block for the customer and the technician.
(function () {
  var KIND = (window.IG_DOC && window.IG_DOC.kind) || 'invoice';
  var EST = KIND === 'estimate';
  var RCPT = KIND === 'receipt';
  var WO = KIND === 'workorder';
  var L = WO
    ? { key: 'gl-workorder-v1', title: 'Work Order', num: 'Work order number', first: 'WO-0001', due: 'Scheduled', dueNone: 'To be scheduled', to: 'Customer', total: 'Total', pay: 'Job site and instructions', fresh: 'New work order started. Your business details were kept.', credit: 'Made with the free work order generator at graysmithlabs.com', days: 1 }
    : RCPT
    ? { key: 'gl-receipt-v1', title: 'Receipt', num: 'Receipt number', first: 'RCPT-0001', date: 'Paid on', due: '', dueNone: '', to: 'Received from', total: 'Amount paid', pay: 'Paid by', fresh: 'New receipt started. Your business details were kept.', credit: 'Made with the free receipt generator at graysmithlabs.com', days: 0 }
    : EST
    ? { key: 'gl-estimate-v1', title: 'Estimate', num: 'Estimate number', first: 'EST-0001', due: 'Valid until', dueNone: 'On request', to: 'Prepared for', total: 'Estimated total', pay: 'Terms', fresh: 'New estimate started. Your business details were kept.', credit: 'Made with the free estimate generator at graysmithlabs.com', days: 30 }
    : { key: 'gl-invoice-v1', title: 'Invoice', num: 'Invoice number', first: 'INV-0001', due: 'Due', dueNone: 'On receipt', to: 'Bill to', total: 'Amount due', pay: 'How to pay', fresh: 'New invoice started. Your business details were kept.', credit: 'Made with the free invoice generator at graysmithlabs.com', days: 14 };
  var KEY = L.key;
  var form = document.getElementById('ig-form');
  var itemsBox = document.getElementById('ig-items');
  var sheet = document.getElementById('ig-sheet');
  var msg = document.getElementById('ig-msg');
  if (!form || !sheet) return;

  function today(offset) {
    var d = new Date();
    d.setDate(d.getDate() + (offset || 0));
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  var blank = {
    biz: '', from: '', client: '', to: '', number: L.first, currency: 'USD',
    date: today(0), due: RCPT ? '' : today(L.days), tax: '', pay: '', notes: '',
    deposit: '', depType: 'percent',
    items: [{ d: '', q: '1', r: '' }]
  };

  // Trade pages (/invoice-generator/<trade>/) set window.IG_PRESET with typical
  // line items. They fill in only when the saved invoice has no items yet, so a
  // visitor's own invoice is never replaced.
  var preset = window.IG_PRESET && Array.isArray(window.IG_PRESET.items) ? window.IG_PRESET : null;
  function emptyItems(items) {
    return !items.some(function (it) { return it && (it.d || it.r); });
  }

  function load() {
    var s = null;
    try {
      s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!s || !Array.isArray(s.items)) s = null;
    } catch (e) { s = null; }
    if (!s) s = JSON.parse(JSON.stringify(blank));
    if (preset && emptyItems(s.items)) s.items = JSON.parse(JSON.stringify(preset.items));
    return s;
  }
  function save(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function cents(text) {
    var c = String(text || '').replace(/[^0-9.,]/g, '');
    if (!/[0-9]/.test(c)) return 0;
    if (/,\d{2}$/.test(c) && c.indexOf('.') < 0) c = c.replace(/\./g, '').replace(',', '.');
    else c = c.replace(/,/g, '');
    var v = Number(c);
    return isFinite(v) ? Math.round(v * 100) : 0;
  }
  // A rate typed with a minus sign is money off, such as a deposit already paid. It used to
  // lose its sign and add to the total (Dec 24 2026).
  function rateCents(text) {
    var c = cents(text);
    return /^[^0-9]*[-\u2212]/.test(String(text || '')) ? -c : c;
  }
  function qty(text) {
    var v = Number(String(text || '').replace(',', '.'));
    return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;
  }
  function lineTotal(q, r) { return Math.round((Math.round(q * 100) * r) / 100); }
  function money(c, cur) {
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).format(c / 100); }
    catch (e) { return (c / 100).toFixed(2) + ' ' + cur; }
  }
  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  // Deposit in cents on a total in cents (tax included). Percents keep two decimals and
  // round half a cent up. Capped at the total so the balance is never negative.
  function depositOf(total, text, type) {
    var want;
    if (type === 'amount') want = cents(text);
    else {
      var pct = Number(String(text || '').replace(/[%\s]/g, '').replace(',', '.'));
      want = isFinite(pct) && pct > 0 ? Math.round((total * Math.round(pct * 100)) / 10000) : 0;
    }
    // A minus sign means no deposit, not a positive one.
    if (/^\s*-/.test(String(text || '')) || want <= 0 || total <= 0) return { due: 0, capped: false };
    return { due: Math.min(want, total), capped: want > total };
  }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    var p = iso.split('-');
    return MONTHS[Number(p[1]) - 1] + ' ' + Number(p[2]) + ', ' + p[0];
  }

  var state = load();

  // Two extras load from our own files (assets/lib, licences beside them), never a CDN:
  // dnd-kit to drag lines, only once there are two, and number-flow to roll the live total.
  // The Up and Down buttons and a plain total work without either.
  var SELF = document.currentScript && document.currentScript.src;
  function loadLib(path, ready) {
    if (!SELF) return;
    var s = document.createElement('script');
    s.src = new URL('../assets/lib/' + path, SELF).href;
    s.onload = ready;
    document.head.appendChild(s);
  }
  var calm = function () { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); };

  var dnd = null, sorter = null, sortables = [], dndAsked = false;
  function rows() { return Array.prototype.slice.call(itemsBox.querySelectorAll('.ig-item')); }
  // Each row keeps its own line (row.igItem), so its number is wherever that line now sits.
  function renumber() {
    rows().forEach(function (row) {
      var i = state.items.indexOf(row.igItem);
      row.querySelectorAll('[data-i]').forEach(function (el) { el.setAttribute('data-i', i); });
      row.querySelector('[data-remove]').setAttribute('data-remove', i);
      row.querySelector('[data-remove]').setAttribute('aria-label', 'Remove item ' + (i + 1));
      var up = row.querySelector('[data-move="-1"]'), down = row.querySelector('[data-move="1"]');
      up.setAttribute('aria-label', 'Move line ' + (i + 1) + ' up');
      down.setAttribute('aria-label', 'Move line ' + (i + 1) + ' down');
      up.disabled = i === 0;
      down.disabled = i === state.items.length - 1;
    });
  }
  function moveLine(from, to) {
    state.items.splice(to, 0, state.items.splice(from, 1)[0]);
    save(state);
    preview();
  }
  // Puts the rows in the order of the lines. Focus and typed text stay with their row.
  function orderRows() {
    var focused = document.activeElement;
    var all = rows();
    all.slice().sort(function (a, b) { return state.items.indexOf(a.igItem) - state.items.indexOf(b.igItem); })
      .forEach(function (row) { itemsBox.appendChild(row); });
    if (focused && itemsBox.contains(focused) && document.activeElement !== focused) focused.focus();
  }
  function bindSort() {
    sortables.forEach(function (s) { s.destroy(); });
    sortables = [];
    var many = state.items.length > 1;
    if (itemsBox.classList) itemsBox.classList.toggle('ig-many', many);
    if (!many) return;
    if (!dnd) {
      if (!dndAsked) loadLib('dnd-kit/sortable.min.js', function () { dnd = window.IGSortable; startSort(); });
      dndAsked = true;
      return;
    }
    sortables = rows().map(function (row, i) {
      var opts = { id: 'line' + i, index: i, element: row, handle: row.querySelector('.ig-grip') };
      if (calm()) opts.transition = null;
      return new dnd.Sortable(opts, sorter);
    });
  }
  function startSort() {
    // Pointer only: keyboards and screen readers use the Up and Down buttons.
    sorter = new dnd.DragDropManager({
      sensors: [dnd.PointerSensor],
      plugins: function (all) { return all.filter(function (p) { return p !== dnd.Accessibility; }); }
    });
    var focused = null;
    sorter.monitor.addEventListener('beforedragstart', function () { focused = document.activeElement; });
    sorter.monitor.addEventListener('dragend', function (event) {
      var line = event.operation.source;
      if (!event.canceled && dnd.isSortable(line) && line.initialIndex !== line.index) {
        moveLine(line.initialIndex, line.index);
        renumber();
      }
      // The library moves rows while the drop settles, so tidy up once it is done.
      (function settle() {
        if (!sorter.dragOperation.status.idle) return setTimeout(settle, 30);
        orderRows();
        renumber();
        bindSort();
        if (focused && itemsBox.contains(focused)) focused.focus();
      })();
    });
    itemsBox.classList.add('ig-drag');
    bindSort();
  }

  function renderItems() {
    itemsBox.querySelectorAll('.ig-item').forEach(function (el) { el.remove(); });
    state.items.forEach(function (it, i) {
      var row = document.createElement('div');
      row.className = 'ig-item';
      row.innerHTML =
        '<label>Description <input data-i="' + i + '" data-k="d" value="' + esc(it.d) + '" placeholder="Mowed lawn"></label>' +
        '<label>Qty <input data-i="' + i + '" data-k="q" value="' + esc(it.q) + '" inputmode="decimal"></label>' +
        '<label>Rate <input data-i="' + i + '" data-k="r" value="' + esc(it.r) + '" inputmode="decimal" placeholder="40.00"></label>' +
        '<button type="button" data-remove="' + i + '" aria-label="Remove item ' + (i + 1) + '">&times;</button>' +
        '<div class="ig-move"><button type="button" data-i="' + i + '" data-move="-1">&uarr;</button>' +
        '<button type="button" data-i="' + i + '" data-move="1">&darr;</button>' +
        '<span class="ig-grip" aria-hidden="true">&#8801; Drag</span></div>';
      row.igItem = it;
      itemsBox.appendChild(row);
    });
    if (SELF) renumber();
    bindSort();
  }

  // Live total beside Add item. Plain text until number-flow arrives, or for good if it never does.
  var addButton = document.getElementById('ig-add');
  var live = null;
  if (SELF && addButton.parentNode) {
    var style = document.createElement('style');
    style.textContent =
      '.ig-item .ig-move{display:none;grid-column:1/-1;gap:6px;align-items:center}' +
      '#ig-items.ig-many .ig-move{display:flex}' +
      '.ig-item .ig-move button{width:44px;height:36px}' +
      '.ig-item .ig-move button:disabled{opacity:.35;cursor:default}' +
      '.ig-grip{visibility:hidden;margin-left:auto;padding:0 12px;height:36px;line-height:36px;color:var(--muted);font-size:14px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}' +
      '#ig-items.ig-drag .ig-grip{visibility:visible}' +
      '.ig-live{margin-left:auto;font-size:14px;color:var(--muted);white-space:nowrap}' +
      '.ig-live b{font-size:17px;color:var(--ink);font-variant-numeric:tabular-nums;line-height:1}' +
      '.ig-said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}';
    document.head.appendChild(style);
    var box = document.createElement('span');
    box.className = 'ig-live';
    box.innerHTML = '<span></span> <b></b>';
    box.firstChild.textContent = L.total;
    var said = document.createElement('span');
    said.className = 'ig-said';
    said.setAttribute('aria-live', 'polite');
    addButton.parentNode.appendChild(box);
    addButton.parentNode.appendChild(said);
    // The preview is rebuilt on every key, so it must not be read out each time.
    sheet.removeAttribute('aria-live');
    live = { el: box.lastChild, said: said, text: null, value: 0, cur: 'USD', flow: null, timer: 0 };
    loadLib('number-flow/number-flow.min.js', function () {
      var flow = document.createElement('number-flow');
      flow.locales = 'en-US';
      flow.format = { style: 'currency', currency: live.cur };
      var holder = document.createElement('b');
      holder.appendChild(flow);
      live.el.parentNode.replaceChild(holder, live.el);
      live.el = holder;
      live.flow = flow;
      flow.update(live.value);
    });
  }
  function showTotal(c, cur) {
    if (!live) return;
    var text = money(c, cur);
    var first = live.text === null;
    if (text === live.text) return;
    live.text = text;
    live.value = c / 100;
    live.cur = cur;
    if (live.flow) {
      live.flow.format = { style: 'currency', currency: cur };
      live.flow.update(live.value);
    } else live.el.textContent = text;
    clearTimeout(live.timer);
    if (!first) live.timer = setTimeout(function () { live.said.textContent = L.total + ' ' + text; }, 1200);
  }

  function fill() {
    ['biz', 'from', 'client', 'to', 'number', 'currency', 'date', 'due', 'tax', 'deposit', 'pay', 'notes'].forEach(function (k) {
      if (form.elements[k]) form.elements[k].value = state[k] || '';
    });
    if (form.elements.depType) form.elements.depType.value = state.depType || 'percent';
    renderItems();
  }

  function preview() {
    var cur = state.currency || 'USD';
    var rows = '';
    var subtotal = 0;
    state.items.forEach(function (it) {
      var q = qty(it.q), r = rateCents(it.r);
      if (!it.d && !r) return;
      var t = lineTotal(q || 1, r);
      subtotal += t;
      rows += '<tr><td>' + esc(it.d || 'Item') + '</td><td class="n">' + (q || 1) + '</td><td class="n">' + money(r, cur) +
        '</td><td class="n">' + money(t, cur) + '</td></tr>';
    });
    var rate = Number(String(state.tax || '').replace(',', '.'));
    rate = isFinite(rate) && rate > 0 ? Math.min(rate, 50) : 0;
    var tax = rate ? Math.round((subtotal * rate) / 100) : 0;
    var totals = '';
    if (tax) totals += '<tr><td>Subtotal</td><td>' + money(subtotal, cur) + '</td></tr><tr><td>Tax (' + rate + '%)</td><td>' + money(tax, cur) + '</td></tr>';
    totals += '<tr class="g"><td>' + L.total + '</td><td>' + money(subtotal + tax, cur) + '</td></tr>';
    showTotal(subtotal + tax, cur);
    if (EST) {
      var dep = depositOf(subtotal + tax, state.deposit, state.depType);
      if (dep.due) totals += '<tr><td>Deposit due</td><td>' + money(dep.due, cur) + '</td></tr><tr><td>Balance</td><td>' + money(subtotal + tax - dep.due, cur) + '</td></tr>';
      var note = document.getElementById('ig-dep-note');
      if (note) note.textContent = dep.capped ? 'The deposit is more than the total, so the full total shows as due.' : '';
    }
    if (RCPT) totals += '<tr><td>Balance due</td><td>' + money(0, cur) + '</td></tr>';
    sheet.innerHTML =
      '<div class="inv-top"><div><p class="inv-biz">' + esc(state.biz || 'Your business') + '</p><div class="inv-muted">' + esc(state.from) + '</div></div>' +
      '<div class="inv-title"><h2>' + L.title + '</h2><table class="inv-meta">' +
      '<tr><td>' + L.num + '</td><td>' + esc(state.number) + '</td></tr>' +
      (state.date ? '<tr><td>' + (L.date || 'Date') + '</td><td>' + fmtDate(state.date) + '</td></tr>' : '') +
      (RCPT
        ? (state.pay ? '<tr><td>' + L.pay + '</td><td>' + esc(state.pay) + '</td></tr>' : '')
        : '<tr><td>' + L.due + '</td><td>' + (state.due && state.due !== state.date ? fmtDate(state.due) : L.dueNone) + '</td></tr>') +
      '</table></div></div>' +
      '<div class="inv-to"><p class="inv-h">' + L.to + '</p><strong>' + esc(state.client || 'Client name') + '</strong><div class="inv-muted">' + esc(state.to) + '</div></div>' +
      '<table class="inv-items"><thead><tr><th>Description</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="inv-muted">Add an item to start</td></tr>') + '</tbody></table>' +
      '<table class="inv-totals">' + totals + '</table>' +
      (RCPT ? '<p class="inv-stamp" aria-hidden="true">Paid</p>' : '') +
      (state.pay && !RCPT ? '<div class="inv-block"><p class="inv-h">' + L.pay + '</p>' + esc(state.pay) + '</div>' : '') +
      (state.notes ? '<div class="inv-block"><p class="inv-h">Notes</p>' + esc(state.notes) + '</div>' : '') +
      (WO ? '<div class="inv-sign"><div><span></span><p class="inv-h">Work approved by customer, date</p></div><div><span></span><p class="inv-h">Work completed by, date</p></div></div>' : '') +
      '<p class="inv-credit">' + esc(L.credit) + '</p>';
  }

  form.addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.k) state.items[Number(t.dataset.i)][t.dataset.k] = t.value;
    else if (t.name) state[t.name] = t.value;
    save(state);
    preview();
  });
  itemsBox.addEventListener('click', function (e) {
    var step = e.target && e.target.getAttribute('data-move');
    if (step) {
      var from = Number(e.target.getAttribute('data-i')), to = from + Number(step);
      if (to < 0 || to >= state.items.length) return;
      moveLine(from, to);
      orderRows();
      renumber();
      bindSort();
      // At the top or bottom that button is now off, so focus goes to the other one.
      var row = rows()[to];
      (e.target.disabled ? row.querySelector('[data-move]:not(:disabled)') : e.target).focus();
      if (live) { clearTimeout(live.timer); live.said.textContent = 'Line moved to position ' + (to + 1); }
      return;
    }
    var i = e.target && e.target.getAttribute('data-remove');
    if (i === null || i === undefined) return;
    state.items.splice(Number(i), 1);
    if (!state.items.length) state.items.push({ d: '', q: '1', r: '' });
    save(state);
    renderItems();
    preview();
  });
  document.getElementById('ig-add').addEventListener('click', function () {
    state.items.push({ d: '', q: '1', r: '' });
    save(state);
    renderItems();
    var inputs = itemsBox.querySelectorAll('input[data-k="d"]');
    if (inputs.length) inputs[inputs.length - 1].focus();
  });
  document.getElementById('ig-reset').addEventListener('click', function () {
    var keepBiz = { biz: state.biz, from: state.from, pay: state.pay, currency: state.currency };
    var n = String(state.number || '').match(/^(.*?)(\d+)$/);
    state = JSON.parse(JSON.stringify(blank));
    Object.assign(state, keepBiz);
    if (n) state.number = n[1] + String(Number(n[2]) + 1).padStart(n[2].length, '0');
    save(state);
    fill();
    preview();
    msg.textContent = L.fresh;
  });
  document.getElementById('ig-print').addEventListener('click', function () {
    msg.textContent = 'Choose Save as PDF in the print window.';
    window.print();
  });

  fill();
  preview();
})();

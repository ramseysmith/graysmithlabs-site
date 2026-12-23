// The signature pad: draw or type a signature, get it as a transparent canvas trimmed to the ink.
// Shared by /signature-maker/ and /sign-pdf/, which both carry the same sg- markup.
// Returns { size, render(pad), empty(), ink() }. Bump ?v= in both pages when this file changes.
window.signaturePad = () => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('sg-canvas'), ctx = canvas.getContext('2d');
  const hint = $('sg-hint'), msg = $('sg-msg'), text = $('sg-text'), widthSel = $('sg-width');
  const tabs = [...document.querySelectorAll('.sg-tab')], fonts = [...document.querySelectorAll('.sg-font')], inks = [...document.querySelectorAll('.sg-ink')];
  let mode = 'draw', ink = '#111111', font = fonts[0], strokes = [], cur = null;

  function size() {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); redraw();
  }
  function drawStroke(c, s, k) {
    const p = s.pts; if (!p.length) return;
    c.strokeStyle = ink; c.fillStyle = ink; c.lineCap = 'round'; c.lineJoin = 'round';
    if (p.length === 1) { c.beginPath(); c.arc(p[0].x * k, p[0].y * k, s.w * k / 2, 0, Math.PI * 2); c.fill(); return; }
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], m0 = i > 1 ? mid(p[i - 2], a) : a, m1 = mid(a, b);
      c.lineWidth = s.w * k * (0.65 + 0.35 * (b.f ?? 1) + 0.3 / (1 + b.v));
      c.beginPath(); c.moveTo(m0.x * k, m0.y * k); c.quadraticCurveTo(a.x * k, a.y * k, m1.x * k, m1.y * k); c.stroke();
    }
    const l = p[p.length - 1], m = mid(p[p.length - 2], l);
    c.beginPath(); c.moveTo(m.x * k, m.y * k); c.lineTo(l.x * k, l.y * k); c.stroke();
  }
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  function redraw() {
    const r = canvas.getBoundingClientRect(); ctx.clearRect(0, 0, r.width, r.height);
    strokes.forEach((s) => drawStroke(ctx, s, 1));
    hint.hidden = strokes.length > 0;
  }
  function pt(e, prev) {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const t = performance.now(), v = prev ? Math.hypot(x - prev.x, y - prev.y) / Math.max(1, t - prev.t) : 0;
    return { x, y, t, v, f: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure * 1.4 : 1 };
  }
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault(); canvas.setPointerCapture(e.pointerId);
    cur = { w: Number(widthSel.value), pts: [pt(e)] }; strokes.push(cur); redraw(); msg.textContent = '';
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!cur) return; e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    evs.forEach((ev) => { const p = pt(ev, cur.pts[cur.pts.length - 1]); if (Math.hypot(p.x - cur.pts[cur.pts.length - 1].x, p.y - cur.pts[cur.pts.length - 1].y) > 0.8) cur.pts.push(p); });
    redraw();
  });
  const end = () => { cur = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  $('sg-undo').addEventListener('click', () => { strokes.pop(); redraw(); });
  $('sg-clear').addEventListener('click', () => { strokes = []; redraw(); });

  function selectTab(t) {
    tabs.forEach((b) => { const on = b === t; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $(b.getAttribute('aria-controls')).hidden = !on; });
    mode = t.id === 'tab-draw' ? 'draw' : 'type'; msg.textContent = '';
    if (mode === 'draw') size(); else text.focus();
  }
  tabs.forEach((t) => {
    t.addEventListener('click', () => selectTab(t));
    t.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const o = tabs[(tabs.indexOf(t) + 1) % 2]; o.focus(); selectTab(o); } });
  });
  fonts.forEach((b) => { b.style.fontFamily = `"${b.dataset.font}", cursive`; b.style.fontSize = `${30 * b.dataset.size}px`; });
  function preview() { const v = text.value.trim() || 'Jane Smith'; fonts.forEach((b) => { b.textContent = v; b.style.color = ink; }); }
  text.addEventListener('input', preview);
  fonts.forEach((b) => b.addEventListener('click', () => { font = b; fonts.forEach((o) => o.setAttribute('aria-checked', String(o === b))); }));
  inks.forEach((b) => b.addEventListener('click', () => { ink = b.dataset.ink; inks.forEach((o) => o.setAttribute('aria-checked', String(o === b))); redraw(); preview(); }));

  function trim(c, pad) {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1 + pad * 2; out.height = y1 - y0 + 1 + pad * 2;
    out.getContext('2d').drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
    return out;
  }
  async function render(pad = 24) {
    const k = 3, c = document.createElement('canvas');
    if (mode === 'draw') {
      const r = canvas.getBoundingClientRect(); c.width = Math.round(r.width * k); c.height = Math.round(r.height * k);
      const g = c.getContext('2d'); strokes.forEach((s) => drawStroke(g, s, k));
    } else {
      const v = text.value.trim(); if (!v) return null;
      const px = Math.round(120 * font.dataset.size * k / 3 * 1.6);
      const spec = `${px}px "${font.dataset.font}"`;
      try { await document.fonts.load(spec, v); } catch (e) {}
      const g0 = c.getContext('2d'); g0.font = spec;
      c.width = Math.ceil(g0.measureText(v).width + px * 1.2); c.height = Math.ceil(px * 2.2);
      const g = c.getContext('2d'); g.font = spec; g.fillStyle = ink; g.textBaseline = 'middle'; g.fillText(v, px * 0.6, c.height / 2);
    }
    return trim(c, pad);
  }
  window.addEventListener('resize', () => { if (mode === 'draw') size(); });
  size(); preview();
  return {
    size: () => { if (mode === 'draw') size(); },
    render,
    empty: () => (mode === 'draw' ? 'Draw your signature in the box first.' : 'Type your name first.'),
    ink: () => ink,
  };
};

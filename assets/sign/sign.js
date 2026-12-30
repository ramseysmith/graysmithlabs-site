// /sign-pdf/: open a PDF, place text, check marks, dates and signatures, download the new file. All of it runs in
// this browser: the only requests are for our own copies of PDF.js (shows the pages) and pdf-lib
// (writes the signature), loaded when a file is picked. Bump ?v= in the page when this changes.
(() => {
  const $ = (id) => document.getElementById(id);
  const LIB = new URL('../lib/', document.currentScript.src).href;
  const MAX_MB = 100;
  const work = $('sp-work'), page = $('sp-page'), view = $('sp-view'), canvas = $('sp-canvas'), msg = $('sp-msg'), dialog = $('sp-dialog');
  const pad = signaturePad();
  let file = null, task = null, doc = null, num = 1, zoom = 1, items = [], drawing = null, turn = 0, ready = null, points = 612, size = 12;

  const TEXT = {
    kind: 'That file is not a PDF. Save it as a PDF first, then choose it again.',
    big: `That PDF is over ${MAX_MB} MB, which is more than a browser can safely handle. Try a smaller copy.`,
    password: 'This PDF needs a password to open, so it cannot be signed here. Ask the sender for a copy without the password.',
    locked: 'The sender locked this PDF against changes, so it cannot be signed here. Ask for an unlocked copy.',
    broken: 'This PDF looks damaged and could not be opened. Download it again from where you got it, then try once more.',
    read: 'The browser could not read that file. If it is in iCloud or another cloud folder, download it to this device first.',
    lib: 'The PDF tools did not load. Check your connection, then choose the file again.',
    save: 'The new copy could not be made from this PDF. Nothing was changed in your file. Printing it to a new PDF and using that copy often works.',
  };
  const IDLE = matchMedia('(pointer: coarse)').matches ? 'Nothing is uploaded.' : 'Or drop the file here. Nothing is uploaded.';
  $('sp-drop').textContent = IDLE;
  const fail = (key) => Object.assign(new Error(key), { key });
  const load = (path) => import(LIB + path).catch(() => { throw fail('lib'); });
  let viewer;
  const pdfjs = () => (viewer ??= load('pdfjs/pdf.min.mjs').then((m) => {
    m.GlobalWorkerOptions.workerSrc = `${LIB}pdfjs/pdf.worker.min.mjs`;
    return m;
  }).catch((e) => { viewer = null; throw e; }));
  const writer = () => load('pdf-lib/pdf-lib.esm.min.js');

  function alertText(text) { $('sp-alert').textContent = text || ''; $('sp-alert').hidden = !text; }
  function close() {
    if (task) task.destroy();
    task = doc = file = ready = null; items.forEach((i) => i.el.remove()); items = []; num = 1; zoom = 1; size = 12;
    $('sp-words').hidden = true; $('sp-text').setAttribute('aria-expanded', 'false');
    work.hidden = true; $('sg-next').hidden = true; $('sp-share').hidden = true;
    $('sp-open').classList.remove('has'); $('sp-pick').textContent = 'Choose a PDF'; $('sp-drop').textContent = IDLE;
  }

  async function open(f) {
    const me = ++turn;
    close(); alertText('');
    $('sp-drop').textContent = 'Opening the PDF…';
    try {
      if (f.size > MAX_MB * 1048576) throw fail('big');
      const data = new Uint8Array(await f.arrayBuffer().catch(() => { throw fail('read'); }));
      const start = String.fromCharCode(...data.subarray(0, 1024));
      if (!start.includes('%PDF')) throw fail(/\.pdf$/i.test(f.name) ? 'broken' : 'kind');
      const sealed = hasCertificate(data);
      const lib = await pdfjs();
      if (me !== turn) return;
      const t = lib.getDocument({ data, cMapUrl: `${LIB}pdfjs/cmaps/`, standardFontDataUrl: `${LIB}pdfjs/standard_fonts/`, wasmUrl: `${LIB}pdfjs/wasm/`, iccUrl: `${LIB}pdfjs/iccs/`, isEvalSupported: false });
      const d = await t.promise.catch((e) => { throw fail(e.name === 'PasswordException' ? 'password' : 'broken'); });
      if (me !== turn) { t.destroy(); return; }
      task = t; doc = d; file = f;
      const info = await d.getMetadata().catch(() => null);
      if (info?.info?.EncryptFilterName) throw fail('locked');
      $('sp-open').classList.add('has'); $('sp-pick').textContent = 'Change file'; $('sp-drop').textContent = f.name;
      work.hidden = false;
      say('Add text or your signature, then drag it into place.');
      $('sp').scrollIntoView({ block: 'start' });
      await show(1);
      // Find out now, not after the work is done, whether this file can be written.
      const { PDFDocument } = await writer();
      const test = await PDFDocument.load(await f.arrayBuffer(), { updateMetadata: false }).catch((e) => { throw fail(/encrypted/i.test(e.message) ? 'locked' : 'save'); });
      if (me === turn && test.getPageCount() !== d.numPages) throw fail('save');
      if (me === turn && sealed) alertText('This PDF already carries a certificate signature. Adding yours changes the file, so that earlier signature will show as no longer valid.');
    } catch (e) {
      if (me !== turn) return;
      close(); alertText(TEXT[e.key] || TEXT.broken);
    }
  }
  function hasCertificate(d) {
    const w = [...'/ByteRange'].map((c) => c.charCodeAt(0));
    for (let i = d.indexOf(w[0]); i >= 0; i = d.indexOf(w[0], i + 1)) if (w.every((c, k) => d[i + k] === c)) return true;
    return false;
  }

  async function show(n) {
    const d = doc;
    num = Math.min(Math.max(1, n), d.numPages);
    $('sp-count').textContent = `Page ${num} of ${d.numPages}`;
    $('sp-prev').disabled = num === 1; $('sp-nextp').disabled = num === d.numPages;
    const want = num, p = await d.getPage(want);
    if (doc !== d || num !== want) return;
    const base = p.getViewport({ scale: 1 });
    points = base.width;
    // A tall page fits the screen height at first; zoom doubles it and the frame scrolls.
    const room = view.clientWidth, fit = Math.min(room, Math.max(280, innerHeight * 0.8 * base.width / base.height));
    const width = Math.floor(fit * zoom), height = Math.round(width * base.height / base.width);
    page.style.width = `${width}px`; page.style.height = `${height}px`;
    items.forEach((i) => { i.el.hidden = i.page !== num; });
    // Cap the picture so a poster sized page does not run a phone out of memory.
    const k = Math.min((window.devicePixelRatio || 1) * width / base.width, Math.sqrt(8e6 / (base.width * base.height)));
    if (drawing) { drawing.cancel(); await drawing.promise.catch(() => {}); }
    if (doc !== d || num !== want) return;
    const vp = p.getViewport({ scale: k });
    canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
    const run = drawing = p.render({ canvas, viewport: vp });
    try { await run.promise; } catch (e) { if (e.name !== 'RenderingCancelledException') throw e; }
    if (drawing === run) drawing = null;
    page.dataset.shown = want;
  }
  const turnTo = (n) => show(n).catch(() => alertText('That page could not be shown, but it stays in the copy you download.'));

  function say(text) { msg.textContent = text; }
  function changed() {
    ready = null; $('sp-share').hidden = true; $('sp-save').disabled = !items.length;
  }
  // Positions are fractions of the page as it is seen, so zoom and resize never move a signature.
  function put(item) {
    item.w = Math.min(Math.max(item.w, item.em ? 5 * item.em / points : 0.04), 1);
    item.h = item.w * item.ratio * page.clientWidth / page.clientHeight;
    if (item.h > 1) { item.w /= item.h; item.h = 1; }
    item.x = Math.min(Math.max(item.x, 0), 1 - item.w); item.y = Math.min(Math.max(item.y, 0), 1 - item.h);
    Object.assign(item.el.style, { left: `${item.x * 100}%`, top: `${item.y * 100}%`, width: `${item.w * 100}%`, height: `${item.h * 100}%` });
  }
  function add(src, ratio, w, name, em) {
    const el = document.createElement('div');
    el.className = em ? 'sp-item sp-word' : 'sp-item'; el.tabIndex = 0; el.setAttribute('role', 'group');
    el.setAttribute('aria-label', `${name}. Arrow keys move it, plus and minus resize it, Delete removes it.`);
    el.innerHTML = `<img alt="" draggable="false"><button class="sp-del" type="button" aria-label="Remove ${name.toLowerCase()}"></button><span class="sp-grip" aria-hidden="true"></span>`;
    el.querySelector('img').src = src;
    // Land in the part of the page that is on screen now, a step lower for each one already there.
    const v = view.getBoundingClientRect(), r = page.getBoundingClientRect();
    const top = Math.max(v.top, 0, r.top), bottom = Math.min(v.bottom, innerHeight, r.bottom);
    const seenY = bottom > top ? ((top + bottom) / 2 - r.top) / r.height : 0.5;
    const seenX = ((Math.max(v.left, r.left) + Math.min(v.right, r.right)) / 2 - r.left) / r.width;
    const item = { el, src, ratio, em, page: num, w: em ? w : w / zoom, x: 0, y: 0 };
    item.x = seenX - item.w / 2; item.y = seenY + 0.05 * (items.filter((i) => i.page === num).length % 6);
    page.appendChild(el); items.push(item); put(item); changed(); drag(item);
    el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    say(`Drag it into place. Pull the corner to resize it.${em && zoom === 1 ? ' Zoom in for small boxes.' : ''}`);
  }
  function drag(item) {
    const { el } = item;
    const remove = () => { el.remove(); items = items.filter((i) => i !== item); changed(); say('Removed.'); };
    el.querySelector('.sp-del').addEventListener('click', remove);
    let from = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.sp-del') || from) return;
      e.preventDefault(); el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId);
      from = { id: e.pointerId, px: e.clientX, py: e.clientY, x: item.x, y: item.y, w: item.w, grip: !!e.target.closest('.sp-grip') };
    });
    el.addEventListener('pointermove', (e) => {
      if (!from || e.pointerId !== from.id) return;
      const dx = (e.clientX - from.px) / page.clientWidth, dy = (e.clientY - from.py) / page.clientHeight;
      if (from.grip) item.w = Math.min(from.w + dx, 1 - item.x);
      else { item.x = from.x + dx; item.y = from.y + dy; }
      put(item); changed();
    });
    // The next words come out at the size these were pulled to.
    const keep = () => { if (item.em) size = item.w * points / item.em; };
    const stop = () => { if (from?.grip) keep(); from = null; };
    el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
    el.addEventListener('keydown', (e) => {
      if (e.target !== el) return;
      const s = e.shiftKey ? 0.03 : 0.005;
      const act = { ArrowLeft: () => { item.x -= s; }, ArrowRight: () => { item.x += s; }, ArrowUp: () => { item.y -= s; }, ArrowDown: () => { item.y += s; }, '+': () => { item.w *= 1.06; }, '=': () => { item.w *= 1.06; }, '-': () => { item.w /= 1.06; }, Delete: remove, Backspace: remove }[e.key];
      if (!act) return;
      e.preventDefault(); act(); if (act !== remove) { put(item); changed(); if ('+=-'.includes(e.key)) keep(); }
    });
  }

  async function sign() {
    const { PDFDocument, degrees } = await writer();
    const out = await PDFDocument.load(await file.arrayBuffer().catch(() => { throw fail('read'); }), { updateMetadata: false });
    const pictures = new Map();
    for (const i of items) {
      if (!pictures.has(i.src)) pictures.set(i.src, await out.embedPng(i.src));
      // PDF.js maps the corners as seen back to the page's own space, which covers rotated and
      // cropped pages; the picture is then turned to match.
      const vp = (await doc.getPage(i.page)).getViewport({ scale: 1 });
      const at = (x, y) => vp.convertToPdfPoint(x * vp.width, y * vp.height);
      const [ax, ay] = at(i.x, i.y + i.h), [bx, by] = at(i.x + i.w, i.y + i.h), [cx, cy] = at(i.x, i.y);
      out.getPage(i.page - 1).drawImage(pictures.get(i.src), {
        x: ax, y: ay, width: Math.hypot(bx - ax, by - ay), height: Math.hypot(cx - ax, cy - ay),
        rotate: degrees(Math.atan2(by - ay, bx - ax) * 180 / Math.PI),
      });
    }
    return new File([await out.save()], `${file.name.replace(/\.pdf$/i, '')}-${items.some((i) => !i.em) ? 'signed' : 'filled'}.pdf`, { type: 'application/pdf' });
  }
  $('sp-save').addEventListener('click', async () => {
    const button = $('sp-save'), me = turn;
    button.disabled = true; say('Making your copy…');
    try {
      const made = ready || await sign();
      if (me !== turn) return;
      ready = made;
      const a = document.createElement('a'); a.href = URL.createObjectURL(made); a.download = made.name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      say(`Saved ${made.name}. On iPhone, find it in the Files app under Downloads.`);
      $('sp-share').hidden = !navigator.canShare?.({ files: [made] });
      // Penvelo is for iPhone and iPad, so an Android phone gets no card.
      if (!/Android/.test(navigator.userAgent)) $('sg-next').hidden = false;
    } catch (e) {
      if (me === turn) say(TEXT[e.key] || TEXT.save);
    } finally { if (me === turn) button.disabled = !items.length; }
  });
  $('sp-share').addEventListener('click', () => { if (ready) navigator.share({ files: [ready] }).catch(() => {}); });

  $('sp-file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) open(f); });
  const box = $('sp');
  box.addEventListener('dragover', (e) => { e.preventDefault(); $('sp-open').classList.add('over'); });
  box.addEventListener('dragleave', () => $('sp-open').classList.remove('over'));
  box.addEventListener('drop', (e) => { e.preventDefault(); $('sp-open').classList.remove('over'); if (e.dataTransfer.files[0]) open(e.dataTransfer.files[0]); });
  $('sp-prev').addEventListener('click', () => turnTo(num - 1));
  $('sp-nextp').addEventListener('click', () => turnTo(num + 1));
  $('sp-zoom').addEventListener('click', async () => {
    const cx = (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth, cy = (view.scrollTop + view.clientHeight / 2) / view.scrollHeight;
    const focus = items.filter((i) => i.page === num).pop();
    zoom = zoom === 1 ? 2.2 : 1;
    $('sp-zoom').textContent = zoom === 1 ? 'Zoom in' : 'Zoom out'; $('sp-zoom').setAttribute('aria-pressed', String(zoom !== 1));
    await turnTo(num);
    view.scrollLeft = (focus ? focus.x + focus.w / 2 : cx) * view.scrollWidth - view.clientWidth / 2;
    view.scrollTop = (focus ? focus.y + focus.h / 2 : cy) * view.scrollHeight - view.clientHeight / 2;
  });
  let wide = 0, wait;
  addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; clearTimeout(wait); wait = setTimeout(() => { if (doc) turnTo(num); }, 200); });

  let saved = null;
  try { saved = sessionStorage.getItem('gl_sig'); } catch (e) {}
  $('sp-saved').hidden = !saved;
  $('sp-add').addEventListener('click', () => { $('sg-msg').textContent = ''; dialog.showModal(); pad.size(); });
  $('sp-close').addEventListener('click', () => dialog.close());
  $('sp-saved').addEventListener('click', () => {
    const im = new Image();
    im.onload = () => { dialog.close(); add(saved, im.height / im.width, 0.36, 'Signature'); };
    im.src = saved;
  });
  $('sp-place').addEventListener('click', async () => {
    const c = await pad.render(6);
    if (!c) { $('sg-msg').textContent = pad.empty(); return; }
    dialog.close(); add(c.toDataURL('image/png'), c.height / c.width, 0.36, 'Signature');
  });
  // Words go in as a picture at a true type size: `em` is the picture's width in letter heights, so
  // the width on the page is em times the size in points.
  function words(text, name) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = '500 64px "Hanken Grotesk", Helvetica, Arial, sans-serif';
    g.font = font; c.width = Math.ceil(g.measureText(text).width) + 12; c.height = 88;
    g.font = font; g.fillStyle = pad.ink(); g.textBaseline = 'middle'; g.fillText(text, 6, 46);
    place(c, name);
  }
  const place = (c, name) => add(c.toDataURL('image/png'), c.height / c.width, c.width / 64 * size / points, name, c.width / 64);
  $('sp-date').addEventListener('click', () => words(new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }), 'Date'));
  $('sp-check').addEventListener('click', () => {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = 64; g.strokeStyle = pad.ink(); g.lineWidth = 9; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(9, 35); g.lineTo(25, 52); g.lineTo(55, 12); g.stroke();
    place(c, 'Check mark');
  });
  const entry = $('sp-entry');
  $('sp-text').addEventListener('click', () => {
    const open = $('sp-words').hidden;
    $('sp-words').hidden = !open; $('sp-text').setAttribute('aria-expanded', String(open));
    if (open) entry.focus();
  });
  $('sp-words').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = entry.value.trim();
    if (!text) { say('Type the words first.'); entry.focus(); return; }
    entry.value = ''; words(text, 'Text');
  });
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  $('sg-next').classList.add(ios ? 'sg-ios' : 'sg-desk');
})();

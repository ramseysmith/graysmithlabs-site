// Every generator prints to the pages it needs and no blank ones. Uses the Google Chrome
// already on the machine (CHROME=/path overrides); skipped where there is none.
//   node --test tools/invoice/print.test.mjs     PDF_DIR=/some/dir keeps the PDFs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
const trades = readdirSync(join(root, 'invoice-generator'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `invoice-generator/${d.name}`);
const PAGES = [['invoice-generator', 'invoice'], ['estimate-generator', 'estimate'], ['receipt-generator', 'receipt'], ['work-order-generator', 'workorder'], ...trades.map((t) => [t, 'invoice'])];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

// Headless Chrome does not always exit after writing the PDF, so wait for the finished
// file and then stop the browser this test started.
function print(args, pdf) {
  return new Promise((done, fail) => {
    const child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', ...args], { stdio: 'ignore' });
    const started = Date.now();
    const timer = setInterval(() => {
      const whole = existsSync(pdf) && readFileSync(pdf, 'latin1').trimEnd().endsWith('%%EOF');
      if (!whole && Date.now() - started < 60000) return;
      clearInterval(timer);
      child.once('exit', () => (whole ? done() : fail(new Error(`no PDF from Chrome: ${pdf}`))));
      if (child.exitCode !== null || child.signalCode) child.emit('exit');
      else child.kill('SIGKILL');
    }, 200);
  });
}

// The saved form is put in localStorage before the page's own scripts run.
function seed(kind, n) {
  const items = Array.from({ length: n }, (_, i) => ({ d: `Line of work ${i + 1}`, q: '2', r: '45.50' }));
  const state = { biz: 'Green Acre', from: '418 Juniper Street', client: 'The Hendersons', to: 'Juniper Street', number: '0001', currency: 'USD', date: '2026-12-21', due: '2027-01-20', tax: '7.5', deposit: '30', depType: 'percent', pay: 'Due when the job is done', notes: 'Materials at cost.', items };
  return `<script>localStorage.setItem('gl-${kind}-v1', ${JSON.stringify(JSON.stringify(state))})</script>`;
}

test('generator PDFs have no blank or wasted pages', { skip: !chrome && 'no Chrome on this machine' }, async () => {
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let file = join(root, normalize(url.pathname));
    if (url.pathname.endsWith('/')) file = join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    let body = readFileSync(file);
    if (url.searchParams.has('n')) body = String(body).replace('<head>', `<head>${seed(url.searchParams.get('kind'), Number(url.searchParams.get('n')))}`);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const dir = process.env.PDF_DIR || mkdtempSync(join(tmpdir(), 'gl-print-'));
  const got = {};
  const want = {};
  try {
    for (const [page, kind] of PAGES) {
      for (const [n, pages] of [[2, 1], [25, 2]]) {
        const name = `${page.replace('/', '-')}-${n}`;
        const pdf = join(dir, `${name}.pdf`);
        // A fresh profile each time, so one page's saved form never reaches the next.
        const profile = mkdtempSync(join(tmpdir(), 'gl-chrome-'));
        rmSync(pdf, { force: true });
        await print([`--user-data-dir=${profile}`, '--no-pdf-header-footer', '--virtual-time-budget=4000', `--print-to-pdf=${pdf}`,
          `http://127.0.0.1:${server.address().port}/${page}/?kind=${kind}&n=${n}`], pdf);
        rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
        got[name] = (readFileSync(pdf, 'latin1').match(/\/Type\s*\/Page\b/g) || []).length;
        want[name] = pages;
      }
    }
  } finally {
    server.close();
    if (!process.env.PDF_DIR) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  console.log(JSON.stringify(got));
  assert.deepEqual(got, want);
});

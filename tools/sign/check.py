"""Signs a three page PDF on /sign-pdf/ at phone size in Chromium and WebKit, then opens the result
with Apple's PDFKit and measures where the ink landed. About a minute, Mac only.

  "$(bash <HQ>/scripts/local/pyenv.sh)" tools/sign/check.py [--url https://graysmithlabs.com] [--out DIR]
"""
import argparse, functools, http.server, os, subprocess, sys, tempfile, threading
from PIL import Image
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.dirname(os.path.dirname(HERE))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); ap.add_argument('--out'); args = ap.parse_args()
out = args.out or tempfile.mkdtemp(prefix='gl-sign-'); os.makedirs(out, exist_ok=True)
fails = []
def ok(good, what):
    print('PASS' if good else 'FAIL', what)
    if not good: fails.append(what)

class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.wasm': 'application/wasm'}
    def log_message(self, *a): pass
base = args.url
if not base:
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=SITE))
    threading.Thread(target=srv.serve_forever, daemon=True).start(); base = f'http://127.0.0.1:{srv.server_port}'

subprocess.run(['node', f'{HERE}/fixtures.mjs', out], check=True)
kit = f'{out}/pdfkit'
subprocess.run(['swiftc', '-O', f'{HERE}/pdfkit.swift', '-o', kit], check=True)
subprocess.run([kit, 'lock', f'{out}/three.pdf', out], check=True)

def ink(png, near):
    """The box of the blue ink in and just around `near`, as fractions of the page."""
    im = Image.open(png).convert('RGB'); w, h = im.size; px = im.load()
    hit = [(x, y) for y in range(int(max(0, near[1] - 0.05) * h), int(min(1, near[3] + 0.05) * h)) for x in range(int(max(0, near[0] - 0.05) * w), int(min(1, near[2] + 0.05) * w)) if px[x, y][2] > px[x, y][0] + 50 and px[x, y][2] > px[x, y][1] + 40]
    if not hit: return None
    xs, ys = [p[0] for p in hit], [p[1] for p in hit]
    return min(xs) / w, min(ys) / h, max(xs) / w, max(ys) / h

def draw(page):
    page.wait_for_selector('#sp-dialog[open]')
    b = page.locator('#sg-canvas').bounding_box()
    page.mouse.move(b['x'] + 40, b['y'] + 130); page.mouse.down()
    for x, y in [(70, 50), (90, 140), (120, 70), (150, 130), (190, 80), (240, 110)]: page.mouse.move(b['x'] + x, b['y'] + y, steps=4)
    page.mouse.up()

def drag_to(page, fx, fy):
    """Drags the newest item so its middle sits at (fx, fy) of the page; returns its box."""
    it = page.locator('.sp-item:not([hidden])').last; it.scroll_into_view_if_needed()
    b, p = it.bounding_box(), page.locator('#sp-page').bounding_box()
    page.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); page.mouse.down()
    page.mouse.move(p['x'] + fx * p['width'], p['y'] + fy * p['height'], steps=6); page.mouse.up()
    page.wait_for_timeout(700)  # smooth scrolling must stop before the two boxes are compared
    b, p = it.bounding_box(), page.locator('#sp-page').bounding_box()
    return ((b['x'] - p['x']) / p['width'], (b['y'] - p['y']) / p['height'], (b['x'] + b['width'] - p['x']) / p['width'], (b['y'] + b['height'] - p['y']) / p['height'])

def at_page(page, n):
    page.wait_for_function(f"document.getElementById('sp-page').dataset.shown == '{n}'", timeout=20000)

with sync_playwright() as pw:
    for name in ('chromium', 'webkit'):
        browser = getattr(pw, name).launch()
        ctx = browser.new_context(viewport={'width': 375, 'height': 667}, device_scale_factor=2, has_touch=True, is_mobile=True, accept_downloads=True,
            user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
        page = ctx.new_page(); errors, sent = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('request', lambda r: sent.append(f'{r.method} {r.url[:90]}') if r.method != 'GET' else None)
        early = []; page.on('request', lambda r: early.append(r.url) if '/assets/lib/' in r.url else None)
        page.goto(f'{base}/sign-pdf/'); page.wait_for_load_state('networkidle')
        ok(not early, f'{name}: no PDF library loads before a file is picked')
        for f, words in (('password.pdf', 'needs a password'), ('locked.pdf', 'locked this PDF'), ('broken.pdf', 'damaged'), ('photo.pdf.txt', 'not a PDF')):
            page.set_input_files('#sp-file', f'{out}/{f}')
            try: page.locator('#sp-alert', has_text=words).wait_for(timeout=20000); good = page.locator('#sp-work').is_hidden()
            except Exception: good = False
            ok(good, f'{name}: {f} gets a plain message')
        page.set_input_files('#sp-file', f'{out}/three.pdf'); at_page(page, 1)
        ok(page.locator('#sp-alert').is_hidden() and page.locator('#sp-save').is_disabled(), f'{name}: opens after the bad files, nothing to download yet')
        if name == 'webkit': page.screenshot(path=f'{out}/{name}-open.png')
        want = {}
        # Page 1: drawn. Page 2: the same signature again. Page 3: typed.
        page.click('#sp-add'); page.click('.sg-ink[data-ink="#1f3a93"]'); draw(page)
        if name == 'webkit': page.screenshot(path=f'{out}/{name}-pad.png')
        page.click('#sp-place'); want[1] = drag_to(page, 200 / 612, 632 / 792)
        page.locator('#sp-page').scroll_into_view_if_needed()
        if name == 'webkit': page.screenshot(path=f'{out}/{name}-placed.png')
        page.click('#sp-nextp'); at_page(page, 2)
        page.click('#sp-add'); page.click('#sp-place'); want[2] = drag_to(page, 0.4, 0.7)
        page.click('#sp-nextp'); at_page(page, 3)
        page.click('#sp-add'); page.click('#tab-type'); page.fill('#sg-text', 'Jane Smith'); page.click('#sp-place')
        page.wait_for_selector('.sp-item:not([hidden])'); want[3] = drag_to(page, 0.6, 0.25)
        page.click('#sp-date'); page.locator('.sp-item:not([hidden])').last.press('Delete')
        # Filling in: words and a check mark on page 1, at 12 points, clear of the signature there.
        page.click('#sp-prev'); at_page(page, 2); page.click('#sp-prev'); at_page(page, 1)
        page.click('#sp-text'); page.click('#sp-words button')
        ok(page.locator('#sp-msg', has_text='Type the words').is_visible(), f'{name}: empty text asks for words')
        page.fill('#sp-entry', '12 Harbor Street'); page.press('#sp-entry', 'Enter'); typed = drag_to(page, 0.6, 0.2)
        ok(page.input_value('#sp-entry') == '' and 0.1 < typed[2] - typed[0] < 0.25, f'{name}: text is placed at form size, {typed[2] - typed[0]:.3f} of the page wide')
        page.click('#sp-check'); tick = drag_to(page, 0.3, 0.3)
        ok(0.01 < tick[2] - tick[0] < 0.03, f'{name}: check mark fits a box, {tick[2] - tick[0]:.3f} of the page wide')
        page.locator('#sp-page').scroll_into_view_if_needed(); page.screenshot(path=f'{out}/{name}-fill.png')
        page.click('#sp-zoom'); page.wait_for_timeout(400)
        wide = page.evaluate('document.documentElement.scrollWidth')
        ok(wide <= 375, f'{name}: fits 375 wide, zoomed in too ({wide})')
        with page.expect_download(timeout=30000) as d: page.click('#sp-save')
        made = f'{out}/{name}.pdf'; d.value.save_as(made)
        ok(d.value.suggested_filename == 'three-signed.pdf', f'{name}: downloads {d.value.suggested_filename}')
        page.wait_for_selector('#sg-next:not([hidden])')
        link = page.locator('#sg-next a.sb-apple').get_attribute('href')
        ok(page.locator('#sg-next a.sb-apple').is_visible() and 'ct=sign-pdf' in link, f'{name}: Penvelo badge after the download, {link}')
        n = subprocess.run([kit, 'draw', made, f'{out}/{name}'], capture_output=True, text=True).stdout.strip()
        ok(n == '3', f'{name}: signed file reopens in PDFKit with {n} pages')
        for p, w in want.items():
            got = ink(f'{out}/{name}-{p}.png', w)
            # The picture has a small clear margin, so the ink sits just inside the box it was given.
            good = got and all(abs(g - x) < 0.035 for g, x in zip(got, w))
            ok(good, f'{name}: page {p} ink {got and [round(v, 3) for v in got]} in box {[round(v, 3) for v in w]}')
        dark = Image.open(f'{out}/{name}-1.png').convert('L'); dw, dh = dark.size
        for what, w in (('text', typed), ('check mark', tick)):
            part = dark.crop((int(w[0] * dw), int(w[1] * dh), int(w[2] * dw) + 1, int(w[3] * dh) + 1))
            ok(part.getextrema()[0] < 150, f'{name}: the {what} is in the file where it was put')
        page.set_input_files('#sp-file', f'{out}/three.pdf'); at_page(page, 1); page.click('#sp-check')
        with page.expect_download(timeout=30000) as d: page.click('#sp-save')
        ok(d.value.suggested_filename == 'three-filled.pdf', f'{name}: no signature downloads {d.value.suggested_filename}')
        ok(not sent, f'{name}: nothing sent {sent}'); ok(not errors, f'{name}: no errors {errors[:4]}')
        # The signature maker shares the pad and hands its signature over in the same tab.
        page.goto(f'{base}/signature-maker/'); page.click('#tab-type'); page.fill('#sg-text', 'Jane Smith')
        with page.expect_download() as d: page.click('#sg-download')
        page.click('#sg-pdf a'); page.set_input_files('#sp-file', f'{out}/three.pdf'); at_page(page, 1)
        page.click('#sp-add'); page.click('#sp-saved'); page.wait_for_selector('.sp-item')
        ok(d.value.suggested_filename == 'signature.png', f'{name}: signature maker still saves a PNG and hands it to the signer')
        browser.close()
print(f'files in {out}'); print('PASS sign' if not fails else f'FAIL sign: {len(fails)}'); sys.exit(bool(fails))

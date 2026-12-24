"""Render check: loads pages in a real browser at phone and desktop widths and fails on
what only a render shows: sideways scroll, and row items drawn over each other
(the home hero icon stack sat on its own caption at 375 wide, Dec 24 2026).

  PY="$(bash ../graysmith_labs_agent/scripts/local/pyenv.sh)"   # Python with Playwright
  $PY tools/doctor/render.py                 # the key pages, 375 and 1280 wide
  $PY tools/doctor/render.py /apps/drift.html /guides/   # just these pages
  $PY tools/doctor/render.py --shots DIR     # also save full page shots (sips -Z 900 before reading one)

Serves the repo itself on a free port; exit 1 on any finding.
"""
import http.server, socketserver, sys, threading, os, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
KEY = ["/", "/apps/", "/apps/drift.html", "/apps/celebriday.html", "/apps/blitztap.html", "/apps/penvelo.html",
       "/apps/saybright.html", "/apps/tubtender.html", "/apps/tallyhand.html", "/guides/",
       "/best/", "/best/invoice-apps.html", "/holidays/", "/invoice-generator/", "/hot-tub-calculator/",
       "/days-until-new-year/", "/about.html", "/press/"]
WIDTHS = [375, 440, 1032, 1280]

JS = """() => {
  const out = [];
  const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.width > 4 && r.height > 4; };
  const name = (el) => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '');
  for (const box of document.querySelectorAll('body *')) {
    const s = getComputedStyle(box);
    if (!/flex/.test(s.display) || /column/.test(s.flexDirection) || !vis(box)) continue;
    const kids = [...box.children].filter((k) => vis(k) && !/absolute|fixed|sticky/.test(getComputedStyle(k).position));
    for (let i = 0; i < kids.length - 1; i++) {
      const a = kids[i], b = kids[i + 1];
      if (parseFloat(getComputedStyle(b).marginLeft) < 0 || parseFloat(getComputedStyle(a).marginRight) < 0) continue; // a drawn stack
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      // what is painted can be wider than the box when the box was shrunk under its content
      const right = Math.max(ra.right, ...[...a.querySelectorAll('*')].filter(vis).map((e) => e.getBoundingClientRect().right));
      const x = Math.min(right, rb.right) - Math.max(ra.left, rb.left);
      const y = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (x > 6 && y > 6 && getComputedStyle(a).overflow === 'visible') out.push(`${name(a)} is drawn ${Math.round(x)} px over ${name(b)} in ${name(box)}`);
    }
  }
  // Phones: an app page shows its store button and a real screen in the first 812 px (HQ docs/design/refs/site.md).
  const hero = document.querySelector('.app-hero');
  if (hero && innerWidth <= 440) {
    const badge = hero.querySelector('.store-badges a'), shot = hero.querySelector('.phones img');
    if (!badge || badge.getBoundingClientRect().bottom + scrollY > 812) out.push('the store button is below the first 812 px');
    if (!shot || shot.getBoundingClientRect().top + scrollY > 760) out.push('no real screen in the first 812 px');
  }
  if (/^Directory listing/.test(document.title)) out.push('a folder with no index page (a 404 on the live site)');
  const side = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (side > 1) out.push(`page scrolls sideways by ${side} px`);
  return [...new Set(out)];
}"""

def main():
    args = sys.argv[1:]
    shots = None
    if "--shots" in args:
        i = args.index("--shots"); shots = args[i + 1]; del args[i:i + 2]; os.makedirs(shots, exist_ok=True)
    pages = args or KEY
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = functools.partial(Quiet, directory=ROOT)
    srv = socketserver.TCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    bad = 0
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for w in WIDTHS:
            for p in pages:
                pg = b.new_page(viewport={"width": w, "height": 900}, reduced_motion="reduce")
                pg.goto(base + p, wait_until="load")
                pg.wait_for_timeout(300)
                found = pg.evaluate(JS)
                for f in found:
                    bad += 1; print(f"FAIL {p} at {w}: {f}")
                if shots:
                    pg.screenshot(path=os.path.join(shots, f"{p.strip('/').replace('/', '_') or 'home'}-{w}.png"), full_page=True)
                pg.close()
        b.close()
    srv.shutdown()
    print(f"Render check: {len(pages)} pages at {', '.join(map(str, WIDTHS))} wide, {bad} findings")
    sys.exit(1 if bad else 0)

main()

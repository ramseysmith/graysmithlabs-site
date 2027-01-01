#!/usr/bin/env python3
"""Makes the printable national day calendar of one year: a 12 page PDF, one PDF a month and the preview picture.
Run with HQ's python: "$(bash scripts/local/pyenv.sh)" tools/printables/national-days.py 2027
The sheets come from tools/holidays/printable.mjs. Stops when a month does not fit its page or a cell cuts a name."""
import subprocess, sys, tempfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
year = int(sys.argv[1])
out = ROOT / "assets/printables"
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    subprocess.run(["node", str(ROOT / "tools/holidays/printable.mjs"), "--sheets", str(year), tmp], check=True)
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 979, "height": 740}, device_scale_factor=2)
    for f in sorted(Path(tmp).glob("*.html")):
        pg.goto(f.as_uri(), wait_until="load")
        tall = pg.evaluate("[...document.querySelectorAll('section')].filter(s => s.scrollHeight > s.clientHeight + 1 || [...s.querySelectorAll('p')].some(x => x.scrollWidth > x.clientWidth + 1)).map(s => s.querySelector('h1').textContent)")
        bad = pg.evaluate("[...document.images].filter(i => !i.naturalWidth).length")
        if tall or bad:
            sys.exit(f"{f.name}: does not fit {tall}, {bad} drawings missing")
        pg.pdf(path=str(out / f"{f.stem}.pdf"), prefer_css_page_size=True, print_background=True)
        if f.stem == f"national-day-calendar-january-{year}":
            png = Path(tmp) / "jan.png"
            pg.evaluate("document.body.style.padding='14px 16px'")
            pg.screenshot(path=str(png), full_page=True)
            im = Image.open(png).convert("RGB")
            im.resize((1400, round(im.height * 1400 / im.width)), Image.LANCZOS).save(out / f"national-day-calendar-{year}.webp", quality=82)
            print("preview", 1400, round(im.height * 1400 / im.width))
    b.close()
for f in sorted(out.glob(f"national-day-calendar*{year}.*")):
    print(f.name, f"{f.stat().st_size // 1024} KB")

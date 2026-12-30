"""Dragging and moving lines and the live total on the generators, in a real browser.
  python3 tools/invoice/lines_test.py      (needs Playwright for Python and its Chromium)
  SHOTS=/some/dir keeps two screenshots."""
import functools, json, os, re, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
SHOTS = os.environ.get('SHOTS')


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % server.server_address[1]
failed = []


def check(name, ok, got=''):
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  got ' + repr(got)))
    if not ok:
        failed.append(name)


def seed(key, items, **more):
    state = dict(biz='Green Acre', client='Hendersons', number='1', currency='USD', date='2026-12-21',
                 due='2027-01-20', tax='', deposit='', depType='percent', pay='', notes='', items=items)
    state.update(more)
    # Only fills an empty browser, so a reload reads what the page saved itself.
    return 'if(!localStorage.getItem(%s))localStorage.setItem(%s,%s)' % (
        json.dumps(key), json.dumps(key), json.dumps(json.dumps(state)))


THREE = [dict(d=d, q='1', r=r) for d, r in (('Alpha', '10'), ('Bravo', '20'), ('Charlie', '30'))]
form = lambda p: p.eval_on_selector_all('#ig-items input[data-k="d"]', 'e=>e.map(x=>x.value)')
sheet = lambda p: p.eval_on_selector_all('#ig-sheet .inv-items tbody tr td:first-child', 'e=>e.map(x=>x.textContent)')
nums = lambda p: p.eval_on_selector_all('#ig-items [data-k="d"]', 'e=>e.map(x=>x.dataset.i)')
printed = lambda p: p.inner_text('#ig-sheet .inv-totals tr.g td:last-child')
# What the live total reads: the number-flow value once it has loaded, else the plain text.
LIVE = '''() => { const f = document.querySelector('.ig-live number-flow');
  return f ? new Intl.NumberFormat(f.locales, f.format).format(f.value) : document.querySelector('.ig-live b').textContent }'''
C = ['Charlie', 'Alpha', 'Bravo']

with sync_playwright() as pw:
    browser = pw.chromium.launch()

    def open_page(path, key, items, touch=False, width=375, block=False, motion='no-preference', **more):
        ctx = browser.new_context(viewport={'width': width, 'height': 812}, has_touch=touch, is_mobile=touch,
                                  reduced_motion=motion)
        ctx.add_init_script(seed(key, items, **more))
        ctx.add_init_script('window.__cls=0;new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)'
                            'window.__cls+=e.value})).observe({type:"layout-shift",buffered:true})')
        ctx.route(re.compile(r'^(?!http://127\.0\.0\.1).*'), lambda r: r.abort())
        if block:
            ctx.route('**/assets/lib/**', lambda r: r.abort())
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(BASE + path + '/')
        page.wait_for_load_state('networkidle')
        return page, errors

    def centre(page, sel):
        b = page.locator(sel).bounding_box()
        return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2

    def drag(page, touch):
        page.wait_for_selector('#ig-items.ig-drag')
        page.locator('.ig-item').nth(2).evaluate('e=>e.scrollIntoView({block:"center",behavior:"instant"})')
        x, y = centre(page, '.ig-item >> nth=2 >> .ig-grip')
        first = page.locator('.ig-item').nth(0).bounding_box()
        end = first['y'] + 10
        if touch:
            cdp = page.context.new_cdp_session(page)
            send = lambda kind, yy: cdp.send('Input.dispatchTouchEvent', {
                'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': yy}]})
            send('touchStart', y)
            page.wait_for_timeout(350)
            for n in range(1, 21):
                send('touchMove', y + (end - y) * n / 20)
                page.wait_for_timeout(30)
            page.wait_for_timeout(200)
            send('touchEnd', end)
        else:
            page.mouse.move(x, y)
            page.mouse.down()
            for n in range(1, 21):
                page.mouse.move(x, y + (end - y) * n / 20)
                page.wait_for_timeout(30)
            page.wait_for_timeout(200)
            page.mouse.up()
        page.wait_for_timeout(700)

    for path, key in (('invoice-generator', 'gl-invoice-v1'), ('work-order-generator', 'gl-workorder-v1')):
        for touch in (False, True):
            name = '%s %s drag' % (path, 'touch' if touch else 'mouse')
            p, errors = open_page(path, key, THREE, touch=touch)
            drag(p, touch)
            check(name + ': form', form(p) == C, form(p))
            check(name + ': preview', sheet(p) == C, sheet(p))
            check(name + ': numbered', nums(p) == ['0', '1', '2'], nums(p))
            p.emulate_media(media='print')
            check(name + ': print', sheet(p) == C and p.locator('#ig-sheet').is_visible()
                  and not p.locator('#ig-form').is_visible(), sheet(p))
            p.emulate_media(media='screen')
            p.locator('[data-k="d"]').nth(0).press_sequentially(' x')
            check(name + ': typing after a drag', sorted(sheet(p)) == sorted(form(p)), [form(p), sheet(p)])
            after = form(p)
            drag(p, touch)
            check(name + ': second drag', form(p) == [after[2], after[0], after[1]] and sheet(p) == form(p), form(p))
            after = form(p)
            p.reload()
            p.wait_for_load_state('networkidle')
            check(name + ': reload keeps order', form(p) == after and sheet(p) == after, form(p))
            check(name + ': no errors', not errors, errors)
            p.context.close()

    p, errors = open_page('invoice-generator', 'gl-invoice-v1', THREE)
    up = p.get_by_role('button', name='Move line 3 up')
    up.focus()
    p.keyboard.press('Enter')
    check('keyboard up: order', form(p) == ['Alpha', 'Charlie', 'Bravo'] and sheet(p) == form(p), form(p))
    p.keyboard.press('Enter')
    check('keyboard up twice: order', form(p) == C and sheet(p) == C, form(p))
    at = p.evaluate('document.activeElement.getAttribute("aria-label")')
    check('keyboard: focus moves to Down at the top', at == 'Move line 1 down', at)
    p.keyboard.press('Space')
    check('keyboard down', form(p) == ['Alpha', 'Charlie', 'Bravo'], form(p))
    check('keyboard: ends disabled', p.get_by_role('button', name='Move line 1 up').is_disabled()
          and p.get_by_role('button', name='Move line 3 down').is_disabled())
    p.get_by_role('button', name='Remove item 2').click()
    check('remove after a move', form(p) == ['Alpha', 'Bravo'] and sheet(p) == form(p), form(p))
    p.get_by_role('button', name='Remove item 2').click()
    check('one line hides the move row', not p.locator('.ig-move').is_visible())
    p.click('#ig-add')
    check('add brings it back', p.locator('.ig-move').count() == 2 and p.locator('.ig-move').first.is_visible())
    check('keyboard: no errors', not errors, errors)
    p.context.close()

    p, errors = open_page('invoice-generator', 'gl-invoice-v1', THREE[:1])
    had = p.evaluate('!!window.IGSortable')
    p.click('#ig-add')
    p.wait_for_selector('#ig-items.ig-drag')
    check('dnd-kit loads only with a second line', not had and p.evaluate('!!window.IGSortable'), had)
    p.context.close()

    p, errors = open_page('invoice-generator', 'gl-invoice-v1', THREE, block=True)
    check('blocked: no drag handle', not p.locator('.ig-grip').first.is_visible())
    p.get_by_role('button', name='Move line 3 up').click()
    check('blocked: buttons still move', form(p) == ['Alpha', 'Charlie', 'Bravo'] and sheet(p) == form(p), form(p))
    p.locator('[data-k="r"]').nth(0).fill('1000')
    check('blocked: plain total', p.locator('.ig-live number-flow').count() == 0 and p.evaluate(LIVE) == printed(p)
          and printed(p) == '$1,050.00', p.evaluate(LIVE))
    check('blocked: no errors', not errors, errors)
    p.context.close()

    for path, key in (('invoice-generator', 'gl-invoice-v1'), ('estimate-generator', 'gl-estimate-v1'),
                      ('receipt-generator', 'gl-receipt-v1'), ('work-order-generator', 'gl-workorder-v1')):
        for cur in ('USD', 'EUR', 'JPY'):
            p, errors = open_page(path, key, THREE, currency=cur, tax='8.25', deposit='30')
            p.wait_for_selector('.ig-live number-flow')
            a = [p.evaluate(LIVE), printed(p)]
            p.locator('[data-k="r"]').nth(1).fill('1234.57')
            b = [p.evaluate(LIVE), printed(p)]
            check('%s %s total' % (path, cur), a[0] == a[1] and b[0] == b[1] and a != b and not errors, [a, b, errors])
            p.context.close()
    p, errors = open_page('estimate-generator', 'gl-estimate-v1', THREE, tax='5', deposit='30')
    p.select_option('select[name="currency"]', 'EUR')
    check('currency change follows', p.evaluate(LIVE) == printed(p) and '\u20ac' in printed(p), p.evaluate(LIVE))
    p.context.close()

    # Screen readers: nothing while typing, one reading after a pause.
    p, errors = open_page('invoice-generator', 'gl-invoice-v1', THREE)
    p.locator('[data-k="r"]').nth(0).press_sequentially('55', delay=200)
    early = p.inner_text('.ig-said')
    p.wait_for_timeout(1500)
    said = p.text_content('.ig-said')
    check('total is read after a pause only', early == '' and said == 'Amount due ' + printed(p), [early, said])
    check('preview is not read on every key', p.get_attribute('#ig-sheet', 'aria-live') is None)
    p.context.close()

    for motion in ('no-preference', 'reduce'):
        p, errors = open_page('invoice-generator', 'gl-invoice-v1', THREE, motion=motion)
        p.wait_for_selector('.ig-live number-flow')
        p.locator('[data-k="r"]').nth(0).fill('98765')
        n = p.evaluate('document.querySelector("number-flow").shadowRoot.getAnimations().length')
        check('%s: total %s' % (motion, 'stays still' if motion == 'reduce' else 'rolls'), (n == 0) == (motion == 'reduce'), n)
        p.context.close()

    for path, key in (('invoice-generator', 'gl-invoice-v1'), ('work-order-generator', 'gl-workorder-v1'),
                      ('invoice-generator/lawn-care', 'gl-invoice-v1')):
        heights = {}
        for block in (True, False):
            p, errors = open_page(path, key, THREE, block=block)
            p.wait_for_timeout(500)
            heights[block] = p.evaluate('[document.querySelector("#ig-add").parentNode, document.querySelector("#ig-items")]'
                                        '.map(e=>Math.round(e.getBoundingClientRect().height))')
            cls, wide = p.evaluate('window.__cls'), p.evaluate('document.documentElement.scrollWidth')
            if not block:
                check('%s 375: no layout shift when the libraries arrive' % path,
                      heights[True] == heights[False] and cls < 0.01 and wide <= 375, [heights, cls, wide])
            p.context.close()

    if SHOTS:
        for width in (375, 1280):
            p, errors = open_page('invoice-generator', 'gl-invoice-v1', THREE, width=width)
            p.wait_for_selector('.ig-live number-flow')
            p.wait_for_timeout(600)
            p.locator('#ig-items').evaluate('e=>e.scrollIntoView({block:"start",behavior:"instant"})')
            p.screenshot(path=os.path.join(SHOTS, 'lines-%d.png' % width))
            p.context.close()
    browser.close()

server.shutdown()
print('FAIL %d' % len(failed) if failed else 'PASS all')
sys.exit(1 if failed else 0)

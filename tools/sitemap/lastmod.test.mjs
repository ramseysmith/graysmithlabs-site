import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stamp, fileOf, missing, stripLastmod } from './lastmod.mjs';

const xml = `<urlset>
  <url><loc>https://graysmithlabs.com/</loc></url>
  <url><loc>https://graysmithlabs.com/holidays/march-14.html</loc><lastmod>2026-01-01</lastmod></url>
  <url><loc>https://graysmithlabs.com/best/</loc></url>
  <url><loc>https://graysmithlabs.com/gone.html</loc></url>
</urlset>`;
const dates = { 'index.html': '2026-12-19', 'holidays/march-14.html': '2026-12-21', 'best/index.html': '2026-12-18' };

test('urls map to their page files', () => {
  assert.equal(fileOf('https://graysmithlabs.com/'), 'index.html');
  assert.equal(fileOf('https://graysmithlabs.com/best/'), 'best/index.html');
  assert.equal(fileOf('https://graysmithlabs.com/holidays/march-14.html'), 'holidays/march-14.html');
});

test('stamp sets or replaces lastmod and leaves a url with no page file bare', () => {
  const out = stamp(xml, (f) => dates[f] || null);
  assert.match(out, /<loc>https:\/\/graysmithlabs\.com\/<\/loc><lastmod>2026-12-19<\/lastmod>/);
  assert.match(out, /march-14\.html<\/loc><lastmod>2026-12-21<\/lastmod>/);
  assert.doesNotMatch(out, /2026-01-01/);
  assert.deepEqual(missing(out), ['https://graysmithlabs.com/gone.html']);
  assert.equal(stamp(out, (f) => dates[f] || null), out, 'stamping twice changes nothing');
  assert.equal(stripLastmod(out).includes('lastmod'), false);
});

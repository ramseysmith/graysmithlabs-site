import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stamp, fileOf, missing, stripLastmod, textDates, words, distance, MIN_WORDS } from './lastmod.mjs';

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

const page = (text, footer = 'Apps', card = 'Get it') => `<html><body><nav>Home</nav><main><p>${text}</p><aside class="guide-app">${card}</aside></main><footer>${footer}</footer></body></html>`;
const many = (word) => Array.from({ length: MIN_WORDS }, (_, i) => `${word}${i}`).join(' ');

test('footers, menus and app cards are not the page text', () => {
  assert.equal(distance(words(page('one two')), words(page('one two', many('foot'), many('card')))), 0);
  assert.equal(distance(words(page('one two')), words(page('one three'))), 2);
});

test('a sitewide edit keeps the date, a real rewrite moves it, small edits add up', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lastmod-'));
  const git = (args, day) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { env: { ...process.env, GIT_AUTHOR_DATE: `${day}T12:00:00Z`, GIT_COMMITTER_DATE: `${day}T12:00:00Z` } });
  const commit = (day, html) => { fs.writeFileSync(path.join(dir, 'a.html'), html); git(['add', 'a.html'], day); git(['commit', '-qm', day], day); };
  const read = () => textDates(dir, ['a.html'], '2026-12-30').get('a.html');
  git(['init', '-q'], '2026-12-01');
  commit('2026-12-01', page('start'));
  commit('2026-12-05', page('start', many('footer')));
  assert.equal(read(), '2026-12-01');
  commit('2026-12-10', page(`start ${many('new')}`, 'x'));
  assert.equal(read(), '2026-12-10');
  const half = many('more').split(' ').slice(0, 15);
  commit('2026-12-12', page(`start ${many('new')} ${half.join(' ')}`));
  assert.equal(read(), '2026-12-10');
  commit('2026-12-14', page(`start ${many('new')} ${many('more')}`));
  assert.equal(read(), '2026-12-12');
  fs.writeFileSync(path.join(dir, 'a.html'), page(many('uncommitted')));
  assert.equal(read(), '2026-12-30');
});

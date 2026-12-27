// Sitemap lastmod (HQ Backlog item "Sitemap lastmod on every page", Dec 21 2026). Google had no
// signal that 131 day pages got a 300 word story on Dec 20, because no <url> carried a lastmod.
// The date is when the page's own words last really changed, never the build date and never a
// sitewide edit. Dec 26 2026: the file's last commit was used, so footer, banner and style commits
// that touch 500 files left 253 of 254 pages saying Dec 25 or 26, and Google ignores dates it cannot
// trust (its sitemap guide: a footer or sidebar edit is not a change). Now only the text inside
// <main> counts, without app cards, and it must differ from today's text by MIN_WORDS words added
// or removed. Older versions are compared with the current one, so small edits add up. A page
// changed in the working tree and not yet committed carries today's date when the change is that
// big. Dates are UTC, like the GitHub Actions commits, so a check run after the commit agrees.
//
//   node tools/sitemap/lastmod.mjs            stamp sitemap.xml in place
//   node tools/sitemap/lastmod.mjs --check    fail when any <url> has no lastmod
//
// Every sitemap writer (tools/holidays/build.mjs, tools/best/build.mjs, tools/guides/build.mjs)
// calls stampFile() after it writes, so the stamp survives each rebuild.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGIN = 'https://graysmithlabs.com';
const git = (site, args) => execFileSync('git', ['-C', site, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);

export function fileOf(loc) {
  let rel = loc.startsWith(ORIGIN) ? loc.slice(ORIGIN.length) : loc;
  rel = rel.replace(/^\//, '').replace(/[?#].*$/, '');
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  return rel;
}

export const MIN_WORDS = 25;
// pages whose whole point is a small daily change: any commit counts
const DAILY = new Set(['holidays/index.html']);

// Pure: the words a reader came for: <main> without app cards, menus, footers, code or drawings
export function words(html) {
  const main = html.match(/<main\b[\s\S]*<\/main>/)?.[0] ?? html.match(/<body\b[\s\S]*<\/body>/)?.[0] ?? html;
  const text = main
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(aside|nav|footer|script|style|svg)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  const bag = new Map();
  for (const w of text.toLowerCase().split(/\s+/)) if (w) bag.set(w, (bag.get(w) || 0) + 1);
  return bag;
}

// Pure: words added plus words removed between two versions
export function distance(a, b) {
  let n = 0;
  for (const [w, c] of a) n += Math.max(0, c - (b.get(w) || 0));
  for (const [w, c] of b) n += Math.max(0, c - (a.get(w) || 0));
  return n;
}

// every committed version of each file, newest first: { blob, day }
export function gitVersions(site) {
  const versions = new Map();
  let day = null;
  for (const line of git(site, ['log', '--format=%x00%ct', '--raw', '--no-abbrev', '--no-renames']).split('\n')) {
    if (line.startsWith('\0')) { day = utcDay(Number(line.slice(1)) * 1000); continue; }
    const m = line.match(/^:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) ([A-Z])\t(.+)$/);
    if (!m || !m[3].endsWith('.html')) continue;
    if (!versions.has(m[3])) versions.set(m[3], []);
    versions.get(m[3]).push({ blob: m[2] === 'D' ? null : m[1], day });
  }
  return versions;
}

function readBlobs(site, ids) {
  const out = new Map();
  if (!ids.length) return out;
  const buf = execFileSync('git', ['-C', site, 'cat-file', '--batch'], { input: ids.join('\n') + '\n', maxBuffer: 1 << 30 });
  let at = 0;
  while (at < buf.length) {
    const nl = buf.indexOf(10, at);
    const [id, , size] = buf.toString('utf8', at, nl).split(' ');
    out.set(id, buf.toString('utf8', nl + 1, nl + 1 + Number(size)));
    at = nl + 1 + Number(size) + 1;
  }
  return out;
}

// The day each file's text became what it is now. One batch of blobs per step back in history,
// only for files still unsettled, so most pages stop after a few versions.
export function textDates(site, files, today) {
  const versions = gitVersions(site);
  const dates = new Map();
  let open = [];
  for (const file of files) {
    const abs = path.join(site, file);
    if (!fs.existsSync(abs)) continue;
    const html = fs.readFileSync(abs, 'utf8');
    open.push({ file, now: words(html), list: versions.get(file) || [], raw: html });
    dates.set(file, today);
  }
  for (let step = 0; open.length; step += 1) {
    open = open.filter((f) => f.list[step]?.blob);
    const blobs = readBlobs(site, [...new Set(open.map((f) => f.list[step].blob))]);
    open = open.filter((f) => {
      const html = blobs.get(f.list[step].blob);
      const same = DAILY.has(f.file) ? html === f.raw : distance(f.now, words(html)) < MIN_WORDS;
      if (same) dates.set(f.file, f.list[step].day);
      return same;
    });
  }
  return dates;
}

// Pure: every <url> gets <lastmod> from dateOf(file); a url whose file has no date keeps none.
export function stamp(xml, dateOf) {
  return xml.replace(/<url><loc>([^<]+)<\/loc>(?:<lastmod>[^<]*<\/lastmod>)?<\/url>/g, (m, loc) => {
    const d = dateOf(fileOf(loc));
    return d ? `<url><loc>${loc}</loc><lastmod>${d}</lastmod></url>` : `<url><loc>${loc}</loc></url>`;
  });
}

export const missing = (xml) => [...xml.matchAll(/<url><loc>([^<]+)<\/loc><\/url>/g)].map((m) => m[1]);
export const stripLastmod = (xml) => xml.replace(/<lastmod>[^<]*<\/lastmod>/g, '');

export function stampFile(site, { today = utcDay(Date.now()) } = {}) {
  const file = path.join(site, 'sitemap.xml');
  const before = fs.readFileSync(file, 'utf8');
  const files = [...before.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => fileOf(m[1]));
  const dates = textDates(site, files, today);
  const dateOf = (rel) => dates.get(rel) || null;
  const after = stamp(before, dateOf);
  if (after !== before) fs.writeFileSync(file, after);
  return missing(after);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  if (process.argv.includes('--check')) {
    const miss = missing(fs.readFileSync(path.join(site, 'sitemap.xml'), 'utf8'));
    if (miss.length) { console.log(`sitemap: ${miss.length} url(s) without lastmod, first ${miss[0]}`); process.exit(1); }
    console.log('sitemap: every url has a lastmod');
  } else {
    const miss = stampFile(site);
    console.log(`sitemap stamped${miss.length ? `; ${miss.length} url(s) have no page file: ${miss.slice(0, 3).join(', ')}` : ''}`);
  }
}

// Sitemap lastmod (HQ Backlog item "Sitemap lastmod on every page", Dec 21 2026). Google had no
// signal that 131 day pages got a 300 word story on Dec 20, because no <url> carried a lastmod.
// The date is when the page's file last changed in git, never the build date (a build date on
// every page teaches Google to ignore it). A page changed in the working tree and not yet committed
// (a build that the workflow is about to commit) carries today's date. Dates are UTC, like the
// GitHub Actions commits, so a check run after the commit sees the same dates.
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

// last commit time per file (one pass over history) and the files changed but not committed
export function gitDates(site) {
  const dates = new Map();
  let when = null;
  for (const line of git(site, ['log', '--format=%x00%ct', '--name-only']).split('\n')) {
    if (line.startsWith('\0')) { when = Number(line.slice(1)) * 1000; continue; }
    if (line && when && !dates.has(line)) dates.set(line, utcDay(when));
  }
  const dirty = new Set(git(site, ['status', '--porcelain', '--untracked-files=all']).split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^.* -> /, '')));
  return { dates, dirty };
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
  const { dates, dirty } = gitDates(site);
  const dateOf = (rel) => (dirty.has(rel) && fs.existsSync(path.join(site, rel)) ? today : dates.get(rel) || null);
  const before = fs.readFileSync(file, 'utf8');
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

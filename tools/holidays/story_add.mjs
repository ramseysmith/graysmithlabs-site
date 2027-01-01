#!/usr/bin/env node
// Adds sourced day page stories without running editorial.mjs.
//
//   node tools/holidays/story_add.mjs stories.json [--index]
//   node tools/holidays/story_add.mjs --thin    (the queue: indexed pages still under 300 story words)
//   node tools/holidays/story_add.mjs --moving  (days that change date, under 300 words)
//
// stories.json: { "1-31|Backwards Day": { "story": "...", "ways": ["..."], "src": "https://..." } }
// The key is "month-day|name", the name exactly as in verification.json, or
// "moving|name" for a day that changes date each year, named as in holidays/data.json.
//
// Why: editorial.mjs rereads the whole CelebriDay clone, so whenever the app's art
// or data moved it rewrites hundreds of SVGs and day pages that have nothing to do
// with the new stories (Dec 20 2026: 380 pages and 37 new SVGs, all reverted).
// This writes only the new keys into stories-site.json and editorial.json, records
// storySource in verification.json and, with --index, adds the day to indexed.json
// keep. One call does all of it: node tools/holidays/chain.mjs story.json. By hand, rebuild as holidays.yml does: build.mjs --site ., ics-check.mjs,
// tools/links/seasonal.mjs, tools/links/tag.mjs. git status must list only the
// edited day pages, sitemap.xml and these four files.
import fs from "node:fs";
import path from "node:path";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const file = process.argv[2];
// --thin: the work queue. Indexed day pages (no noindex in the built page) whose
// longest story is under 300 words, starting with the next date ahead of today.
if (file === "--thin") {
  const SITE = path.join(HERE, "../..");
  const MON = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const E = JSON.parse(fs.readFileSync(path.join(HERE, "editorial.json"), "utf8")).story;
  const V = JSON.parse(fs.readFileSync(path.join(HERE, "verification.json"), "utf8"));
  const best = {};
  const live = new Set(V.filter((r) => r.status === "verified").map((r) => `${r.month}-${r.day}|${r.name}`));
  for (const [k, v] of Object.entries(E)) {
    const m = k.match(/^(\d+)-(\d+)\|/); if (!m) continue;
    if (!live.has(k)) continue; // an unchecked name is not on the page, so its story does not count
    const w = String(v?.story ?? v ?? "").split(/\s+/).filter(Boolean).length;
    const s = `${MON[m[1] - 1]}-${m[2]}`; best[s] = Math.max(best[s] || 0, w);
  }
  const now = new Date(), today = now.getMonth() * 31 + now.getDate();
  // A day that changes date gives its story to the page it lands on next, so that page is
  // not thin this year (Jan 1 2027: three May and April pages were listed wrongly).
  const api = path.join(SITE, "holidays/api"), iso = now.toLocaleDateString("en-CA"), lands = new Set();
  const moving = Object.entries(E).filter(([k]) => k.startsWith("moving|"))
    .map(([k, v]) => [JSON.stringify(k.slice(7)), String(v?.story ?? v ?? "").split(/\s+/).filter(Boolean).length]);
  for (const f of fs.readdirSync(api).filter((x) => /^\d{4}-\d\d-\d\d\.json$/.test(x)).sort()) {
    const s = `${MON[Number(f.slice(5, 7)) - 1]}-${Number(f.slice(8, 10))}`;
    if (f.slice(0, 10) < iso || lands.has(s)) continue;
    lands.add(s);
    const raw = fs.readFileSync(path.join(api, f), "utf8");
    for (const [n, w] of moving) if (raw.includes(n)) best[s] = Math.max(best[s] || 0, w);
  }
  const rows = [];
  for (let mo = 0; mo < 12; mo++) for (let d = 1; d <= 31; d++) {
    const s = `${MON[mo]}-${d}`, f = path.join(SITE, "holidays", `${s}.html`);
    if (!fs.existsSync(f) || /noindex/.test(fs.readFileSync(f, "utf8")) || (best[s] || 0) >= 300) continue;
    const names = V.filter((r) => r.month === mo + 1 && r.day === d && r.status === "verified").map((r) => `${mo + 1}-${d}|${r.name}`);
    rows.push({ ahead: (mo * 31 + d - today + 372) % 372, line: `${s} (${best[s] || 0} words): ${names.join("; ")}` });
  }
  rows.sort((a, b) => a.ahead - b.ahead);
  console.log(`${rows.length} indexed day pages under 300 story words, next date first:`);
  for (const r of rows) console.log("  " + r.line);
  process.exit(0);
}
// --moving: days that change date, whose own story is under 300 words, next date first.
// "hidden" means no other story opens their page, so the page is out of Google until then.
if (file === "--moving") {
  const SITE = path.join(HERE, "../..");
  const E = JSON.parse(fs.readFileSync(path.join(HERE, "editorial.json"), "utf8")).story;
  const names = new Set(JSON.parse(fs.readFileSync(path.join(SITE, "holidays/data.json"), "utf8")).moving.map((h) => h.name));
  const api = path.join(SITE, "holidays/api");
  const now = new Date().toISOString().slice(0, 10), seen = new Set(), rows = [];
  for (const f of fs.readdirSync(api).filter((x) => /^\d{4}-\d\d-\d\d\.json$/.test(x)).sort()) {
    const date = f.slice(0, 10); if (date < now) continue;
    const raw = fs.readFileSync(path.join(api, f), "utf8");
    for (const n of names) {
      if (seen.has(n) || !raw.includes(JSON.stringify(n))) continue;
      seen.add(n);
      const w = String(E[`moving|${n}`]?.story ?? "").split(/\s+/).filter(Boolean).length;
      if (w >= 300) continue;
      const page = `${["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"][Number(date.slice(5, 7)) - 1]}-${Number(date.slice(8))}`;
      const html = path.join(SITE, "holidays", `${page}.html`);
      rows.push(`  ${date} moving|${n} (${w} words)${fs.existsSync(html) && /noindex/.test(fs.readFileSync(html, "utf8")) ? " hidden" : ""}`);
    }
  }
  console.log(`${rows.length} moving days under 300 story words, next date first:`);
  console.log(rows.join("\n"));
  process.exit(0);
}
if (!file) { console.error("usage: node tools/holidays/story_add.mjs stories.json [--index] | --thin | --moving"); process.exit(1); }
const index = process.argv.includes("--index");
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DASH = /[\u2013\u2014]|\w - \w|\w-\w+ \w/;

const read = (f) => { const raw = fs.readFileSync(path.join(HERE, f), "utf8"); return { raw, json: JSON.parse(raw) }; };
const indentOf = (raw) => ((raw.match(/^[{[]\n( +)/) || [, " "])[1]).length;
const write = (f, r) => fs.writeFileSync(path.join(HERE, f), JSON.stringify(r.json, null, indentOf(r.raw)) + "\n");

const add = JSON.parse(fs.readFileSync(file, "utf8"));
const S = read("stories-site.json"), E = read("editorial.json"), V = read("verification.json"), I = read("indexed.json");
const MOVING = JSON.parse(fs.readFileSync(path.join(HERE, "../../holidays/data.json"), "utf8")).moving;
let bad = 0;
for (const [key, x] of Object.entries(add)) {
  // "moving|Name" is a day whose date changes each year (Dec 31 2026). It has no fixed
  // slug to index: build.mjs indexes its page as soon as the story reaches 300 words.
  const mv = key.match(/^moving\|(.+)$/);
  const m = key.match(/^(\d{1,2})-(\d{1,2})\|(.+)$/);
  if (!m && !mv) { console.error(`FAIL ${key}: key must be month-day|name or moving|name`); bad++; continue; }
  const [month, day, name] = mv ? [0, 0, mv[1]] : [Number(m[1]), Number(m[2]), m[3]];
  const row = mv
    ? (MOVING.some((h) => h.name === name) ? { status: "verified" } : null)
    : V.json.find((r) => r.month === month && r.day === day && r.name === name);
  const words = (x.story || "").split(/\s+/).filter(Boolean).length;
  const why = [];
  if (!row) why.push("no verification.json row with that name");
  else if (row.status !== "verified") why.push(`status is ${row.status}, so the page does not show it`);
  if (!x.src || !/^https:\/\//.test(x.src)) why.push("src (story source URL) missing");
  if (words < 300) why.push(`story is ${words} words, needs 300`);
  if (!Array.isArray(x.ways) || x.ways.length < 2) why.push("ways needs 2 or more lines");
  const dash = [x.story, ...(x.ways || [])].find((t) => DASH.test(t || ""));
  if (dash) why.push("dash in prose: " + (dash.match(DASH) || [""])[0]);
  if (why.length) { console.error(`FAIL ${key}: ${why.join("; ")}`); bad++; continue; }
  S.json[key] = { story: x.story, ways: x.ways, ...(mv ? { src: x.src } : {}) };
  E.json.story[key] = { story: x.story, ways: x.ways };
  if (mv) { console.log(`ok ${key}: ${words} words, indexed by its length`); continue; }
  row.storySource = x.src;
  const slug = `${MONTHS[month - 1]}-${day}`;
  if (index && !I.json.keep.includes(slug) && !I.json.seen.includes(slug)) I.json.keep.push(slug);
  console.log(`ok ${key}: ${words} words, ${index ? "indexed" : "index unchanged"} (${slug})`);
}
if (bad) { console.error(`${bad} refused; nothing written`); process.exit(1); }
write("stories-site.json", S); write("editorial.json", E); write("verification.json", V); if (index) write("indexed.json", I);

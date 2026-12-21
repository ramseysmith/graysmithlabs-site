// Checks the built feed and widget (run after tools/holidays/build.mjs, holidays.yml does).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const API = path.join(SITE, "holidays/api");
const ORIGIN = "https://graysmithlabs.com/";
const read = (f) => JSON.parse(fs.readFileSync(path.join(API, f), "utf8"));
const dated = fs.readdirSync(API).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
const local = (url) => path.join(SITE, url.replace(ORIGIN, "").split("#")[0]);

test("one file per date with no gap, 400 days past today", () => {
  const today = read("today.json").date;
  assert.equal(Date.parse(dated.at(-1).slice(0, 10)) - Date.parse(today), 400 * 864e5);
  assert.ok(dated[0].slice(0, 10) < today);
  dated.slice(1).forEach((f, i) => assert.equal(Date.parse(f.slice(0, 10)) - Date.parse(dated[i].slice(0, 10)), 864e5, f));
  assert.deepEqual(read("today.json"), read(`${today}.json`));
});

test("every day matches the schema and its links and drawings exist", () => {
  const { Day, Holiday } = read("openapi.json").components.schemas;
  const pages = new Map();
  for (const f of dated) {
    const day = read(f);
    assert.deepEqual(Object.keys(day).sort(), [...Day.required].sort(), f);
    assert.equal(`${day.date}.json`, f);
    assert.ok(day.holidays.length, `${f} has no holiday`);
    for (const h of day.holidays) {
      assert.deepEqual(Object.keys(h).sort(), [...Holiday.required].sort(), f);
      assert.ok(h.name && h.description, f);
      if (h.image) assert.ok(fs.existsSync(local(h.image)), h.image);
    }
    const file = local(day.url), hash = day.url.split("#")[1];
    if (!pages.has(file)) pages.set(file, fs.readFileSync(file, "utf8"));
    if (hash) assert.ok(pages.get(file).includes(`id="${hash}"`), day.url);
  }
});

test("moving days land on their date", () => {
  for (const f of dated) {
    const names = read(f).holidays.map((h) => h.name), t = new Date(`${f.slice(0, 10)}T00:00:00Z`);
    const nth = t.getUTCMonth() === 10 && t.getUTCDay() === 4 && Math.ceil(t.getUTCDate() / 7) === 4;
    assert.equal(names.some((n) => /^Thanksgiving( Day)?$/.test(n)), nth, f);
  }
});

test("the widget is small, writes text safely and its credit is nofollow", () => {
  const js = fs.readFileSync(path.join(SITE, "holidays/widget.js"), "utf8");
  assert.ok(js.length < 6000, `${js.length} bytes`);
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|document\.write|cookie|localStorage/);
  assert.match(js, /nofollow/);
  assert.match(fs.readFileSync(path.join(SITE, "holidays/embed.html"), "utf8"), /noindex/);
  assert.doesNotMatch(fs.readFileSync(path.join(SITE, "holidays/embed.html"), "utf8"), /adsbygoogle/);
});

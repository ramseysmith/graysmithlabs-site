import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveRule } from "./rules.mjs";
import { byHoliday, unknownKinds, movedUnverified, goneNames, goneDayPages, undated } from "./guard.mjs";

const iso = (rule, year) => resolveRule(rule, year)?.toISOString().slice(0, 10) ?? null;
const years = [2026, 2027, 2028, 2029];

// Checked Dec 25 2026 against timeanddate.com (second source; the app's tables came from
// the US Naval Observatory and the IRS date rule).
test("last full week: Administrative Professionals Day", () => {
  assert.deepEqual(years.map((y) => iso({ kind: "lastFullWeek", month: 4, weekday: 3 }, y)),
    ["2026-04-22", "2027-04-21", "2028-04-26", "2029-04-25"]);
});

// Wikipedia, Day of the Programmer: Sep 13, or Sep 12 in a leap year.
test("day of year: Programmers Day", () => {
  assert.deepEqual(years.map((y) => iso({ kind: "dayOfYear", day: 256 }, y)),
    ["2026-09-13", "2027-09-13", "2028-09-12", "2029-09-13"]);
});

const TABLES = {
  tax: { dates: { 2026: [4, 15], 2027: [4, 15], 2028: [4, 18] }, want: ["2026-04-15", "2027-04-15", "2028-04-18"] },
  marchEquinox: { dates: { 2026: [3, 20], 2027: [3, 20], 2028: [3, 19] }, want: ["2026-03-20", "2027-03-20", "2028-03-19"] },
  decemberSolstice: { dates: { 2026: [12, 21], 2027: [12, 21], 2028: [12, 21] }, want: ["2026-12-21", "2027-12-21", "2028-12-21"] },
};
test("tables resolve listed years and show nothing past their end", () => {
  for (const { dates, want } of Object.values(TABLES)) {
    assert.deepEqual(years.map((y) => iso({ kind: "table", dates }, y)), [...want, null]);
  }
});

test("an unknown kind throws and is named", () => {
  assert.throws(() => resolveRule({ kind: "fullMoon" }, 2027), /fullMoon/);
  assert.deepEqual(unknownKinds({ moving: [{ name: "Moon Day", rule: { kind: "fullMoon" } }] }), ["Moon Day (fullMoon)"]);
});

test("moved and missing observances are named", () => {
  const rows = [{ month: 3, day: 20, name: "Spring", status: "verified" }];
  assert.deepEqual(movedUnverified([{ month: 3, day: 19, holidays: [{ name: "Spring" }] }], rows), ["Spring now 3/19, verified at 3/20"]);
  assert.deepEqual(movedUnverified([{ month: 3, day: 20, holidays: [{ name: "Spring" }] }], rows), []);
  const before = { fixed: [{ holidays: [{ name: "Tax Day" }, { name: "Spring" }] }], moving: [] };
  assert.deepEqual(goneNames(before, { fixed: [], moving: [{ name: "Spring" }] }), ["Tax Day"]);
  assert.deepEqual(goneDayPages(["march-20.html", "march-21.html", "index.html"], new Set(["3-21"]), ["January", "February", "March"]), ["march-20"]);
  assert.deepEqual(undated({ moving: [{ name: "Tax Day", rule: { kind: "table", dates: TABLES.tax.dates } }] }, "2028-05-01"), ["Tax Day"]);
});

test("a renamed or moved holiday keeps its story and is not reported gone", () => {
  const story = byHoliday({ "2-14|Valentines Day": "love", "10-12|Indigenous Peoples Day": "land", "moving|Easter Sunday": "egg" });
  assert.equal(story({ name: "Valentine's Day" }, 2, 14), "love");
  assert.equal(story({ name: "Indigenous Peoples' Day", rule: {} }, 10, 11), "land");
  assert.equal(story({ name: "Easter Sunday", rule: {} }, 4, 5), "egg");
  assert.equal(story({ name: "Valentine's Day" }, 2, 15), null);
  assert.deepEqual(goneNames({ fixed: [{ holidays: [{ name: "New Years Eve" }] }], moving: [] }, { fixed: [{ holidays: [{ name: "New Year's Eve" }] }], moving: [] }), []);
});

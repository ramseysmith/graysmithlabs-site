// The printable calendar: floating holidays on the right date of its year, every month present, PDFs there.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { yearDays, foodDays, kidsDays, sheets, printYear } from "./printable.mjs";

const data = JSON.parse(fs.readFileSync(new URL("../../holidays/data.json", import.meta.url), "utf8"));
const has = (days, key, name) => (days[key] ?? []).some((h) => h.name === name);

test("2027 floating holidays sit on their 2027 dates", () => {
  const d = yearDays(data, 2027);
  for (const [key, name] of [["1-18", "Martin Luther King Jr. Day"], ["3-28", "Easter Sunday"], ["5-9", "Mother's Day"], ["5-31", "Memorial Day"], ["6-20", "Father's Day"], ["9-6", "Labor Day"], ["11-25", "Thanksgiving"]]) assert.ok(has(d, key, name), `${name} on ${key}`);
});

test("leap day shows only in leap years", () => {
  assert.equal(yearDays(data, 2027)["2-29"], undefined);
  assert.ok(yearDays(data, 2028)["2-29"]);
});

test("twelve sheets, every day of the year with its number", () => {
  const html = sheets(yearDays(data, 2027), 2027);
  assert.equal(html.match(/<section/g).length, 12);
  assert.equal(html.match(/<div class=top><b>/g).length, 365);
});

test("the year on the page has its 13 PDFs, its preview and its record", () => {
  const y = printYear(), files = fs.readdirSync(new URL("../../assets/printables/", import.meta.url));
  assert.equal(files.filter((f) => f.startsWith("national-day-calendar-") && f.endsWith(`${y}.pdf`)).length, 13);
  assert.ok(files.includes(`national-day-calendar-${y}.webp`));
  assert.ok(fs.existsSync(new URL(`./printable-${y}.json`, import.meta.url)));
});

test("the food and kids versions have days in every month, their PDFs, and no drinks for kids", () => {
  const y = printYear(), d = yearDays(data, y), files = fs.readdirSync(new URL("../../assets/printables/", import.meta.url));
  for (const [set, file] of [[foodDays(d), "national-food-days"], [kidsDays(d), "national-days-for-kids"]]) {
    for (let m = 1; m <= 12; m++) assert.ok(Object.keys(set).some((k) => k.startsWith(`${m}-`)), `${file} month ${m}`);
    assert.ok(files.includes(`${file}-${y}.pdf`));
  }
  assert.ok(!Object.values(kidsDays(d)).flat().some((h) => /Beer|Wine|Rum|Tequila|Martini|Whiskey|Cocktail|Margarita/.test(h.name)));
});

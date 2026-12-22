import test from "node:test";
import assert from "node:assert/strict";
import { amazonLink, amazonForDate, DISCLOSURE } from "./amazon.mjs";

const day = (name, category) => ({ name, category });

test("a food day links a search for the food with our tag", () => {
  const l = amazonLink([day("National Pecan Pie Day", "food")]);
  assert.equal(l.kind, "food");
  assert.equal(l.label, "Pecan Pie finds on Amazon");
  assert.equal(l.url, "https://www.amazon.com/s?k=pecan%20pie&tag=graysmithlabs-20");
});

test("a gift day links gifts and wins over a food day", () => {
  const l = amazonLink([day("National Cake Day", "food"), day("Mothers Day", "cultural")]);
  assert.equal(l.kind, "gift");
  assert.equal(l.holiday, "Mothers Day");
  assert.match(l.url, /k=mothers%20day%20gifts&tag=graysmithlabs-20$/);
});

test("a serious, health, religious or military day silences the whole date", () => {
  const food = day("National Cake Day", "food");
  for (const other of [day("Memorial Day", "cultural"), day("World AIDS Day", "awareness"), day("World Heart Day", "health"),
    day("Christmas Day", "cultural"), day("Easter Sunday", "cultural"), day("National VJ Day", "cultural")]) {
    assert.equal(amazonLink([food, other]), null, other.name);
  }
});

test("an unknown, odd or alcohol day shows nothing", () => {
  assert.equal(amazonLink([day("Tick Tock Day", "fun")]), null);
  assert.equal(amazonLink([day("A Day Nobody Listed", "something new")]), null);
  assert.equal(amazonLink([day("National Leftovers Day", "food")]), null);
  assert.equal(amazonLink([day("National Champagne Day", "food")]), null);
  assert.equal(amazonLink([]), null);
});

test("remembrance dates and Good Friday show nothing even with a food day", () => {
  const resolve = (rule, year) => (rule.kind === "easter" ? new Date(Date.UTC(year, 2, 28 + rule.offsetDays)) : null);
  const data = { moving: [], fixed: [[9, 11], [3, 26], [3, 25]].map(([month, d]) => ({ month, day: d, holidays: [day("National Waffle Day", "food")] })) };
  const on = (m, d) => amazonForDate(data, new Date(Date.UTC(2027, m - 1, d)), resolve);
  assert.equal(on(9, 11), null);
  assert.equal(on(3, 26), null);
  assert.ok(on(3, 25));
});

test("the disclosure is Amazon's wording", () => {
  assert.equal(DISCLOSURE, "As an Amazon Associate we earn from qualifying purchases.");
});

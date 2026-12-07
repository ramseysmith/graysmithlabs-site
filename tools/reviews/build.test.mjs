// node --test tools/reviews/  (the daily workflow runs it before publishing)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseRss, feedFor, reject } from "./build.mjs";

const fixture = JSON.parse(fs.readFileSync(new URL("./fixture.json", import.meta.url), "utf8"));
const app = { slug: "drift", name: "Drift", appStoreId: "6758258891" };
const config = {
  maxQuotes: 12, label: "A few favorites", sheet: { default: { ios: true, android: true }, drift: { android: false } },
  exclude: ["Cousin"], competitors: ["Calm"],
};

test("only clean 5 star quotes survive, copied as posted, newest first", () => {
  const feed = feedFor(app, parseRss(fixture, "us"), { average: 5, count: 7 }, config);
  assert.deepEqual(feed.reviews.map((r) => r.id), ["1002", "1013", "1001"]);
  assert.equal(feed.reviews[0].body, "I can’t say enough good things about how calm this makes my evenings.");
  assert.equal(feed.reviews[0].nickname, "NightReader");
  assert.deepEqual(Object.keys(feed.reviews[0]), ["store", "country", "date", "rating", "title", "body", "nickname", "id"]);
  assert.equal(feed.mode, "carousel");
  assert.equal(feed.label, "A few favorites");
  assert.deepEqual(feed.sheet, { ios: true, android: false });
  assert.match(feed.links.ios.write, /id6758258891\?action=write-review$/);
});

test("each filter names its reason", () => {
  const by = Object.fromEntries(parseRss(fixture, "us").map((r) => [r.nickname, reject(r, config)]));
  assert.equal(by.Meh42, "not 5 stars");
  assert.equal(by.Essayist, "too long");
  assert.equal(by.Loud1, "profanity");
  assert.equal(by.Saver, "price or free wording");
  assert.equal(by.Freebie, "price or free wording");
  assert.equal(by.Tester, "bug talk");
  assert.equal(by.Switcher, "names Calm");
  assert.equal(by.Mailer, "personal data");
  assert.equal(by.Brief, "too short");
  assert.equal(by.Cousin, "excluded");
});

test("mode follows the count of real quotes", () => {
  const one = parseRss(fixture, "us").filter((r) => r.id === "1001");
  assert.equal(feedFor(app, one, null, config).mode, "single");
  assert.equal(feedFor(app, [], null, config).mode, "first");
});

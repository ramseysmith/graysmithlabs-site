import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { add, newer, IDS } from "./build.mjs";

const feed = JSON.parse(fs.readFileSync(new URL("../../app-versions.json", import.meta.url), "utf8"));

test("every app is listed, oldest to newest, no repeats", () => {
  assert.deepEqual(Object.keys(feed).sort(), Object.keys(IDS).sort());
  for (const app of Object.values(feed)) for (const list of Object.values(app)) {
    assert.ok(list.length);
    for (let i = 1; i < list.length; i++) assert.ok(newer(list[i], list[i - 1]), `${list[i - 1]} then ${list[i]}`);
  }
});
test("adds a newer version, ignores the same or an older one", () => {
  const f = { drift: { ios: ["1.9.0"] } };
  assert.equal(add(f, "drift", "ios", "1.10.0"), true);
  assert.equal(add(f, "drift", "ios", "1.10.0"), false);
  assert.equal(add(f, "drift", "ios", "1.9.1"), false);
  assert.deepEqual(f.drift.ios, ["1.9.0", "1.10.0"]);
});
test("refuses an unknown app, store or malformed version", () => {
  for (const a of [["nope", "ios", "1.0"], ["drift", "web", "1.0"], ["drift", "ios", "1.0 beta"], ["drift", "ios", undefined]]) assert.throws(() => add({}, ...a));
});

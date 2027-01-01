import test from "node:test";
import assert from "node:assert/strict";
import { steps } from "./chain.mjs";

test("stories are added before the build and every check comes last", () => {
  const s = steps(["/tmp/a.json"], ["t.test.mjs"]).map((x) => x[0]);
  assert.equal(s[0], "tools/holidays/story_add.mjs");
  assert.equal(s[1], "tools/holidays/build.mjs");
  assert.ok(s.indexOf("tools/sitemap/lastmod.mjs") < s.indexOf("tools/doctor/site.mjs"));
  assert.equal(s.at(-1), "--test");
});
test("check only runs no writer and refuses a story file", () => {
  const s = steps(["--check"], []).map((x) => x.join(" "));
  assert.ok(!s.some((x) => x.includes("story_add") || x.includes("--site") || x.includes("seasonal") || x === "tools/links/tag.mjs"));
  assert.throws(() => steps(["--check", "a.json"], []));
  assert.throws(() => steps(["--chek"], []));
});

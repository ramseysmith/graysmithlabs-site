// node --test tools/press/build.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { paidApps, EMAIL, MAX_ZIP } from "./build.mjs";

const at = (f) => new URL(`../../press/${f}`, import.meta.url);
const page = fs.readFileSync(at("index.html"), "utf8");

test("each paid app has facts, a dated price, its download under the limit and its store links", () => {
  for (const a of paidApps()) {
    const s = new RegExp(`<section class="kit" id="${a.slug}">[\\s\\S]*?</section>`).exec(page)?.[0];
    assert.ok(s, a.slug);
    for (const f of a.features) assert.ok(s.includes(f.replace(/&/g, "&amp;").replace(/"/g, "&quot;")), `${a.slug}: ${f}`);
    assert.match(s, /US prices as of [A-Z][a-z]+ \d+, \d{4}\./);
    assert.ok(fs.statSync(at(`${a.slug}-press-kit.zip`)).size < MAX_ZIP);
    assert.ok(s.includes(`apps.apple.com/app/id${a.appStoreId}`));
    assert.equal(s.includes("play.google.com"), Boolean(a.playPackage), a.slug);
    assert.doesNotMatch(a.press, /\bAI\b|\$|award|rating/);
  }
});

test("contact is the business address and no heading names a person", () => {
  assert.ok(page.includes(`mailto:${EMAIL}`));
  for (const h of page.match(/<h[1-3][\s\S]*?<\/h[1-3]>/g)) assert.doesNotMatch(h, /Ramsey/);
});

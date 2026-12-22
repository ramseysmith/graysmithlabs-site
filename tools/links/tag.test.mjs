import test from "node:test";
import assert from "node:assert/strict";
import { tagHtml } from "./tag.mjs";

test("challenge badges keep ct=challenge, every other link gets the page token", () => {
  const link = (ct) => `<a href="https://apps.apple.com/us/app/id6759490849?ct=${ct}&amp;mt=8">a</a><a href="https://play.google.com/store/apps/details?id=com.graysmithlabs.blitztap&amp;referrer=utm_source%3Dx%26utm_medium%3Dweb%26utm_campaign%3D${ct}">g</a>`;
  const page = "reaction-time-test/index.html";
  const kept = tagHtml(link("challenge"), page);
  assert.match(kept, /ct=challenge&amp;mt=8/);
  assert.match(kept, /utm_campaign%3Dchallenge"/);
  for (const ct of ["old", "challenger"]) {
    const out = tagHtml(link(ct), page);
    assert.match(out, /ct=reaction-time-test&amp;mt=8/);
    assert.match(out, /utm_campaign%3Dreaction-time-test"/);
  }
});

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

test("the smart banner carries the page's campaign, and an argument only for apps that open it", () => {
  const meta = (content) => `<meta name="apple-itunes-app" content="${content}">`;
  const tags = "affiliate-data=pt=128481288&amp;ct=guide&amp;mt=8";
  for (const [id, argument] of [["6760971240", ", app-argument=celebriday://today?from=site"], ["6767243151", ", app-argument=saybright:///"], ["6758258891", ""]]) {
    const want = meta(`app-id=${id}, ${tags}${argument}`);
    assert.equal(tagHtml(meta(`app-id=${id}`), "guides/a.html"), want);
    assert.equal(tagHtml(want, "guides/a.html"), want);
    assert.equal(tagHtml(meta(`app-id=${id}, affiliate-data=pt=1&amp;ct=old, app-argument=x://y`), "guides/a.html"), want);
  }
});

test("a banner for an unknown app, or another app than the page links to, fails", () => {
  assert.throws(() => tagHtml('<meta name="apple-itunes-app" content="app-id=1">', "guides/a.html"), /no app of ours/);
  assert.throws(() => tagHtml('<meta name="apple-itunes-app" content="app-id=6758258891"><a href="https://apps.apple.com/us/app/id6760971240">a</a>', "guides/a.html"), /page links 6760971240/);
});

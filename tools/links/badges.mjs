// Store badges on the SEO pages (Ramsey, Dec 16 2026: "our public blitztap and drift seo articles ...
// mentioning both iOS and Android ... links to have cool designs with App store and google play logos").
// Concept 1 from HQ docs/design/store-links/concepts.md: the official badge pair, unmodified (Apple's
// black SVG at 40 px with a quarter height of clear space, Google's generic PNG at 60 px whose built in
// padding leaves 40 px of artwork), a platforms line above, the visitor's own store first (main.js), and
// both trademark lines in the footer.
//
// Any btn-row holding an App Store text button and a Google Play text button becomes the badge pair,
// so it only touches apps on Play (products.json playPackage). Guides, best lists, tool pages and the
// app pages (Ramsey, Dec 16 2026: the app pages had only generic text buttons); on an app page an
// iPhone only app gets the App Store badge alone. On the home page homeHtml
// fills the badge slots from the same list. tagHtml runs it, so every builder and
// `node tools/links/tag.mjs` keep it, and `--check` fails a page that still has the text buttons.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const all = JSON.parse(fs.readFileSync(path.join(SITE, "tools/ai/products.json"), "utf8")).apps;
const byPackage = Object.fromEntries(all.filter((a) => a.playPackage).map((a) => [a.playPackage, a]));
const byAppleId = Object.fromEntries(all.map((a) => [String(a.appStoreId), a]));
// The press page lists iPhone only apps too, so it gets the badge pair like an app page.
const isAppPage = (rel) => /^(apps\/[a-z]+|press\/index)\.html$/.test(rel.split(path.sep).join("/"));

export const TRADEMARKS = "Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries. App Store is a service mark of Apple Inc. Google Play and the Google Play logo are trademarks of Google LLC.";

export const inScope = (rel) => {
  const p = rel.split(path.sep).join("/");
  return p !== "index.html" && (!p.startsWith("apps/") || isAppPage(p)) && !p.startsWith("_");
};

const ROW = /([ \t]*)<div class="btn-row([^"]*)">\n?([\s\S]*?)<\/div>/g;
// A card this file already wrote: rendered again, so a change here reaches hand written pages too.
const CARD = /([ \t]*)<div class="store-get([^"]*)">\n([\s\S]*?)\n\1<\/div>/g;
const A = /<a class="(?:btn|sb)[^"]*" href="([^"]+)"[^>]*>([^<]*)<\/a>/g;
const MORE = /<a href="([^"]+)">([^<]*)<\/a>/g;
const IMG_A = /<a class="sb sb-(apple|google)" href="([^"]+)"/g;

// The QR (tools/qr/build.mjs) is for desktop visitors; the /get/ page it opens has none.
// play is empty for an iPhone only app (app pages only); it gets no QR, since /get/ is for Play apps.
const render = (pad, extra, up, rel, app, apple, play, more) => {
  const rest = more.map(([h, t]) => `<a href="${h}">${t}</a>`).join(" &middot; ");
  const qr = !play || rel.split(path.sep).join("/").startsWith("get/") ? "" : `
${pad}  <div class="store-qr">
${pad}    <img src="${up}assets/qr/${app.slug}-get.svg" alt="QR code that opens ${app.name} on the App Store or Google Play" width="120" height="120" loading="lazy">
${pad}    <span>Scan with your phone camera</span>
${pad}  </div>`;
  const google = play ? `\n${pad}      <a class="sb sb-google" href="${play}" rel="noopener"><img src="${up}assets/badges/google-play-badge.png" alt="Get ${app.name} on Google Play" width="155" height="60" loading="lazy"></a>` : "";
  return `${pad}<div class="store-get${extra}">
${pad}  <div class="store-main">
${pad}    <p class="store-plat">Free on ${app.platforms || "iPhone and Android"}</p>
${pad}    <div class="store-badges">
${pad}      <a class="sb sb-apple" href="${apple}" rel="noopener"><img src="${up}assets/badges/app-store-badge-black.svg" alt="Download ${app.name} on the App Store" width="120" height="40" loading="lazy"></a>${google}
${pad}    </div>${rest ? `\n${pad}    <p class="store-more">${rest}</p>` : ""}
${pad}  </div>${qr}
${pad}</div>`;
};
const appOf = (play) => byPackage[/id=([\w.]+)/.exec(play)?.[1]];
const playHref = (app, rel) => `https://play.google.com/store/apps/details?id=${app.playPackage}&amp;referrer=utm_source%3Dgraysmithlabs.com%26utm_medium%3Dweb%26utm_campaign%3D${rel.startsWith("press") ? "press" : "app-page"}`;
const appOfApple = (href) => byAppleId[/\/id(\d+)/.exec(href)?.[1]];

// Home page: badges are filled between <!-- stores:SLUG --> and <!-- /stores --> from products.json, so
// an app gains its Google Play badge there the day it has a playPackage. "all" is the pair of
// developer pages in the opening section.
const DEV_APPLE = "https://apps.apple.com/us/developer/graysmith-labs-llc/id1871756911?ct=home-hero";
const DEV_PLAY = "https://play.google.com/store/apps/developer?id=Graysmith+Labs+LLC";
const SLOT = /<!-- stores:([a-z]+) -->[\s\S]*?<!-- \/stores -->/g;
const badge = (store, href, alt, lazy) => store === "apple"
  ? `<a class="sb sb-apple" href="${href}" rel="noopener"><img src="assets/badges/app-store-badge-black.svg" alt="${alt}" width="120" height="40"${lazy}></a>`
  : `<a class="sb sb-google" href="${href}" rel="noopener"><img src="assets/badges/google-play-badge.png" alt="${alt}" width="155" height="60"${lazy}></a>`;

function homeHtml(html) {
  const names = new Intl.ListFormat("en-US").format(all.filter((a) => a.playPackage).map((a) => a.name));
  return html.replace(SLOT, (m0, slug) => {
    const app = all.find((a) => a.slug === slug);
    if (slug !== "all" && !app) throw new Error(`index.html: no app ${slug} in products.json`);
    const links = !app
      ? badge("apple", DEV_APPLE, "Graysmith Labs apps on the App Store", "") + badge("google", DEV_PLAY, `${names} on Google Play`, "")
      : badge("apple", `https://apps.apple.com/us/app/id${app.appStoreId}?pt=128481288&amp;ct=home-strip&amp;mt=8`, `Download ${app.name} on the App Store`, ' loading="lazy"')
        + (app.playPackage ? badge("google", `https://play.google.com/store/apps/details?id=${app.playPackage}&amp;referrer=utm_source%3Dgraysmithlabs.com%26utm_medium%3Dweb%26utm_campaign%3Dhome-strip`, `Get ${app.name} on Google Play`, ' loading="lazy"') : "");
    return `<!-- stores:${slug} --><div class="store-badges">${links}</div><!-- /stores -->`;
  });
}

// the trademark lines, once, at the foot of every page that shows the badges
const withMarks = (out) => out.includes('class="store-badges') && !out.includes('class="tm"')
  ? out.replace(/(\n[ \t]*)<div class="foot-base">/, `$1<p class="tm">${TRADEMARKS}</p>$1<div class="foot-base">`)
  : out;

export function badgeHtml(html, rel) {
  if (rel === "index.html") return withMarks(homeHtml(html));
  if (!inScope(rel)) return html;
  const up = "../".repeat(rel.split(path.sep).join("/").split("/").length - 1);
  const out = html
    .replace(ROW, (all, pad, extra, inner) => {
      const links = [...inner.matchAll(A)];
      const apple = links.find((m) => m[1].startsWith("https://apps.apple.com/"));
      const play = links.find((m) => m[1].startsWith("https://play.google.com/store/apps/details"));
      const app = play ? appOf(play[1]) : isAppPage(rel) && apple && appOfApple(apple[1]);
      if (!apple || !app) return all;
      const more = links.filter((m) => m !== apple && m !== play).map((m) => [m[1], m[2]]);
      return render(pad, extra, up, rel, app, apple[1], play ? play[1] : "", more);
    })
    .replace(CARD, (all, pad, extra, inner) => {
      const hrefs = Object.fromEntries([...inner.matchAll(IMG_A)].map((m) => [m[1], m[2]]));
      const app = hrefs.google ? appOf(hrefs.google) : isAppPage(rel) && hrefs.apple && appOfApple(hrefs.apple);
      if (!hrefs.apple || !app) return all;
      const moreP = /<p class="store-more">([\s\S]*?)<\/p>/.exec(inner)?.[1] || "";
      // An app page gains its Play badge as soon as products.json has the playPackage (SayBright, Dec 24
      // 2026: its page kept the lone App Store badge on launch day).
      const play = hrefs.google || (isAppPage(rel) && app.playPackage ? playHref(app, rel) : "");
      return render(pad, extra, up, rel, app, hrefs.apple, play, [...moreP.matchAll(MORE)].map((m) => [m[1], m[2]]));
    });
  return withMarks(out);
}

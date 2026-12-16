// Store badges on the SEO pages (Ramsey, Dec 16 2026: "our public blitztap and drift seo articles ...
// mentioning both iOS and Android ... links to have cool designs with App store and google play logos").
// Concept 1 from HQ docs/design/store-links/concepts.md: the official badge pair, unmodified (Apple's
// black SVG at 40 px with a quarter height of clear space, Google's generic PNG at 60 px whose built in
// padding leaves 40 px of artwork), a platforms line above, the visitor's own store first (main.js), and
// both trademark lines in the footer.
//
// Any btn-row holding an App Store text button and a Google Play text button becomes the badge pair,
// so it only touches apps on Play (products.json playPackage). Guides, best lists and tool pages; the
// home page and the app pages keep their own hero design. tagHtml runs it, so every builder and
// `node tools/links/tag.mjs` keep it, and `--check` fails a page that still has the text buttons.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const apps = JSON.parse(fs.readFileSync(path.join(SITE, "tools/ai/products.json"), "utf8")).apps.filter((a) => a.playPackage);
const byPackage = Object.fromEntries(apps.map((a) => [a.playPackage, a]));

export const TRADEMARKS = "Apple and the Apple logo are trademarks of Apple Inc., registered in the U.S. and other countries. App Store is a service mark of Apple Inc. Google Play and the Google Play logo are trademarks of Google LLC.";

export const inScope = (rel) => {
  const p = rel.split(path.sep).join("/");
  return p !== "index.html" && !p.startsWith("apps/") && !p.startsWith("_");
};

const ROW = /([ \t]*)<div class="btn-row">\n?([\s\S]*?)<\/div>/g;
const A = /<a class="btn[^"]*" href="([^"]+)"[^>]*>([^<]*)<\/a>/g;

export function badgeHtml(html, rel) {
  if (!inScope(rel)) return html;
  const up = "../".repeat(rel.split(path.sep).join("/").split("/").length - 1);
  let changed = false;
  const out = html.replace(ROW, (all, pad, inner) => {
    const links = [...inner.matchAll(A)];
    const apple = links.find((m) => m[1].startsWith("https://apps.apple.com/"));
    const play = links.find((m) => m[1].startsWith("https://play.google.com/store/apps/details"));
    if (!apple || !play) return all;
    const app = byPackage[/id=([\w.]+)/.exec(play[1])[1]];
    if (!app) return all;
    changed = true;
    const rest = links.filter((m) => m !== apple && m !== play)
      .map((m) => `<a href="${m[1]}">${m[2]}</a>`).join(" &middot; ");
    return `${pad}<div class="store-get">
${pad}  <p class="store-plat">Free on ${app.platforms || "iPhone and Android"}</p>
${pad}  <div class="store-badges">
${pad}    <a class="sb sb-apple" href="${apple[1]}" rel="noopener"><img src="${up}assets/badges/app-store-badge-black.svg" alt="Download ${app.name} on the App Store" width="120" height="40" loading="lazy"></a>
${pad}    <a class="sb sb-google" href="${play[1]}" rel="noopener"><img src="${up}assets/badges/google-play-badge.png" alt="Get ${app.name} on Google Play" width="155" height="60" loading="lazy"></a>
${pad}  </div>${rest ? `\n${pad}  <p class="store-more">${rest}</p>` : ""}
${pad}</div>`;
  });
  if (!changed && !out.includes('class="store-badges"')) return html;
  // the trademark lines, once, at the foot of every page that shows the badges
  if (out.includes('class="store-badges"') && !out.includes('class="tm"')) {
    return out.replace(/(\n[ \t]*)<div class="foot-base">/, `$1<p class="tm">${TRADEMARKS}</p>$1<div class="foot-base">`);
  }
  return out;
}

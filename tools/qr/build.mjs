#!/usr/bin/env node
// QR codes for the store badge cards (tools/links/badges.mjs). Desktop search visitors cannot
// install from a badge, so the card shows one QR per app. It opens graysmithlabs.com/get/<app>/,
// which sends an iPhone or iPad to the App Store and an Android phone to Google Play (campaign qr
// on both, set by tag.mjs), and shows both badges to anything else. get/<app>/?ct=<tag> passes
// that tag to both stores instead (the apps' share links, e.g. BlitzTap utils/friendLink.ts).
//
//   node tools/qr/build.mjs      writes assets/qr/<app>-get.svg and get/<app>/index.html
//
// Encoder: tools/qr/vendor (from qrcode-terminal, Apache 2.0, see vendor/LICENSE).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { tagHtml } from "../links/tag.mjs";

const require = createRequire(import.meta.url);
const QRCode = require("./vendor/index.js");
const ECL = require("./vendor/QRErrorCorrectLevel.js");
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = "https://graysmithlabs.com";
const apps = JSON.parse(fs.readFileSync(path.join(SITE, "tools/ai/products.json"), "utf8")).apps.filter((a) => a.playPackage);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const qrPath = (slug) => `assets/qr/${slug}-get.svg`;
export const getUrl = (slug) => `${BASE}/get/${slug}/`;

function svg(text, label) {
  const qr = new QRCode(-1, ECL.M);
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), q = 4, size = n + q * 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="${esc(label)}"><rect width="${size}" height="${size}" fill="#fff"/><path fill="#1f2a24" d="${d}"/></svg>\n`;
}

function page(app) {
  const rel = `get/${app.slug}/index.html`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Get ${esc(app.name)} on iPhone or Android</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${BASE}/apps/${app.slug}.html">
<link rel="icon" href="../../favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400&family=Spline+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../../styles.css">
<script src="../../main.js" defer></script>
</head>
<body>
<main class="wrap get-page">
  <img class="get-icon" src="../../assets/apps/${app.slug}/icon.png" alt="${esc(app.name)} app icon" width="96" height="96">
  <h1>${esc(app.name)}</h1>
  <p class="get-sub">Opening your phone's app store&hellip;</p>
        <div class="btn-row">
          <a class="btn" href="https://apps.apple.com/us/app/id${app.appStoreId}" rel="noopener">Download on the App Store</a>
          <a class="btn ghost" href="https://play.google.com/store/apps/details?id=${app.playPackage}" rel="noopener">Get it on Google Play</a>
          <a class="btn ghost" href="../../apps/${app.slug}.html">About ${esc(app.name)}</a>
        </div>
</main>
<script>
(function () {
  var ua = navigator.userAgent, to = null;
  // A share link's ?ct=<tag> names the campaign in both stores; anything else stays "qr".
  var ct = new URLSearchParams(location.search).get("ct");
  if (ct && /^[a-z0-9_-]{1,40}$/.test(ct)) {
    document.querySelectorAll(".sb-apple").forEach(function (a) { a.href = a.href.replace(/([?&]ct=)qr(?=&|$)/, "$1" + ct); });
    document.querySelectorAll(".sb-google").forEach(function (a) { a.href = a.href.replace(/(utm_campaign%3D)qr(?=%26|&|$)/, "$1" + ct); });
  }
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) to = document.querySelector(".sb-apple");
  else if (/Android/.test(ua)) to = document.querySelector(".sb-google");
  if (to) location.replace(to.href);
  else document.querySelector(".get-sub").textContent = "Free on iPhone, iPad and Android. Pick your store.";
})();
</script>
<footer class="site-foot">
  <div class="wrap">
    <div class="foot-base">
      <span>&copy; 2026 Graysmith Labs LLC</span>
    </div>
  </div>
</footer>
</body>
</html>
`;
  return tagHtml(html, rel);
}

fs.mkdirSync(path.join(SITE, "assets/qr"), { recursive: true });
// The signature maker's card (desktop) goes straight to Penvelo's store page: Penvelo is iPhone
// only, so it has no get page. Same campaign as the button on that card.
const { providerToken } = JSON.parse(fs.readFileSync(path.join(SITE, "tools/links/config.json"), "utf8"));
const penvelo = `https://apps.apple.com/us/app/id6759199184?${providerToken ? `pt=${providerToken}&` : ""}ct=signature-maker&mt=8`;
fs.writeFileSync(path.join(SITE, "assets/qr/penvelo-signature-maker.svg"), svg(penvelo, "QR code that opens Penvelo on the App Store"));
for (const app of apps) {
  fs.writeFileSync(path.join(SITE, qrPath(app.slug)), svg(getUrl(app.slug), `QR code that opens ${app.name} on the App Store or Google Play`));
  fs.mkdirSync(path.join(SITE, "get", app.slug), { recursive: true });
  fs.writeFileSync(path.join(SITE, "get", app.slug, "index.html"), page(app));
  console.log(`wrote ${qrPath(app.slug)} and get/${app.slug}/index.html`);
}

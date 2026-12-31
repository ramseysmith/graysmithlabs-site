#!/usr/bin/env node
// /apps/: one page with every app, what it does, what is free and its store buttons.
// Before Dec 24 2026 the folder had no index, so graysmithlabs.com/apps/ was a 404
// and every "Apps" breadcrumb pointed at a section of the home page.
//
//   node tools/apps-index/build.mjs            write apps/index.html and its sitemap line
//   node tools/apps-index/build.mjs --check    fail when it is stale
//
// Facts come from tools/ai/products.json and tools/app-features/features.json; the
// tagline, icon, first screen and store buttons are read from each app page's hero,
// so run it after any builder that touches the app pages (tools/versions included).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tagHtml } from "../links/tag.mjs";
import { stampFile, stripLastmod } from "../sitemap/lastmod.mjs";

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const check = process.argv.includes("--check");
const BASE = "https://graysmithlabs.com";
const products = JSON.parse(fs.readFileSync(path.join(site, "tools/ai/products.json"), "utf8"));
const features = JSON.parse(fs.readFileSync(path.join(site, "tools/app-features/features.json"), "utf8"));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const page = (slug) => fs.readFileSync(path.join(site, "apps", `${slug}.html`), "utf8");
const need = (m, what) => { if (!m) throw new Error(`apps index: ${what}`); return m; };

const shell = page("penvelo");
const header = shell.slice(shell.indexOf('<header class="site-head">'), shell.indexOf("</header>") + 9).replace(' aria-current="page"', "");
const footer = shell.slice(shell.indexOf('<footer class="site-foot">'), shell.indexOf("</footer>") + 9);
const fonts = need(shell.match(/<link href="https:\/\/fonts\.googleapis\.com[^>]+>/), "font link")[0];

// An app without a store listing yet has no buttons to show: it gets one line under the list.
const soon = products.apps.filter((a) => a.prelaunch);
const apps = products.apps.filter((a) => !a.prelaunch).map((a) => {
  const html = page(a.slug);
  const hero = html.slice(html.indexOf('<div class="app-hero">'), html.indexOf('<div class="facts-bar">'));
  return {
    ...a,
    tag: need(hero.match(/<p class="app-tag[^"]*">([\s\S]*?)<\/p>/), `${a.slug} tagline`)[1],
    icon: need(hero.match(/<img src="([^"]+icon\.png[^"]*)"/), `${a.slug} icon`)[1],
    shot: need(hero.match(/<img src="([^"]+shot1\.jpg[^"]*)" alt="([^"]*)"/), `${a.slug} first screen`),
    badges: need(hero.match(/<div class="store-badges">[\s\S]*?<\/div>/), `${a.slug} store buttons`)[0].replace(/\s*\n\s*/g, ""),
    free: need(features[a.slug]?.plans?.free, `${a.slug} plans`).slice(0, 3),
  };
});
const android = apps.filter((a) => a.playPackage);
const count = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const n = count[apps.length] ?? String(apps.length), nA = count[android.length] ?? String(android.length);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const names = (list) => list.map((a) => a.name).join(", ").replace(/, ([^,]*)$/, " and $1");

const title = `Graysmith Labs Apps: ${cap(n)} for iPhone, ${cap(nA)} on Android`;
const description = `Every Graysmith Labs app on one page: ${names(apps)}. What each one does, what is free, and where to get it.`.slice(0, 160);
if (title.length > 60) throw new Error(`apps index: title is ${title.length} characters (max 60)`);
const url = `${BASE}/apps/`;
const ld = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Graysmith Labs", item: `${BASE}/` }, { "@type": "ListItem", position: 2, name: "Apps", item: url }] },
    { "@type": "ItemList", name: "Graysmith Labs apps", numberOfItems: apps.length, itemListElement: apps.map((a, i) => ({ "@type": "ListItem", position: i + 1, name: a.name, url: `${BASE}/apps/${a.slug}.html` })) },
  ],
};

const row = (a, i) => `      <article class="ax" id="${a.slug}" style="--ax-bg:${features[a.slug].bg};--ax-fg:${features[a.slug].fg}">
        <div class="ax-copy">
          <a class="ax-id" href="${a.slug}.html"><img src="${a.icon}" alt="" width="64" height="64"${i > 1 ? ' loading="lazy"' : ""}><span><b>${esc(a.name)}</b><i>${esc(a.storeCategory)} &middot; ${esc(a.platforms)}</i></span></a>
          <h2><a href="${a.slug}.html">${a.tag}</a></h2>
          <p>${esc(a.description)}</p>
          <ul class="ax-free" aria-label="Free in ${esc(a.name)}">${a.free.map((f) => `<li>${f}</li>`).join("")}</ul>
          ${a.badges}
          <p class="ax-more"><a href="${a.slug}.html">Everything about ${esc(a.name)}</a> &middot; <a href="${a.slug}.html#free">Free and paid</a> &middot; <a href="${a.slug}.html#faq">Questions</a></p>
        </div>
        <a class="ax-shot" href="${a.slug}.html" tabindex="-1" aria-hidden="true"><img src="${a.shot[1]}" alt="${a.shot[2]}" width="600" height="1300"${i > 0 ? ' loading="lazy"' : ""}></a>
      </article>`;

const out = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0f1110" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Graysmith Labs">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${BASE}/assets/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@GraysmithLabs">
<meta name="twitter:image" content="${BASE}/assets/og.jpg">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${fonts}
<link rel="stylesheet" href="../styles.css">
<link rel="stylesheet" href="index.css">
<script src="../main.js" defer></script>
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${header}
<main id="main">
  <div class="wrap">
    <p class="crumbs"><a href="../">Graysmith Labs</a> &nbsp;/&nbsp; Apps</p>
    <div class="ax-top">
      <h1>${cap(n)} apps, each good at one thing.</h1>
      <p class="lede">Every app here is free to download and does one job well, with no account to make. ${names(android)} are on Android too.</p>
      <nav class="ax-jump" aria-label="Apps">${apps.map((a) => `<a href="#${a.slug}"><img src="${a.icon}" alt="" width="28" height="28">${esc(a.name)}</a>`).join("")}</nav>
    </div>
    <div class="ax-list">
${apps.map(row).join("\n")}
    </div>
${soon.map((a) => `    <p class="ax-foot">Coming next: <a href="${a.slug}.html">${esc(a.name)}</a>. ${esc(a.description)}</p>\n`).join("")}    <p class="ax-foot">Looking for something you can use right now in the browser? Try the <a href="../#tools">free tools</a>, read the <a href="../guides/">guides</a> or see how the apps <a href="../best/">compare with the alternatives</a>.</p>
  </div>
</main>
${footer}
</body>
</html>
`;

const pages = new Map([["apps/index.html", tagHtml(out, "apps/index.html")]]);
const sitemapPath = path.join(site, "sitemap.xml");
let sitemap = fs.readFileSync(sitemapPath, "utf8");
const line = `  <url><loc>${url}</loc></url>\n`;
if (!sitemap.includes(`<loc>${url}</loc>`)) sitemap = sitemap.replace(/(  <url><loc>https:\/\/graysmithlabs\.com\/apps\/)/, line + "$1");
pages.set("sitemap.xml", sitemap);

let stale = 0;
for (const [rel, content] of pages) {
  const file = path.join(site, rel);
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  if (rel === "sitemap.xml" ? stripLastmod(current) === stripLastmod(content) : current === content) continue;
  stale++;
  if (check) console.log(`stale: ${rel}`);
  else { fs.writeFileSync(file, content); console.log(`wrote ${rel}`); }
}
if (!check && stale) stampFile(site);
if (check && stale) process.exit(1);
console.log(check ? "apps index: up to date" : `apps index: ${apps.length} apps`);

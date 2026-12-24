#!/usr/bin/env node
// The Features section of every app page: one template, facts in features.json.
// One wide feature with a real screen, a second screen beside two cards of
// unequal height, then the rest as ruled rows. Never a grid of equal cards
// (HQ docs/design/slop.md, tells 1 and 2).
//
//   node tools/app-features/build.mjs            write
//   node tools/app-features/build.mjs --check    fail when a page is stale
//
// Owns only what sits between <!-- app:features --> markers, and the stamp on
// features.css. Text is HTML and must match tools/ai/products.json. top and
// height crop the screen, in pixels of the 600 px wide shot. The image version
// and alt text come from the same shot in the page's hero.
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const check = process.argv.includes("--check");
const data = JSON.parse(fs.readFileSync(path.join(root, "tools/app-features/features.json"), "utf8"));
const products = JSON.parse(fs.readFileSync(path.join(root, "tools/ai/products.json"), "utf8"));
const stamp = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, "apps/features.css"))).digest("hex").slice(0, 8);

const words = (f) => `<h3>${f.title}</h3><p>${f.text}</p>`;
let stale = 0;

for (const { slug } of products.apps) {
  const app = data[slug];
  if (!app) throw new Error(`${slug} has no entry in tools/app-features/features.json`);
  const file = path.join(root, "apps", `${slug}.html`);
  const html = fs.readFileSync(file, "utf8");
  const hero = html.match(/<div class="phones[\s\S]*?<\/div>/)?.[0] ?? "";
  const screen = (f) => {
    const m = hero.match(new RegExp(`src="([^"]*/shot${f.shot}\\.jpg[^"]*)" alt="([^"]*)" width="(\\d+)" height="(\\d+)"`));
    if (!m) throw new Error(`${slug}: shot${f.shot} is not in the page's hero`);
    const position = ((f.top / (1304 - f.height)) * 100).toFixed(1);
    return `<img src="${m[1]}" alt="${m[2]}" width="${m[3]}" height="${m[4]}" loading="lazy" style="aspect-ratio:600/${f.height};object-position:50% ${position}%">`;
  };
  const block = `<!-- app:features -->
      <div class="fx" style="--fx-bg:${app.bg};--fx-fg:${app.fg}">
        <div class="fx-lead"><div>${words(app.lead)}</div>${screen(app.lead)}</div>
        <div class="fx-mid">
          <div class="fx-pic"><div>${words(app.picture)}</div>${screen(app.picture)}</div>
${app.cards.map((c) => `          <div class="fx-card">${words(c)}</div>`).join("\n")}
        </div>
        <div class="fx-rows">
${app.rows.map((r) => `          <div>${words(r)}</div>`).join("\n")}
        </div>
      </div>
<!-- /app:features -->`;
  // Free and paid, side by side, from the same facts as tools/ai/products.json:
  // every dollar amount here must be in that product's pricing line.
  const pl = app.plans;
  if (!pl) throw new Error(`${slug} has no plans in tools/app-features/features.json`);
  const pricing = products.apps.find((a) => a.slug === slug).pricing;
  for (const amount of pl.price.match(/\$[\d.,]*\d/g) ?? []) if (!pricing.includes(amount)) throw new Error(`${slug}: plans price ${amount} is not in products.json pricing`);
  const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
  const plans = `<!-- app:plans -->
      <div class="px" id="free">
        <div class="px-free"><p class="px-k">Free</p><h3>What you get without paying</h3>${list(pl.free)}</div>
        <div class="px-paid"><p class="px-k">${pl.paidName}</p><h3>${pl.paidTitle ?? `What ${pl.paidName} adds`}</h3>${list(pl.paid)}<p class="px-price">${pl.price}</p></div>
      </div>
<!-- /app:plans -->`;
  const plansMarker = /<!-- app:plans -->[\s\S]*?<!-- \/app:plans -->/;
  if (!plansMarker.test(html)) throw new Error(`${slug}: the app:plans markers are missing`);
  if (!/class="app-tag/.test(html) || !/class="lede app-lead/.test(html)) throw new Error(`${slug}: the hero needs its app-tag line and app-lead paragraph`);
  const marker = /<!-- app:features -->[\s\S]*?<!-- \/app:features -->/;
  const link = /href="features\.css(\?v=\w+)?"/;
  if (!marker.test(html) || !link.test(html)) throw new Error(`${slug}: markers or the features.css link are missing`);
  const next = html.replace(marker, () => block).replace(plansMarker, () => plans).replace(link, `href="features.css?v=${stamp}"`)
    // The hero stage stands on the app's own color (styles.css .phones).
    .replace(/<div class="phones([^"]*)"(?: style="[^"]*")?>/, (_, c) => `<div class="phones${c}" style="--stage:${app.bg};--stage-ink:${app.fg}">`);
  if (!next.includes(`--stage:${app.bg}`)) throw new Error(`${slug}: the hero has no <div class="phones"> to color`);
  if (next === html) continue;
  stale++;
  if (check) console.log(`stale: apps/${slug}.html`);
  else { fs.writeFileSync(file, next); console.log(`wrote apps/${slug}.html`); }
}
if (check && stale) process.exit(1);
console.log(stale ? `${stale} pages written` : "app features: up to date");

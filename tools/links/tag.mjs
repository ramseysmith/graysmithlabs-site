#!/usr/bin/env node
// Gives every App Store app link (href) on the site its campaign token, and the
// provider token once tools/links/config.json has it. Apple's campaign help says a
// link needs both pt and ct to appear in App Analytics.
//
//   node tools/links/tag.mjs            tag every page (run after any other builder)
//   node tools/links/tag.mjs --check    list wrong links, exit 1
//
// Builders import tagHtml (one page) or tagSite (every page) so a rebuild never
// drops the tokens: best, guides, invoice, countdown and holidays all do.
//
// Apple shows a campaign only after first downloads from 5 people, so pages of one
// kind share a token: guide, best, inv-trade, holiday-day, holiday-home, app-page.
// Tools keep one each. Review links, developer links and JSON LD are left alone.
import { badgeHtml } from "./badges.mjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { providerToken = "" } = JSON.parse(fs.readFileSync(path.join(SITE, "tools/links/config.json"), "utf8"));
if (!/^\d*$/.test(providerToken)) throw new Error("providerToken must be digits only");

export function campaign(file) {
  const p = file.split(path.sep).join("/");
  if (p === "index.html") return "home-strip";
  if (p.startsWith("guides/")) return "guide";
  if (p.startsWith("get/")) return "qr"; // tools/qr: the QR codes on the badge cards
  if (p.startsWith("best/")) return "best";
  if (p.startsWith("apps/")) return "app-page";
  if (/^holidays\/(index\.html)$/.test(p)) return "holiday-home";
  if (p === "holidays/calendar.html") return "holiday-calendar";
  if (p === "holidays/printable-calendar.html") return "holiday-printable";
  if (p === "holidays/food.html") return "holiday-food";
  if (p === "holidays/widget.html") return "holiday-widget";
  if (/^holidays\/[a-z]+-\d+\.html$/.test(p)) return "site_day";
  if (p.startsWith("holidays/")) return "holiday-day";
  if (/^invoice-generator\/[^/]+\/index\.html$/.test(p)) return "inv-trade";
  return (p.startsWith("white-noise/") ? "white-noise-generator" : p.split("/")[0].replace(/\.html$/, "")).slice(0, 30);
}

// Pages link styles.css and main.js with a hash of their content (Ramsey, Dec 16 2026: the new home
// card markup met a cached old stylesheet, max-age 600, and the store buttons sat on top of each
// other). A changed file gets a new URL, so no page ever pairs new markup with an old stylesheet.
const ASSET = /(href|src)="((?:\.\.\/)*|\/)?(styles\.css|main\.js)(?:\?v=\w+)?"/g;
const hashes = Object.fromEntries(["styles.css", "main.js"].map((f) =>
  [f, crypto.createHash("sha1").update(fs.readFileSync(path.join(SITE, f))).digest("hex").slice(0, 8)]));

const LINK = /href="(https:\/\/apps\.apple\.com\/(?:us\/)?app\/(?:[a-z0-9-]+\/)?id\d+)(\?[^"]*)?"/g;
// Play reads the install referrer, so the same campaign name shows in Play Console.
const PLAY = /href="(https:\/\/play\.google\.com\/store\/apps\/details\?id=[\w.]+)((?:&amp;|&)[^"]*)?"/g;

// Apple's smart banner carries the page's campaign too, so an install from it names the page
// group. Apple's help says a banner takes the campaign and provider tokens
// (developer.apple.com/help/app-store-connect/view-app-analytics/manage-campaigns); the banner
// page (developer.apple.com/documentation/webkit/promoting-apps-with-smart-app-banners) shows
// only app-id and app-argument, so affiliate-data is the long used spelling, to be confirmed by
// installs showing under these campaigns. app-argument is what the installed app gets on Open:
// only links the live app handles. CelebriDay 1.9.0 and older open Today on celebriday://today
// (and count widget_open with family site); SayBright's root is Today. Every other app gets none.
const BANNER = /(<meta name="apple-itunes-app" content=")([^"]*)(">)/g;
const APP_ARGUMENT = { 6760971240: "celebriday://today?from=site", 6767243151: "saybright:///" };
const APP_IDS = new Set(JSON.parse(fs.readFileSync(path.join(SITE, "tools/ai/products.json"), "utf8"))
  .apps.map((a) => String(a.appStoreId ?? "")).filter(Boolean));

// Throws on a banner for an app we do not sell, or for another app than the page links to.
function banner(html, rel) {
  return html.replace(BANNER, (all, open, content, close) => {
    const id = /(?:^|,)\s*app-id=(\d+)/.exec(content)?.[1];
    if (!id || !APP_IDS.has(id)) throw new Error(`${rel}: smart banner names no app of ours (${content})`);
    const linked = [...html.matchAll(/href="https:\/\/apps\.apple\.com\/[^"?]*\/id(\d+)/g)].map((m) => m[1]);
    if (linked.length && !linked.includes(id)) throw new Error(`${rel}: smart banner is for app ${id} but the page links ${[...new Set(linked)].join(", ")}`);
    const data = providerToken ? `, affiliate-data=pt=${providerToken}&amp;ct=${campaign(rel)}&amp;mt=8` : "";
    const argument = APP_ARGUMENT[id] ? `, app-argument=${APP_ARGUMENT[id]}` : "";
    return `${open}app-id=${id}${data}${argument}${close}`;
  });
}

// Tags every App Store and Google Play app link in one page. rel is the page path
// relative to the site root (it picks the campaign token).
export function tagHtml(html, rel, count = { links: 0 }) {
  return banner(badgeHtml(html, rel), rel)
    .replace(ASSET, (all, attr, up = "", file) => `${attr}="${up}${file}?v=${hashes[file]}"`)
    .replace(LINK, (all, base, query = "") => {
      if (query.includes("action=")) return all;
      count.links++;
      // A custom product page id (ppid) is kept so the link opens that page.
      const ppid = /[?&;]ppid=([\w-]+)/.exec(query)?.[1];
      // ct=challenge marks the badges of a reaction time challenge link and is kept too.
      const ct = /[?&;]ct=challenge(?=&|$)/.test(query) ? "challenge" : campaign(rel);
      return `href="${base}?${providerToken ? `pt=${providerToken}&amp;` : ""}ct=${ct}${ppid ? `&amp;ppid=${ppid}` : ""}&amp;mt=8"`;
    })
    .replace(PLAY, (all, base, query = "") => {
      if (query.includes("showAllReviews")) return all;
      count.links++;
      const ct = /utm_campaign%3Dchallenge(?=&|$)/.test(query) ? "challenge" : campaign(rel);
      return `href="${base}&amp;referrer=utm_source%3Dgraysmithlabs.com%26utm_medium%3Dweb%26utm_campaign%3D${ct}"`;
    });
}

// Tags every page under root (default the site). With check, writes nothing and
// returns the pages that would change.
export function tagSite({ check = false, root = SITE, quiet = false } = {}) {
  const count = { links: 0 };
  const wrong = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (e.name.startsWith(".") || ["tools", "node_modules"].includes(e.name)) continue;
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith(".html")) {
        const html = fs.readFileSync(path.join(root, rel), "utf8");
        let tagged;
        try { tagged = tagHtml(html, rel, count); }
        catch (e) {
          if (!check) throw e;
          wrong.push(rel);
          console.error(`FAIL ${e.message}`);
          continue;
        }
        if (tagged === html) continue;
        wrong.push(rel);
        if (check) console.error(`FAIL ${rel}: App Store or Google Play link or smart banner without its campaign token or app argument; run node tools/links/tag.mjs`);
        else fs.writeFileSync(path.join(root, rel), tagged);
      }
    }
  })("");
  if (!quiet || wrong.length) console.log(`${count.links} app links, ${wrong.length} pages ${check ? "wrong" : "changed"}, provider token ${providerToken ? "set" : "MISSING (Apple will not count these)"}`);
  return wrong;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  if (tagSite({ check }).length && check) process.exit(1);
}

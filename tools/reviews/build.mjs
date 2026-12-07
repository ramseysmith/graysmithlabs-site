#!/usr/bin/env node
// The review feed for the in app review sheet (HQ docs/review-sheet.md).
// Reads every app's public App Store customer reviews in each storefront of
// config.json, keeps only real 5 star quotes that pass the filter, and writes
// reviews/<slug>.json, which the apps fetch so new quotes arrive with no update.
//
//   node tools/reviews/build.mjs           rebuild every feed (the daily workflow runs it)
//   node tools/reviews/build.mjs --check   fail when a published quote is not, word for
//                                          word, a 5 star review the store still serves
//
// Quotes are copied as posted, with the nickname the store shows. Nothing here may
// write, shorten or merge a review (FTC 16 CFR 465, Apple 5.6). The feed carries the
// remote sheet switch per store (config.json sheet), so one commit hides the sheet.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CONFIG = JSON.parse(fs.readFileSync(path.join(SITE, "tools/reviews/config.json"), "utf8"));
const OUT = path.join(SITE, "reviews");

const MIN = 20;
const MAX = 240;
const PROFANE = /\b(fuck\w*|shit\w*|damn\w*|bitch\w*|ass|asshole\w*|crap\w*|hell|piss\w*|dick\w*|bastard\w*|wtf|stfu)\b/i;
const MONEY = /[$€£¥₹]|\b(price[sd]?|pricing|free|trial|subscri\w+|paywall|pay|paid|paying|purchase\w*|premium|pro version|money|cost\w*|cheap\w*|expensive|ads?|advert\w*|refund\w*|dollars?|bucks)\b/i;
const BUG = /\b(bugs?|buggy|crash\w*|glitch\w*|freez\w*|froze|broken|break[s]?|fix\w*|errors?|issues?|problems?|doesn'?t work|does not work|not working|stopped working|update[sd]?|wish it|please add)\b/i;
const PERSONAL = /@|https?:\/\/|www\.|\.com\b|\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b|\b\d{5,}\b/i;

const norm = (s) => String(s ?? "").replace(/[‘’]/g, "'").trim();

// Why a review cannot be quoted, or null when it can.
export function reject(r, { competitors = [], exclude = [] } = {}) {
  if (Number(r.rating) !== 5) return "not 5 stars";
  if (exclude.includes(r.id) || exclude.includes(r.nickname)) return "excluded";
  const body = norm(r.body);
  if (body.length < MIN) return "too short";
  if (body.length > MAX) return "too long";
  const text = `${norm(r.title)}\n${body}`;
  if (PROFANE.test(text)) return "profanity";
  if (MONEY.test(text)) return "price or free wording";
  if (BUG.test(text)) return "bug talk";
  if (PERSONAL.test(text) || PERSONAL.test(norm(r.nickname))) return "personal data";
  for (const name of competitors) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${esc}\\b`).test(text)) return `names ${name}`;
  }
  return null;
}

// Apple RSS entries to plain reviews.
export function parseRss(json, country) {
  const raw = json?.feed?.entry;
  const list = !raw ? [] : Array.isArray(raw) ? raw : [raw];
  return list
    .filter((e) => e && e["im:rating"])
    .map((e) => ({
      store: "app_store",
      country,
      date: String(e.updated?.label ?? "").slice(0, 10),
      rating: Number(e["im:rating"]?.label ?? 0),
      title: e.title?.label ?? "",
      body: e.content?.label ?? "",
      nickname: e.author?.name?.label ?? "",
      id: String(e.id?.label ?? ""),
    }));
}

// The feed file for one app from every review fetched for it.
export function feedFor(app, reviews, rating, config = CONFIG) {
  const seen = new Set();
  const quotes = reviews
    .filter((r) => r.id && !seen.has(r.id) && seen.add(r.id))
    .filter((r) => !reject(r, config))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .slice(0, config.maxQuotes ?? 12)
    .map(({ store, country, date, rating, title, body, nickname, id }) => ({
      store, country, date, rating, title: title.trim(), body: body.trim(), nickname, id,
    }));
  const mode = quotes.length >= 3 ? "carousel" : quotes.length ? "single" : "first";
  const sheet = { ...config.sheet.default, ...(config.sheet[app.slug] || {}) };
  return {
    app: app.name,
    slug: app.slug,
    sheet,
    mode,
    label: config.label,
    rating,
    links: {
      ios: {
        write: `https://apps.apple.com/app/id${app.appStoreId}?action=write-review`,
        all: `https://apps.apple.com/us/app/id${app.appStoreId}?see-all=reviews`,
      },
    },
    reviews: quotes,
  };
}

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { accept: "application/json" } });
    if (res.ok) return res.json();
    if (attempt >= 3 || res.status < 500) throw new Error(`${url} HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
}

// Every review the store serves for one app, across the configured storefronts.
// Throws when any storefront fails, so a bad night never drops a real quote.
async function fetchReviews(app, countries) {
  const all = [];
  for (const country of countries) {
    const json = await getJson(`https://itunes.apple.com/${country}/rss/customerreviews/id=${app.appStoreId}/sortBy=mostRecent/json`);
    all.push(...parseRss(json, country));
  }
  return all;
}

function apps() {
  const products = JSON.parse(fs.readFileSync(path.join(SITE, "tools/ai/products.json"), "utf8"));
  return products.apps.filter((a) => a.appStoreId).map((a) => ({ slug: a.slug, name: a.name, appStoreId: String(a.appStoreId) }));
}

async function build() {
  const list = apps();
  const ids = list.map((a) => a.appStoreId).join(",");
  const lookup = await getJson(`https://itunes.apple.com/lookup?id=${ids}&country=us`);
  const byId = Object.fromEntries((lookup.results || []).map((r) => [String(r.trackId), r]));
  fs.mkdirSync(OUT, { recursive: true });
  let failed = 0;
  for (const app of list) {
    let reviews;
    try {
      reviews = await fetchReviews(app, CONFIG.countries);
    } catch (e) {
      failed++;
      console.error(`${app.slug}: kept the last feed, ${e.message}`);
      continue;
    }
    const m = byId[app.appStoreId];
    const rating = m ? { store: "app_store", country: "us", average: Number(m.averageUserRating || 0), count: Number(m.userRatingCount || 0) } : null;
    const feed = feedFor(app, reviews, rating);
    const file = path.join(OUT, `${app.slug}.json`);
    const text = JSON.stringify(feed, null, 2) + "\n";
    const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    if (before !== text) fs.writeFileSync(file, text);
    console.log(`${app.slug}: ${feed.mode}, ${feed.reviews.length} quotes of ${reviews.length} reviews${before === text ? "" : " (changed)"}`);
  }
  if (failed === list.length) process.exit(1);
}

async function check() {
  let bad = 0;
  for (const app of apps()) {
    const file = path.join(OUT, `${app.slug}.json`);
    if (!fs.existsSync(file)) { console.error(`${app.slug}: no reviews/${app.slug}.json`); bad++; continue; }
    const feed = JSON.parse(fs.readFileSync(file, "utf8"));
    const live = await fetchReviews(app, [...new Set(feed.reviews.map((r) => r.country))]);
    const byId = new Map(live.map((r) => [r.id, r]));
    for (const q of feed.reviews) {
      const r = byId.get(q.id);
      const same = r && r.rating === 5 && q.rating === 5 && r.body.trim() === q.body && r.title.trim() === q.title && r.nickname === q.nickname;
      if (!same) { console.error(`${app.slug}: quote ${q.id} by ${q.nickname} is not a 5 star review the store serves as written`); bad++; }
      else if (reject(q, CONFIG)) { console.error(`${app.slug}: quote ${q.id} fails the filter (${reject(q, CONFIG)})`); bad++; }
    }
    if (typeof feed.sheet?.ios !== "boolean" || typeof feed.sheet?.android !== "boolean") { console.error(`${app.slug}: sheet switch missing`); bad++; }
  }
  if (bad) process.exit(1);
  console.log("review feeds: every quote is a real 5 star review, word for word");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  (process.argv.includes("--check") ? check() : build()).catch((e) => { console.error(e.message); process.exit(1); });
}

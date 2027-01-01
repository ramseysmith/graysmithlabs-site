#!/usr/bin/env node
// Builds the CelebriDay daily holiday pages for graysmithlabs.com.
//
//   node build.mjs --site ../graysmithlabs-site                      rebuild from the site's holidays/data.json
//   node --experimental-strip-types build.mjs --site S --app ../celebriday --verification V
//                      refresh data.json from the app, then rebuild (stops before writing if a page
//                      would be lost or a rule kind is unknown)
//   add --today 2026-10-10 to pin the "today" page (defaults to the date in America/Denver)
//
// Writes into the site: holidays/index.html, holidays/<month>.html, holidays/<month>-<day>.html,
// holidays/data.json, holidays/holidays.css, and the holiday URLs in sitemap.xml.
//
// Only observances whose date was verified against a public source are published
// (status "verified" in verification.json). Moving holidays come from the app's rules
// and are placed on their date for the current and next year.

import { answerApp } from "../links/answer-app.mjs";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { tagSite } from "../links/tag.mjs";
import { ADS, ADS_HEAD } from "./ads.mjs";
import { stampFile } from "../sitemap/lastmod.mjs";
import { writeEmbed, WIDGET_PAGE } from "./embed.mjs";
import { amazonForDate, DISCLOSURE } from "./amazon.mjs";
import { resolveRule } from "./rules.mjs";
import { SPELLED, FEDERAL } from "./names.mjs";
import { writePrintable, printYear, PRINT_PAGE, FOOD_PAGE } from "./printable.mjs";
import { plain, byHoliday, unknownKinds, movedUnverified, goneNames, goneDayPages, undated } from "./guard.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]);
    return acc;
  }, [])
);
if (!args.site) {
  console.error("usage: node build.mjs --site DIR [--app DIR --verification FILE] [--today YYYY-MM-DD] [--allow-gone \"name or slug,...\"]");
  process.exit(1);
}
const SITE = path.resolve(args.site);
const OUT = path.join(SITE, "holidays");
const HERE = path.dirname(new URL(import.meta.url).pathname);
fs.mkdirSync(OUT, { recursive: true });

const ORIGIN = "https://graysmithlabs.com";
const APP_ID = "6760971240";
const APP_URL = `https://apps.apple.com/us/app/celebriday/id${APP_ID}`;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// Dec 15 2026: AdSense rejected the site again for Low value content while 273 noindexed
// thin day pages still carried the ad script, so pages marked noindex never load ads.
// AdSense: tags only when ads.json enabled is true; ads.txt follows the publisher id (tools/holidays/ads.mjs).
function adSlot(kind) {
  const id = ADS?.slots?.[kind];
  if (!ADS?.enabled || !/^\d{6,20}$/.test(id ?? "")) return "";
  return `    <aside class="hd-ad" aria-label="Advertisement">
      <ins class="adsbygoogle" style="display:block" data-ad-client="${ADS.publisherId}" data-ad-slot="${id}" data-ad-format="auto" data-full-width-responsive="true"></ins>
      <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
    </aside>
`;
}

// Only day pages with proven search demand, or kept on purpose, are indexed
// (tools/holidays/indexed.json; AdSense called the thin ones Low value content).
const INDEXED = JSON.parse(fs.readFileSync(path.join(HERE, "indexed.json"), "utf8"));
const INDEXED_DAYS = new Set([...INDEXED.seen, ...INDEXED.keep]);
// A page also needs something of its own to say: a story of 300 words or more on at
// least one observance (the AdSense Low value content bar). A shorter story still
// shows, but the page stays noindex until tools/holidays/story_add.mjs fills it.
const STORY_MIN = 300;
const storyWords = (s) => String(s?.story ?? s ?? "").split(/\s+/).filter(Boolean).length;
const isIndexed = (data, m, d) => {
  if (!INDEXED.enabled) return true;
  // A page can wait for a read (PLAN.md day pages hold); the daily build opens it on the date.
  const hold = INDEXED.holdUntil?.[slug(m, d)];
  if (hold && new Date().toISOString().slice(0, 10) < hold) return false;
  const { all, moving } = dayEntries(data, m, d);
  return (INDEXED_DAYS.has(slug(m, d)) || moving.length > 0) && all.some((h) => storyWords(storyOf(h, m, d)) >= STORY_MIN);
};
// Item 109 (Dec 21 2026): AdSense judges what its reviewer clicks into, so no built page links
// a noindexed day page. Such a day shows as plain text; it links again once its story passes.
const dayHref = (data, m, d) => (isIndexed(data, m, d) ? `${slug(m, d)}.html` : null);
const linkOr = (href, cls, inner) => (href ? `<a${cls ? ` class="${cls}"` : ""} href="${href}">${inner}</a>` : `<div${cls ? ` class="${cls}"` : ""}>${inner}</div>`);

const CATEGORY_LABEL = {
  food: "Food", awareness: "Awareness", fun: "Fun", cultural: "Culture", nature: "Nature",
  tech: "Tech", health: "Health", arts: "Arts", sports: "Sports", other: "Observance",
};

// ---------- data ----------

const ALLOW_GONE = new Set(String(args["allow-gone"] ?? "").split(",").map((x) => x.trim()).filter(Boolean));
function stop(what, names) {
  console.error(`holidays: stopped, nothing written. ${what}: ${names.join("; ")}`);
  process.exit(1);
}

async function loadMovingFromApp(appDir) {
  const src = fs.readFileSync(path.join(appDir, "src/data/movingHolidays.ts"), "utf8")
    .replace(/^import .*$/m, "type Holiday = any;");
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "holidays-")), "moving.ts");
  fs.writeFileSync(tmp, src);
  const mod = await import(pathToFileURL(tmp).href);
  return mod.MOVING_HOLIDAYS.map(({ rule, holiday }) => ({ rule, ...pick(holiday) }));
}

function pick(h) {
  return { name: h.name, emoji: h.emoji, category: h.category, description: h.description };
}

async function refreshData() {
  const fixedAll = JSON.parse(fs.readFileSync(path.join(args.app, "src/data/holidays.json"), "utf8"));
  const verification = JSON.parse(fs.readFileSync(args.verification, "utf8"));
  const status = new Map(verification.map((v) => [`${v.month}/${v.day}/${plain(v.name)}`, v.status]));
  let kept = 0, dropped = 0;
  const fixed = fixedAll.map((e) => {
    const holidays = e.holidays.filter((h) => status.get(`${e.month}/${e.day}/${plain(h.name)}`) === "verified").map(pick);
    kept += holidays.length;
    dropped += e.holidays.length - holidays.length;
    return { month: e.month, day: e.day, holidays };
  });
  const moving = await loadMovingFromApp(args.app);
  const data = { source: "CelebriDay app data, verified dates only", fixed, moving };
  // Nothing is written until the checks in the main block pass.
  const moved = movedUnverified(fixedAll, verification);
  if (moved.length) stop("observances verified under another date (add a verification.json row for the new date)", moved);
  console.log(`data.json: ${kept} verified fixed observances published, ${dropped} held back, ${moving.length} moving`);
  return data;
}

// ---------- helpers ----------

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (m, d) => `${MONTHS[m - 1].toLowerCase()}-${d}`;
const monthSlug = (m) => MONTHS[m - 1].toLowerCase();
// Dec 16 2026: day and month pages carry most of the site's impressions but never linked the
// month's weird holidays guide (5 internal links each, December at 0 impressions). Link every
// guide that exists on disk, so a new month's guide gets its links on the next build.
const weirdGuide = (m) => fs.existsSync(path.join(SITE, "guides", `weird-holidays-${monthSlug(m)}.html`))
  ? `../guides/weird-holidays-${monthSlug(m)}.html` : null;
// From the 20th a day page also links next month's guide, so Google crawls it before its month
// starts (Dec 25 2026: the January guide had 1 impression in 23 days, linked from no December day).
const nextWeird = (m, d) => { const n = (m % 12) + 1; const g = d >= 20 && weirdGuide(n); return g ? `\n      <p class="hd-guide"><a href="${g}">Coming up: weird holidays in ${MONTHS[n - 1]}</a></p>` : ""; };
const weirdLink = (m) => { const g = weirdGuide(m); return g ? `<p class="hd-guide"><a href="${g}">More weird holidays in ${MONTHS[m - 1]}, the strangest days of the month</a></p>` : ""; };
// Month pages only: a whole month cause belongs next to a month, and a day page would repeat it 366 times.
const AWARENESS = "awareness-months-2027.html";
const awarenessLink = () => fs.existsSync(path.join(SITE, "guides", AWARENESS))
  ? `\n    <p class="hd-guide"><a href="../guides/${AWARENESS}">Awareness months and weeks in 2027, with sources</a></p>` : "";
const label = (m, d) => `${MONTHS[m - 1]} ${d}`;
const isLeap = (y) => new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1;

function todayInNewYork() {
  if (typeof args.today === "string") return args.today;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

// "Today's National Day: <name>, Dec 24", the longest form that fits 60 characters.
function todayTitle(names, short) {
  const lead = "Today's National Day";
  if (!names.length) return `What Day Is It Today? ${lead}, Date and Week`;
  const options = [
    ...(names.length > 1 ? [`${lead}: ${names[0]} and ${names[1]}, ${short}`] : []),
    `${lead}: ${names[0]}, ${short}`,
    `${lead}: ${names[0]}`,
  ];
  return options.find((t) => t.length <= 60) ?? `${names[0]}, ${short}`;
}
const h1Names = (names) => (names.length < 3 && listNames(names).length <= 60 ? listNames(names) : `${names[0]} and more`);

function listNames(names) {
  if (names.length <= 1) return names.join("");
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function fitSentences(parts, max) {
  let out = "";
  // Each part is a sentence or a list of alternatives, longest first; the first that fits wins.
  for (const part of parts) {
    for (const p of [part].flat().filter(Boolean)) {
      const next = out ? `${out} ${p}` : p;
      if (next.length <= max) { out = next; break; }
    }
  }
  return out;
}

function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:]$/, "") + ".";
}

// Each moving holiday sits on its next occurrence on or after today, so it shows
// on exactly one date page. The daily rebuild moves it forward once it passes.
let NEXT_MOVING = null;
function placeMoving(data, todayIso) {
  const [y, m, d] = todayIso.split("-").map(Number);
  const today = Date.UTC(y, m - 1, d);
  NEXT_MOVING = data.moving.map((mh) => {
    for (const year of [y, y + 1, y + 2, y + 3, y + 4]) {
      const r = resolveRule(mh.rule, year);
      if (r && r.getTime() >= today) return { ...mh, at: r };
    }
    return null;
  }).filter(Boolean);
}

// Every observance on month/day.
// Where each published date was checked (tools/holidays/verification.json), shown
// on the day page so readers and crawlers can see the source behind the date.
const SOURCES = (() => {
  try {
    const list = JSON.parse(fs.readFileSync(path.join(HERE, "verification.json"), "utf8"));
    return Object.fromEntries(list.filter((v) => v.status === "verified" && /^https:\/\//.test(v.source ?? "")).map((v) => [`${v.month}-${v.day}|${v.name}`, v.source]));
  } catch {
    return {};
  }
})();

const sourceOf = byHoliday(SOURCES);

function dayEntries(data, m, d) {
  const fixed = (data.fixed.find((e) => e.month === m && e.day === d)?.holidays ?? []).map((h) => ({ ...h, source: sourceOf(h, m, d) ?? undefined }));
  const moving = NEXT_MOVING
    .filter((mh) => mh.at.getUTCMonth() + 1 === m && mh.at.getUTCDate() === d)
    .map((mh) => ({ ...mh, year: mh.at.getUTCFullYear() }));
  return { moving, fixed, all: [...moving, ...fixed] };
}

// ---------- page shell (matches the app pages on the site) ----------

// Breadcrumb and WebPage structured data for every holiday page, worked out
// from its canonical URL: Holidays, then the month, then the day.
function pageLd(title, description, canonical) {
  const crumbs = [["Graysmith Labs", `${ORIGIN}/`], ["Holidays", `${ORIGIN}/holidays/`]];
  const slug = canonical.replace(`${ORIGIN}/holidays/`, "").replace(/\.html$/, "");
  const [monthPart, dayPart] = slug.split("-");
  const mi = MONTHS.findIndex((n, i) => monthSlug(i + 1) === `${monthPart}.html` || monthSlug(i + 1).replace(/\.html$/, "") === monthPart);
  if (mi >= 0) {
    crumbs.push([MONTHS[mi], `${ORIGIN}/holidays/${monthSlug(mi + 1)}.html`.replace(/\.html\.html$/, ".html")]);
    if (dayPart) crumbs.push([`${MONTHS[mi]} ${Number(dayPart)}`, canonical]);
  }
  const graph = [
    { "@type": "WebPage", "@id": canonical, url: canonical, name: title, description, isPartOf: { "@type": "WebSite", name: "Graysmith Labs", url: `${ORIGIN}/` }, inLanguage: "en" },
    { "@type": "BreadcrumbList", itemListElement: crumbs.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) },
  ];
  return `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph })}</script>\n`;
}

function shell({ title, description, canonical, body, extraHead = "" }) {
  extraHead = pageLd(title, description, canonical) + extraHead;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta name="apple-itunes-app" content="app-id=${APP_ID}">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0f1110" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Graysmith Labs">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${ORIGIN}/assets/apps/celebriday/og.jpg?v=1.9.0.1216">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="CelebriDay app screens on iPhone, free on the App Store">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@GraysmithLabs">
<meta name="twitter:image" content="${ORIGIN}/assets/apps/celebriday/og.jpg?v=1.9.0.1216">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../styles.css">
<link rel="stylesheet" href="holidays.css">
<script src="../main.js" defer></script>
${/noindex/.test(extraHead) ? "" : ADS_HEAD}${extraHead}</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-head">
  <div class="wrap">
    <a class="mark" href="../">Graysmith Labs</a>
    <nav class="nav" aria-label="Main">
      <div class="nav-links" id="nav-links">
        <a href="../#apps">Apps</a>
        <a href="../#tools">Free tools</a>
        <a href="../holidays/">Holidays</a>
        <a href="../guides/">Guides</a>
        <a href="../about.html">About</a>
        <a class="menu-cta" href="../#apps">Get the apps &rarr;</a>
      </div>
      <a class="btn sm" href="../#apps">Get the apps</a>
      <button class="menu-btn" type="button" aria-controls="nav-links" aria-expanded="false" aria-label="Open menu"><span></span><span></span></button>
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-foot">
  <div class="wrap">
    <div class="foot-grid">
      <div>
        <a class="mark" href="../">Graysmith Labs</a>
        <p class="blurb">An independent app maker. Seven apps for iPhone, four also on Android, plus free web tools.</p>
      </div>
      <div>
        <span class="label">Holidays</span>
        <ul>
          <li><a href="./">What holiday is it today?</a></li>
          <li><a href="calendar.html">Subscribe to the calendar</a></li>
${MONTHS.map((n, i) => `          <li><a href="${monthSlug(i + 1)}.html">${n}</a></li>`).join("\n")}
        </ul>
      </div>
      <div>
        <span class="label">Apps</span>
        <ul>
          <li><a href="../apps/celebriday.html">CelebriDay</a></li>
          <li><a href="../apps/drift.html">Drift</a></li>
          <li><a href="../apps/penvelo.html">Penvelo</a></li>
          <li><a href="../apps/blitztap.html">BlitzTap</a></li>
          <li><a href="../apps/saybright.html">SayBright</a></li>
          <li><a href="../apps/tubtender.html">TubTender</a></li>
          <li><a href="../apps/tallyhand.html">Tallyhand</a></li>
        </ul>
      </div>
      <div>
        <span class="label">Free tools</span>
        <ul>
          <li><a href="../holidays/">Today's holiday</a></li>
          <li><a href="../holidays/calendar.html">Holiday calendar feed</a></li>
          <li><a href="../invoice-generator/">Invoice generator</a></li>
          <li><a href="../estimate-generator/">Estimate generator</a></li>
          <li><a href="../work-order-generator/">Work order generator</a></li>
          <li><a href="../receipt-generator/">Receipt generator</a></li>
          <li><a href="../sign-pdf/">Sign a PDF</a></li><li><a href="../signature-maker/">Signature maker</a></li>
          <li><a href="../white-noise/">White noise generator</a></li>
          <li><a href="../sleep-calculator/">Sleep calculator</a></li>
          <li><a href="../hot-tub-calculator/">Hot tub calculator</a></li>
          <li><a href="../reaction-time-test/">Reaction time test</a></li><li><a href="../f1-reaction-time-test/">Start lights test</a></li><li><a href="../birthday-countdown/">Birthday countdown</a></li>
          <li><a href="../days-until-thanksgiving/">Thanksgiving countdown</a></li>
          <li><a href="../days-until-christmas/">Christmas countdown</a></li>
          <li><a href="../days-until-new-year/">New Year countdown</a></li>
          <li><a href="../days-until-valentines-day/">Valentine's Day countdown</a></li>
          <li><a href="../affirmations/">Affirmation of the day</a></li>
          <li><a href="../guides/">Guides</a></li><li><a href="../best/">App comparisons</a></li>
        </ul>
      </div>
      <div>
        <span class="label">Contact</span>
        <ul>
          <li><a href="mailto:ramsey@graysmithlabs.com?subject=Hello">ramsey@graysmithlabs.com</a></li>
          <li><a href="https://apps.apple.com/us/developer/graysmith-labs-llc/id1871756911">Our App Store page</a></li>
          <li><a href="https://play.google.com/store/apps/developer?id=Graysmith+Labs+LLC">Our Google Play page</a></li>
          <li><a href="../about.html">About and contact</a></li>
          <li><a href="https://valentinetide.com/?utm_source=graysmithlabs.com&amp;utm_medium=web&amp;utm_campaign=footer" rel="noopener">Valentine Tide</a></li>
          <li><a href="../privacy.html">Privacy policy</a></li>
        </ul>
      </div>
    </div>
    <div class="foot-base">
      <span>&copy; <span data-year>2026</span> Graysmith Labs LLC</span>
      <span>United States</span>
    </div>
  </div>
</footer>
</body>
</html>
`;
}

// CelebriDay's own drawings and stories (tools/holidays/editorial.mjs).
const EDITORIAL = JSON.parse(fs.readFileSync(path.join(HERE, "editorial.json"), "utf8"));
// The app's keys have no apostrophes in some names; readers get them spelled right.
const show = (n) => SPELLED[n] ?? n;
const artOf = byHoliday(EDITORIAL.art);
const storyOf = byHoliday(EDITORIAL.story);

function drawing(h, m, d, cls = "") {
  const a = artOf(h, m, d);
  if (!a) return "";
  return `<span class="hd-stage cat-${h.category}${cls ? ` ${cls}` : ""}"><img src="../assets/holidays/${a}.svg" alt="Drawing for ${esc(show(h.name))}" width="400" height="200" loading="lazy" decoding="async"></span>`;
}

// The next four dates of a moving holiday after the one on this page, worked out
// from the same rule, so the page answers "when is it next year" too.
function nextDates(h) {
  const out = [];
  for (let y = h.year + 1; y <= h.year + 4; y++) {
    const r = resolveRule(h.rule, y);
    if (r) out.push(`${label(r.getUTCMonth() + 1, r.getUTCDate())} in ${y}`);
  }
  return out.length ? ` After that: ${listNames(out)}.` : "";
}

function card(h, m, d, level = "h2") {
  const s = storyOf(h, m, d);
  const host = h.source ? new URL(h.source).hostname.replace(/^www\./, "") : "";
  const when = h.year
    ? `<p class="hd-when">The date moves each year. In ${h.year} it falls on ${WEEKDAYS[h.at.getUTCDay()]}, ${label(m, d)}.${nextDates(h)}</p>`
    : host ? `<p class="hd-when">Same date every year. Date checked against <a href="${esc(h.source)}" rel="noopener" target="_blank">${esc(host)}</a>. <a href="../about.html#dates">How we check</a>.</p>` : "";
  const body = s
    ? `<p class="hd-intro">${esc(h.description)}</p>
            ${s.story.split(/\n\n+/).map((p) => `<p>${esc(p)}</p>`).join("\n            ")}
            <h3>Ways to celebrate</h3>
            <ul class="hd-ways">${s.ways.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`
    : `<p>${esc(h.description)}</p>`;
  return `        <article class="hd-card${s ? " has-story" : ""}">
          ${drawing(h, m, d)}
          <div class="hd-body">
            <span class="tag">${CATEGORY_LABEL[h.category] ?? "Observance"}</span>
            <${level}>${esc(show(h.name))}</${level}>
            ${body}
            ${when}
          </div>
        </article>`;
}

// One small tile: drawing, date, names.
function tile(data, m, d, line) {
  const { all } = dayEntries(data, m, d);
  if (!all.length) return "";
  return `      <li id="d${m}-${d}">${linkOr(dayHref(data, m, d), "hd-tile", `${drawing(all[0], m, d)}<b>${line ?? label(m, d)}</b><span>${esc(all.map((h) => show(h.name)).join(", "))}</span>`)}</li>`;
}

// Search Console, Nov 2026: 98% of the today page's impressions and most clicks are on
// desktop, where a store button cannot install anything. The badge card (tools/links/badges.mjs,
// written from the btn-row with both store links) shows desktop visitors a QR code to
// get/celebriday/, which opens the right store for their phone; phones never see it.
const PLAY_URL = "https://play.google.com/store/apps/details?id=com.graysmithlabs.celebriday";
const STORE_BTNS = `<a class="btn" href="${APP_URL}" rel="noopener">Download on the App Store</a>
          <a class="btn ghost" href="${PLAY_URL}" rel="noopener">Get it on Google Play</a>`;

function appPitch(context) {
  return `      <aside class="hd-app">
        <img src="../assets/apps/celebriday/icon.png?v=1.9.0.1216" alt="CelebriDay app icon" width="64" height="64">
        <div>
          <h2>Get ${context} every morning</h2>
          <p>The drawings on this page come from CelebriDay, our app for iPhone and Android. It names the day's holiday each morning, with a fun fact and a card made for sharing. Today and tomorrow are free; Premium opens the whole year.</p>
          <div class="btn-row">
          ${STORE_BTNS}
          </div>
        </div>
      </aside>`;
}

// Three more days of the same kind, so each page links to its neighbors by topic.
function relatedDays(data, m, d, daysWithContent) {
  const own = (data.fixed.find((e) => e.month === m && e.day === d)?.holidays ?? [])[0];
  if (!own) return "";
  const order = [];
  for (let mm = 1; mm <= 12; mm++) for (let dd = 1; dd <= DAYS_IN[mm - 1]; dd++) order.push([mm, dd]);
  const start = order.findIndex(([a, b]) => a === m && b === d);
  const picks = [];
  for (let i = 1; i < order.length && picks.length < 4; i++) {
    const [mm, dd] = order[(start + i) % order.length];
    if (!daysWithContent.has(`${mm}-${dd}`)) continue;
    const list = data.fixed.find((e) => e.month === mm && e.day === dd)?.holidays ?? [];
    if (list[0]?.category === own.category && isIndexed(data, mm, dd)) picks.push([mm, dd]);
  }
  if (!picks.length) return "";
  return `    <section class="hd-related">
      <h2>More ${(CATEGORY_LABEL[own.category] ?? "Observance").toLowerCase()} days ahead</h2>
      <ul class="hd-tiles">
${picks.map(([mm, dd]) => tile(data, mm, dd)).join("\n")}
      </ul>
    </section>
`;
}

const BYLINE = `<p class="hd-by">Written and illustrated by <a href="../about.html">Graysmith Labs</a>, the makers of CelebriDay.</p>`;

// The Amazon link under today's holidays (tools/holidays/amazon.mjs). The page is written for
// one date, so it also carries the links for the days around it, for a device on another date.
function amazonBlock(data, date) {
  const near = {};
  for (let i = -2; i <= 4; i++) {
    const at = new Date(date.getTime() + i * 864e5);
    const l = amazonForDate(data, at, resolveRule);
    if (l) near[at.toISOString().slice(0, 10)] = { h: l.holiday, t: l.label, u: l.url };
  }
  const now = near[date.toISOString().slice(0, 10)];
  const inner = now ? `<a data-amz="${esc(now.h)}" href="${esc(now.u)}" rel="sponsored nofollow noopener">${esc(now.t)}</a> <small>${DISCLOSURE}</small>` : "";
  return { near, html: `    <p class="hd-amz" id="td-amz"${now ? "" : " hidden"}>${inner}</p>\n` };
}

const AMZ_CSS = `<style>.hd-amz{margin:20px 0 34px;font-size:15px}.hd-amz a{text-decoration:underline;text-underline-offset:3px;margin-right:6px}.hd-amz small{color:var(--muted);font-size:13px;display:inline-block}</style>\n`;

// ---------- pages ----------

function nextDays(m, d, n) {
  const out = [];
  let [mm, dd] = [m, d];
  for (let i = 0; i < n; i++) {
    dd++;
    if (dd > DAYS_IN[mm - 1]) { dd = 1; mm = mm === 12 ? 1 : mm + 1; }
    out.push([mm, dd]);
  }
  return out;
}

// Valentine Tide's gift guide, linked from the February 14 and February pages (Dec 24 2026).
const giftLink = (campaign) => `<p class="hd-guide">Valentine's gift idea from our goth surf apparel label: <a href="https://valentinetide.com/valentines-gifts.html?utm_source=graysmithlabs&amp;utm_medium=referral&amp;utm_campaign=${campaign}" rel="noopener">the Valentine Tide gift guide</a></p>`;
// A body link from every day and month page in a countdown's season to that countdown, so
// Google recrawls the countdown pages when their searches peak (Dec 18 2026: the New Year
// countdown fell out of Google Dec 7 while only the footer linked it).
const NEW_YEAR_LINES = `Read our <a href="../guides/new-year-affirmations.html">New Year affirmations</a>, one a day for January 1 to 7`;
function seasonLinks(m, d, lead) {
  const links = [];
  if (m === 11) links.push(`<a href="../days-until-thanksgiving/">how many days until Thanksgiving</a>`, `<a href="../days-until-christmas/">how many days until Christmas</a>`);
  if (m === 12 && d <= 25) links.push(`<a href="../days-until-christmas/">how many days until Christmas</a>`);
  if (m === 12) links.push(`<a href="../days-until-new-year/">how many days until New Year's</a>`);
  if ((m === 1 && d >= 2) || (m === 2 && d <= 14)) links.push(`<a href="../days-until-valentines-day/">how many days until Valentine's Day</a>`);
  // The week either side of January 1 also points at the affirmations written for it.
  const fresh = (m === 12 && d >= 26) || (m === 1 && d <= 7) ? `${lead}<p class="hd-count">Starting fresh? ${NEW_YEAR_LINES}.</p>` : "";
  if (!links.length) return fresh;
  const list = links.length === 1 ? links[0] : `${links.slice(0, -1).join(", ")} and ${links[links.length - 1]}`;
  return `${fresh}${lead}<p class="hd-count">Counting down? See ${list}.</p>`;
}

// Days where a much bigger day sat second or later: it leads the title, description,
// H1 and card order. Matched by name, so a moving holiday simply drops out in other years.
const LEAD = {
  "2-14": "Valentine's Day",
  "3-14": "Pi Day",
  "6-8": "Best Friends Day",
  "9-19": "Talk Like a Pirate Day",
  "10-4": "World Animal Day",
  "11-19": "World Toilet Day",
  "12-7": "National Pearl Harbor Remembrance Day",
  "12-23": "Festivus",
  "12-30": "National Bacon Day",
};

function dayPage(data, m, d, years, prev, next, daysWithContent) {
  const found = dayEntries(data, m, d).all;
  const lead = found.find((h) => show(h.name) === LEAD[`${m}-${d}`]);
  const all = lead ? [lead, ...found.filter((h) => h !== lead)] : found;
  const names = all.map((h) => show(h.name));
  const when = label(m, d);
  let title = `${when} Holidays: ${names[0]}`;
  if (names.length > 1) title += " and More";
  if (title.length > 60) title = `What Holiday Is It on ${when}?`;
  const told = all.some((h) => storyOf(h, m, d));
  const long = `What holiday is it on ${when}? ${listNames(names)}.${told ? " Where it came from and easy ways to celebrate, with drawings." : ""}`;
  const description = long.length <= 158 ? long : clip(`What holiday is it on ${when}? ${listNames(names)}.`, 155);
  const canonical = `${ORIGIN}/holidays/${slug(m, d)}.html`;
  const wk = years.map((y) => { const dt = new Date(Date.UTC(y, m - 1, d)); return dt.getUTCMonth() === m - 1 ? `${WEEKDAYS[dt.getUTCDay()]} in ${y}` : null; }).filter(Boolean);
  const body = `  <div class="wrap hd">
    <p class="crumbs"><a href="./">Holidays</a> &nbsp;/&nbsp; <a href="${monthSlug(m)}.html">${MONTHS[m - 1]}</a> &nbsp;/&nbsp; ${d}</p>
    <h1>What holiday is it on ${when}?${lead ? ` ${esc(names[0])}${names.length > 1 ? " and more" : ""}` : ""}</h1>
    <p class="lede">The national days on ${when} are ${esc(listNames(names))}.${wk.length ? ` It falls on a ${wk.join(" and a ")}.` : ""}</p>
    ${BYLINE}
${answerApp({ slug: "celebriday", apple: APP_URL, play: PLAY_URL })}    <div class="hd-grid">
${all.map((h) => card(h, m, d)).join("\n")}
    </div>
${relatedDays(data, m, d, daysWithContent)}${adSlot("day")}
    <section class="hd-related">
      <h2>The next three days after ${when}</h2>
      <ul class="hd-tiles">
${nextDays(m, d, 3).map(([mm, dd]) => tile(data, mm, dd)).join("\n")}
      </ul>
      <p><a href="${monthSlug(m)}.html">See every ${MONTHS[m - 1]} holiday in the ${MONTHS[m - 1]} guide</a></p>
      ${weirdLink(m)}${nextWeird(m, d)}${seasonLinks(m, d, "\n      ")}${m === 2 && d === 14 ? `\n      ${giftLink("holidays-february-14")}` : ""}
    </section>
    <nav class="pager" aria-label="Nearby days">
      <a href="${slug(...prev)}.html"><span><span class="label">Previous day</span><b>${label(...prev)}</b></span></a>
      <a class="next" href="${slug(...next)}.html"><span><span class="label">Next day</span><b>${label(...next)}</b></span></a>
    </nav>
  </div>`;
  const faqQ = `What national day is it on ${when}?`;
  const faqA = `The national days on ${when} are ${listNames(names)}.`;
  const faqLd = `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: faqQ, acceptedAnswer: { "@type": "Answer", text: faqA } }] })}</script>\n`;
  const extraHead = faqLd + (isIndexed(data, m, d) ? "" : `<meta name="robots" content="noindex, follow">\n`);
  return shell({ title, description, canonical, body, extraHead });
}

const MONTH_NOTES = [
  "January opens on a clean page. New Year's Day is followed by a long run of comfort food days, and the third Monday belongs to Martin Luther King Jr. Day, the only federal holiday set aside for volunteering.",
  "The shortest month is crowded. Groundhog Day, Valentine's Day and Presidents' Day anchor it, Mardi Gras usually lands here, and Leap Day shows up once every four years.",
  "March turns toward spring. Pi Day falls on 3.14, St. Patrick's Day follows three days later, and the clocks in most of the United States move ahead an hour on the second Sunday.",
  "April starts with a prank and ends with a tree: April Fools' Day on the 1st, Earth Day on the 22nd, Arbor Day on the last Friday. Easter falls here in most years.",
  "May is for mothers on the second Sunday and for remembrance on the last Monday. Between them sit nurses, teachers, bees and more grilled food days than any month before it.",
  "June brings Juneteenth, Father's Day and the solstice. Donuts get the first Friday, a tradition that began with the Salvation Army volunteers of the First World War.",
  "July in the United States means the 4th, and then a month of ice cream, hot dogs and long evenings. The 20th marks the first walk on the Moon.",
  "August has no federal holiday, so the small days get the spotlight: s'mores, left handers, dogs, book lovers and a stretch of summer fruit.",
  "September starts with Labor Day, honors grandparents the following Sunday, and ends with autumn. The 19th is for talking like a pirate.",
  "October is a long walk to Halloween. Before it come noodles, animals, teachers, World Smile Day on the first Friday and the first pumpkin days of the year.",
  "November holds Veterans Day and Thanksgiving, then Black Friday and Giving Tuesday in the week after. Between them is the best run of pie, stuffing and cranberry days on the calendar.",
  "December stacks up celebrations from many traditions: Saint Nicholas, Saint Lucia, the solstice, Christmas, Kwanzaa and New Year's Eve, with a cookie day nearly every week.",
];

// What people type is "national days in january", "... 2027" and "... for kids" (autocomplete,
// tools seo_demand, Dec 31 2026), so the month page answers those three in words.
const PICKS = JSON.parse(fs.readFileSync(path.join(HERE, "month_picks.json"), "utf8")).kids;
// The next time this month comes round: the year the page is about.
const yearOfMonth = (m, [y, now]) => (m >= now ? y : y + 1);

// The month's printable sheet, while the PDFs are for the year the page is about.
const printLink = (m, y) => (printYear() === y ? `\n    <p class="hd-more"><a class="link" href="printable-calendar.html">Print ${MONTHS[m - 1]} ${y} as a free calendar page &rarr;</a></p>\n    <p class="hd-more"><a class="link" href="food.html#${MONTHS[m - 1].toLowerCase()}">Only the food days in ${MONTHS[m - 1]} &rarr;</a></p>` : "");

function monthPage(data, m, today, daysWithContent) {
  const name = MONTHS[m - 1];
  const y = yearOfMonth(m, today);
  const tiles = [], names = [];
  for (let d = 1; d <= DAYS_IN[m - 1]; d++) {
    if (!daysWithContent.has(`${m}-${d}`)) continue;
    const real = d < 29 || m !== 2 || isLeap(y);
    const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()].slice(0, 3);
    tiles.push(tile(data, m, d, real ? `${wd}, ${name} ${d}` : `${name} ${d}, leap years`));
    if (real) for (const h of dayEntries(data, m, d).all) names.push([d, show(h.name)]);
  }
  const picks = (PICKS[m] ?? []).flatMap(([d, n, text]) => {
    // A renamed day drops its row and says so; month_picks.test.mjs fails on it. The daily publish goes on.
    if (!names.some(([nd, nn]) => nd === d && nn === n)) { console.warn(`month_picks.json: ${name} ${d} has no "${n}", row left out`); return []; }
    return { d, n, text, wd: WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] };
  });
  const federal = [...new Map(names.filter(([, n]) => FEDERAL.includes(n)).map(([d, n]) => [d, `${n} on ${name} ${d}`])).values()];
  const title = `National Days in ${name} ${y}, Day by Day`;
  const lead = names.filter(([, n]) => /^National /.test(n)).slice(0, 3).map(([d, n]) => `${n} (${d})`);
  const description = fitSentences([
    `Every national day in ${name} ${y} with its weekday${picks.length ? ", and the best ones for kids" : ""}.`,
    [`${listNames(lead)} and more.`, lead.length > 1 ? `${listNames(lead.slice(0, 2))} and more.` : ""],
    "Dates checked against named sources.",
  ], 155);
  const faq = [
    [`How many national days are in ${name} ${y}?`, `This page lists ${names.length} national days, holidays and observances for ${name} ${y}. Other lists carry more. We leave a day off when we cannot find its date at a source we can name.`],
    [`Which national days in ${name} are federal holidays?`, federal.length ? `${listNames(federal)} in ${y}. The rest of the days here are observances, so offices and banks stay open.` : `None. The United States has no federal holiday in ${name}, so offices and banks keep normal hours on every day listed here.`],
    ...(picks.length ? [[`What are good national days in ${name} for kids?`, `${listNames(picks.slice(0, 5).map((p) => `${p.n} (${name} ${p.d})`))} are easy ones to mark at home or in a classroom.`]] : []),
  ];
  const kids = picks.length ? `
    <h2>National days in ${name} for kids</h2>
    <p>${["","One","Two","Three","Four","Five","Six","Seven","Eight"][picks.length]} that need almost nothing to celebrate, at home or in a classroom.</p>
    <ul class="hd-picks">
${picks.map((p) => `      <li>${dayHref(data, m, p.d) ? `<a href="${dayHref(data, m, p.d)}"><b>${esc(p.n)}</b></a>` : `<b>${esc(p.n)}</b>`}, ${p.wd}, ${name} ${p.d}. ${esc(p.text)}</li>`).join("\n")}
    </ul>` : "";
  const body = `  <div class="wrap hd">
    <p class="crumbs"><a href="./">Holidays</a> &nbsp;/&nbsp; ${name}</p>
    <h1>National days in ${name} ${y}</h1>
    <p class="lede">${MONTH_NOTES[m - 1]}</p>
    ${BYLINE}
    <ul class="hd-tiles">
${tiles.join("\n")}
    </ul>${printLink(m, y)}${kids}
    ${weirdLink(m)}${awarenessLink()}${seasonLinks(m, m === 1 ? 2 : 1, "\n    ")}${m === 2 ? `\n    ${giftLink("holidays-february")}` : ""}
${adSlot("month")}${appPitch("a new holiday")}
    <h2>Questions</h2>
    <div class="hd-faq">
${faq.map(([q, a]) => `      <div><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join("\n")}
    </div>
    <nav class="pager" aria-label="Other months">
      <a href="${monthSlug(m === 1 ? 12 : m - 1)}.html"><span><span class="label">Previous month</span><b>${MONTHS[(m + 10) % 12]}</b></span></a>
      <a class="next" href="${monthSlug(m === 12 ? 1 : m + 1)}.html"><span><span class="label">Next month</span><b>${MONTHS[m % 12]}</b></span></a>
    </nav>
  </div>`;
  const ld = `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) })}</script>\n`;
  return shell({ title, description, canonical: `${ORIGIN}/holidays/${monthSlug(m)}.html`, body, extraHead: ld });
}

const FAQ = [
  ["Are national days official?", "Most are not. In the United States only Congress and the president create federal holidays, and there are eleven of them. The rest are proclaimed by presidents, governors or mayors, adopted by the United Nations, or started by a club, a company or one stubborn person who kept at it."],
  ["What is the difference between a holiday and an observance?", "A holiday usually means time off: federal offices and many businesses close. An observance is a date people mark without closing anything, such as World Oceans Day or National Pickle Day."],
  ["Who decides when a national day falls?", "Whoever starts it. Some pick a birthday, as World Diabetes Day did with Frederick Banting's. Some pick a joke: Mad Hatter Day is October 6 because the Hatter's price tag reads 10/6. Others float, such as Thanksgiving on the fourth Thursday in November."],
  ["How do you check these dates?", "We publish a day only after finding its date at a source we can name, and each page links to it. Days that failed the check are left off, even when other lists carry them. If you spot a mistake, write to us and we will fix it."],
];

// Day of the year, ISO week and the length of the year, for the today page.
function dayFacts(y, m, d) {
  const t = Date.UTC(y, m - 1, d);
  const doy = Math.round((t - Date.UTC(y, 0, 1)) / 864e5) + 1;
  const wd = (new Date(t).getUTCDay() + 6) % 7;
  const th = new Date(t + (3 - wd) * 864e5), wy = th.getUTCFullYear();
  const jan4 = Date.UTC(wy, 0, 4);
  const week = 1 + Math.round(((th - jan4) / 864e5 - 3 + (new Date(jan4).getUTCDay() + 6) % 7) / 7);
  return { doy, week, len: isLeap(y) ? 366 : 365 };
}

// Big holidays that have their own countdown page on the site.
const COUNTDOWN = { "Christmas Day": "../days-until-christmas/", "New Year's Day": "../days-until-new-year/", Thanksgiving: "../days-until-thanksgiving/", "Valentines Day": "../days-until-valentines-day/" };

// The App Store card near the top of the today page. Before Christmas it leads with the
// app's Christmas countdown, the season's reason to install.
// The motive to install is tomorrow: the visitor searched for today, the app tells them
// what tomorrow is before they have to search again.
// Desktop visitors who will not scan still get a daily touch: one click subscribes Google
// Calendar to holidays/calendar.ics, and every event there links back to its day page.
const GCAL = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent("webcal://graysmithlabs.com/holidays/calendar.ics")}`;
function todayAppCard(nb, tomorrow) {
  const xmas = nb && nb.name === "Christmas Day";
  const heading = tomorrow
    ? `Tomorrow is <span id="td-tomorrow">${esc(tomorrow)}</span>. Your phone can tell you first.`
    : `Get today's holiday on your phone every morning`;
  // Once Christmas has passed, a link that counts down to the next one helps nobody.
  const nyLink = `<a href="../days-until-new-year/">how many days until New Year's</a>`;
  const cdLinks = xmas ? ` Counting down? See <a href="../days-until-christmas/">how many days until Christmas</a> and ${nyLink}.`
    : nb && nb.name === "New Year's Day" ? ` Counting down? See ${nyLink}. ${NEW_YEAR_LINES}.` : "";
  const lead = `You looked up the date. CelebriDay brings the day to you: each morning a note names the holiday, with a fun fact and a card made for sharing${xmas ? `, and its Coming up tab counts down to Christmas` : ""}.`;
  return answerApp({
    slug: "celebriday", apple: APP_URL, play: PLAY_URL, cls: "td-app", title: heading,
    text: `${lead} Today and tomorrow are free.${cdLinks}`,
    extra: ` &middot; <a href="${esc(GCAL)}" rel="noopener">Add to Google Calendar</a>`,
  }).trimEnd();
}

function indexPage(data, today, years, daysWithContent) {
  const [y, m, d] = today.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const { all } = dayEntries(data, m, d);
  const week = [];
  for (let i = 1; week.length < 8 && i < 40; i++) {
    const n = new Date(date);
    n.setUTCDate(n.getUTCDate() + i);
    const t = tile(data, n.getUTCMonth() + 1, n.getUTCDate(), `${WEEKDAYS[n.getUTCDay()]}, ${label(n.getUTCMonth() + 1, n.getUTCDate())}`);
    if (t) week.push(t);
  }
  // The big dates ahead, with how far off they are.
  const BIG = [[1, 1, "New Year's Day"], [2, 14, "Valentines Day"], [3, 17, "St. Patricks Day"], [6, 19, "Juneteenth"], [7, 4, "Independence Day"], [10, 31, "Halloween"], [11, 11, "Veterans Day"], [12, 25, "Christmas Day"]];
  const big = [];
  for (const [mm, dd, name] of BIG) {
    const h = dayEntries(data, mm, dd).fixed.find((x) => x.name === name);
    if (!h) continue;
    let at = Date.UTC(y, mm - 1, dd);
    if (at < date.getTime()) at = Date.UTC(y + 1, mm - 1, dd);
    big.push([at, h, mm, dd]);
  }
  for (const h of NEXT_MOVING) if (["Martin Luther King Jr. Day", "Easter Sunday", "Mothers Day", "Memorial Day", "Fathers Day", "Labor Day", "Thanksgiving"].includes(h.name)) big.push([h.at.getTime(), h, h.at.getUTCMonth() + 1, h.at.getUTCDate()]);
  big.sort((a, b) => a[0] - b[0]);
  const bigTiles = big.slice(0, 8).map(([at, h, mm, dd]) => {
    const off = Math.round((at - date.getTime()) / 864e5), dt = new Date(at);
    return `      <li>${linkOr(dayHref(data, mm, dd), "hd-tile", `${drawing(h, mm, dd)}<b>${esc(show(h.name))}</b><span>${WEEKDAYS[dt.getUTCDay()]}, ${label(mm, dd)}, ${dt.getUTCFullYear()}</span><span class="hd-off" data-at="${dt.toISOString().slice(0, 10)}">${off === 0 ? "Today" : off === 1 ? "Tomorrow" : `In ${off} days`}</span>`)}</li>`;
  });
  const todayBlock = all.length
    ? all.map((h) => card(h, m, d)).join("\n")
    : `        <article class="hd-card"><h2>A quiet day</h2><p>No verified observance on our list today. See the days ahead below.</p></article>`;
  // The page ranks for "what day is it" (Search Console, Nov 2026), so the title and the
  // top of the page answer that first, with today's date written in at build time.
  const f = dayFacts(y, m, d);
  const longDate = `${WEEKDAYS[date.getUTCDay()]}, ${label(m, d)}, ${y}`;
  const nextBig = big.find(([at]) => at >= date.getTime());
  const tmr = new Date(date.getTime() + 864e5);
  const tomorrowName = (() => { const h = dayEntries(data, tmr.getUTCMonth() + 1, tmr.getUTCDate()).all[0]; return h ? show(h.name) : ""; })();
  const nb = nextBig ? { name: show(nextBig[1].name), off: Math.round((nextBig[0] - date.getTime()) / 864e5), href: COUNTDOWN[nextBig[1].name] ?? dayHref(data, nextBig[2], nextBig[3]), at: new Date(nextBig[0]).toISOString().slice(0, 10) } : null;
  // Dec 9 2026: no date in the title. Google shows its own date box for "what day is it" and
  // keeps a cached title for days, so a dated title often showed yesterday's date (0.07% CTR at
  // position 5.7 on 85,897 impressions). The title now promises what the box lacks.
  // Dec 16 2026 (lesson L32): Google answers "what day is it" in its own box, so the snippet now
  // leads with the query it does not answer: "what is today's national day" (1,057 impressions,
  // position 9.2, 0 clicks in 28 days). The description opens with the day's national days.
  // Dec 24 2026: "what is today" (26,295 impressions, 13 clicks) and "what is today's national
  // day" (1,066, none). The title, H1 and first sentence name the day, rebuilt at New York
  // midnight (holidays.yml). The short date keeps a title Google cached honest.
  const names = all.map((h) => show(h.name));
  const title = todayTitle(names, `${MONTHS[m - 1].slice(0, 3)} ${d}`);
  const faq = [
    ["What day is it today?", `Today is ${longDate} in the United States. It is day ${f.doy} of ${f.len} in ${y}, in week ${f.week} of the year, with ${f.len - f.doy} days left. This page is rebuilt every night and corrects itself to the date on your device.`],
    ["What week of the year is it?", `It is week ${f.week}, counted the ISO way: weeks start on Monday, and week 1 is the week that holds the year's first Thursday. Some calendars that start weeks on Sunday can show a number one higher or lower.`],
    ...(names.length ? [["What national day is it today?", `Today, ${longDate}, is ${listNames(names)}. Tomorrow${tomorrowName ? ` is ${tomorrowName}` : " has its own list"}; the CelebriDay app names each day's holiday every morning.`]] : []),
    ...FAQ,
  ];
  // Whole sentences only, added while they fit, so the snippet never ends in a cut sentence
  // (Dec 8 ended "...Pretend to Be a Time Traveler Day. Christmas Day.").
  const description = fitSentences([
    names.length ? [`Today's national day: ${listNames(names)}.`, `Today's national day: ${names[0]}.`] : "",
    `It is ${longDate}, day ${f.doy} of the year and week ${f.week}.`,
    nb && nb.off > 0 ? `${nb.name} is ${nb.off === 1 ? "tomorrow" : `in ${nb.off} days`}.` : "",
    "See every holiday today and the days ahead.",
  ], 158);
  const amz = amazonBlock(data, date);
  const script = `<script>
/* A tap on the Amazon link: the holiday's name and the page under a new random number. No cookie, nothing about the person. */
(function () {
  if (!/(^|\\.)graysmithlabs\\.com$/.test(location.hostname)) return;
  function tap(e) {
    var a = e.target.closest && e.target.closest("a[data-amz]");
    if (!a || (e.type === "auxclick" && e.button !== 1)) return;
    try {
      fetch("https://us.i.posthog.com/i/v0/e/", { method: "POST", keepalive: true, body: JSON.stringify({
        api_key: "phc_vMLLD6ip4tqbFEKexKPgbqgaG45ScfsZcBfvfULsNC8L", event: "web_affiliate_tap",
        distinct_id: "web-tap-" + Math.random().toString(36).slice(2, 12),
        properties: { holiday: a.getAttribute("data-amz"), page: location.pathname, $process_person_profile: false }
      }) }).catch(function () {});
    } catch (err) {}
  }
  document.addEventListener("click", tap, true);
  document.addEventListener("auxclick", tap, true);
})();
(function () {
  var AMZ = ${JSON.stringify(amz.near).replace(/</g, "\\u003c")}, SAID = ${JSON.stringify(DISCLOSURE)};
  var M = ${JSON.stringify(MONTHS)}, W = ${JSON.stringify(WEEKDAYS)};
  var now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1, d = now.getDate();
  var built = ${JSON.stringify(today)};
  var local = y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  if (local === built) return;
  function facts() {
    var t = Date.UTC(y, m - 1, d), start = Date.UTC(y, 0, 1), doy = Math.round((t - start) / 864e5) + 1;
    var len = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
    var wd = (new Date(t).getUTCDay() + 6) % 7, th = new Date(t + (3 - wd) * 864e5), wy = th.getUTCFullYear();
    var week = 1 + Math.round(((th - Date.UTC(wy, 0, 4)) / 864e5 - 3 + (new Date(Date.UTC(wy, 0, 4)).getUTCDay() + 6) % 7) / 7);
    var set = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    set("td-weekday", W[now.getDay()]);
    set("td-date", M[m - 1] + " " + d + ", " + y);
    set("td-doy", doy); set("td-len", len); set("td-week", week); set("td-left", len - doy); set("td-year", y);
  }
  function amazon() {
    var el = document.getElementById("td-amz"), l = AMZ[local];
    if (!el) return;
    el.textContent = "";
    el.hidden = !l;
    if (!l) return;
    var a = document.createElement("a"); a.href = l.u; a.rel = "sponsored nofollow noopener"; a.setAttribute("data-amz", l.h); a.textContent = l.t;
    var s = document.createElement("small"); s.textContent = SAID;
    el.appendChild(a); el.appendChild(document.createTextNode(" ")); el.appendChild(s);
  }
  function go() {
    facts();
    amazon();
    document.querySelectorAll("[data-at]").forEach(function (el) {
      var n = Math.round((Date.parse(el.dataset.at) - Date.UTC(y, m - 1, d)) / 864e5);
      if (n >= 0) el.textContent = n === 0 ? "Today" : n === 1 ? "Tomorrow" : "In " + n + " days";
    });
    fetch("data.json").then(function (r) { return r.json(); }).then(function (data) {
      var list = ((data.fixed.find(function (e) { return e.month === m && e.day === d; }) || {}).holidays || []);
      var heading = document.getElementById("today-date");
      var grid = document.getElementById("today-grid");
      var link = document.getElementById("today-link");
      var tm = new Date(y, m - 1, d + 1), tEl = document.getElementById("td-tomorrow");
      var tList = ((data.fixed.find(function (e) { return e.month === tm.getMonth() + 1 && e.day === tm.getDate(); }) || {}).holidays || []);
      if (tEl && tList.length) tEl.textContent = tList[0].name;
      if (!heading || !grid) return;
      heading.textContent = W[now.getDay()] + ", " + M[m - 1] + " " + d;
      var fd = document.getElementById("fun-date");
      if (fd) fd.textContent = heading.textContent;
      if (link) link.href = M[m - 1].toLowerCase() + "-" + d + ".html";
      if (!list.length) return;
      var first = list[0].name;
      var h1 = document.getElementById("td-h1-name");
      var both = list.length === 2 ? first + " and " + list[1].name : first;
      if (h1) h1.textContent = list.length < 3 && both.length <= 60 ? both : first + " and more";
      document.title = "Today's National Day: " + first + ", " + M[m - 1].slice(0, 3) + " " + d;
      var nEl = document.getElementById("today-names");
      if (nEl) { var ns = list.map(function (h) { return h.name; }); nEl.textContent = ns.length < 3 ? ns.join(" and ") : ns.slice(0, -1).join(", ") + " and " + ns[ns.length - 1]; var fn = document.getElementById("fun-names"); if (fn) fn.textContent = nEl.textContent; }
      grid.innerHTML = "";
      list.forEach(function (h) {
        var a = document.createElement("article"); a.className = "hd-card";
        if (h.art) {
          var s = document.createElement("span"); s.className = "hd-stage cat-" + h.category;
          var im = document.createElement("img"); im.src = "../assets/holidays/" + h.art + ".svg"; im.alt = "Drawing for " + h.name; im.width = 400; im.height = 200; s.appendChild(im); a.appendChild(s);
        }
        var b = document.createElement("div"); b.className = "hd-body";
        var h2 = document.createElement("h2"); h2.textContent = h.name;
        var p = document.createElement("p"); p.textContent = h.description;
        b.appendChild(h2); b.appendChild(p); a.appendChild(b); grid.appendChild(a);
      });
    }).catch(function () {});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
</script>
`;
  const body = `  <div class="wrap hd">
    <p class="eyebrow">What is today? What day is it?</p>
    <h1 class="td-h1">${names.length ? `Today's national day: <span id="td-h1-name">${esc(h1Names(names))}</span>` : "What day is it today?"}</h1>
${all.length ? `    <p class="lede">Today, <span id="fun-date">${WEEKDAYS[date.getUTCDay()]}, ${label(m, d)}</span>, is <span id="fun-names">${esc(listNames(names))}</span>. Each is on our checked list of national days, with what it celebrates and ways to join in below. Our CelebriDay app names the day each morning, and today and tomorrow are free.</p>\n` : ""}${todayAppCard(nb, tomorrowName)}
    <section class="td-now" aria-label="Today's date">
      <p class="td-big"><span class="td-small">Today is</span> <b id="td-weekday">${WEEKDAYS[date.getUTCDay()]}</b><span id="td-date">${label(m, d)}, ${y}</span></p>
      <ul class="td-facts">
        <li><b>Day <span id="td-doy">${f.doy}</span></b><span>of <span id="td-len">${f.len}</span></span></li>
        <li><b>Week <span id="td-week">${f.week}</span></b><span>of the year</span></li>
        <li><b><span id="td-left">${f.len - f.doy}</span> days</b><span>left in <span id="td-year">${y}</span></span></li>
${nb ? `        <li>${linkOr(nb.href, "", `<b><span class="hd-off" data-at="${nb.at}">${nb.off === 0 ? "Today" : nb.off === 1 ? "Tomorrow" : `In ${nb.off} days`}</span></b><span>${esc(nb.name)}${nb.href ? " &rarr;" : ""}</span>`)}</li>\n` : ""}      </ul>
      <p class="td-note">The date in the United States, updated every night. If your device shows a different date, the page switches to yours.</p>
    </section>
    <h2 class="hd-h2" id="holidays">What national day is it today?</h2>
    <p class="lede">Today is <b id="today-date">${WEEKDAYS[date.getUTCDay()]}, ${label(m, d)}</b>${all.length ? `, and the holidays are <span id="today-names">${esc(listNames(names))}</span>` : ""}.</p>
    ${BYLINE}
    <div class="hd-grid" id="today-grid">
${todayBlock}
    </div>
${all.length && isIndexed(data, m, d) ? `    <p class="hd-more"><a class="link" id="today-link" href="${slug(m, d)}.html">The page for today &rarr;</a></p>\n` : ""}${amz.html}    <h2 class="hd-h2">Coming up this week</h2>
    <ul class="hd-tiles">
${week.join("\n")}
    </ul>
    <h2 class="hd-h2">How long until the next big holiday?</h2>
    <ul class="hd-tiles">
${bigTiles.join("\n")}
    </ul>
${adSlot("today")}${appPitch("a new holiday")}
    <p class="hd-more"><a class="link" href="calendar.html">Add every national day to your iPhone or Google Calendar &rarr;</a></p>${printYear() ? `\n    <p class="hd-more"><a class="link" href="printable-calendar.html">Print the ${printYear()} national day calendar, free PDF &rarr;</a></p>\n    <p class="hd-more"><a class="link" href="food.html">See every national food day in ${printYear()} &rarr;</a></p>` : ""}
    <p class="hd-more"><a class="link" href="widget.html">Put today's holiday on your own website, free &rarr;</a></p>
    <h2 class="hd-h2">Browse by month</h2>
    <ul class="hd-months">
${MONTHS.map((n, i) => `      <li><a href="${monthSlug(i + 1)}.html">${n}</a></li>`).join("\n")}
    </ul>
    <h2 class="hd-h2">About national days</h2>
    <div class="hd-faq">
${faq.map(([q, a]) => `      <div><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join("\n")}
    </div>
  </div>`;
  const ld = `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) })}</script>\n`;
  return shell({ title, description, canonical: `${ORIGIN}/holidays/`, body, extraHead: AMZ_CSS + ld + script });
}


// ---------- calendar feed ----------
// holidays/calendar.ics: every published observance from 30 days back to a year
// ahead, rebuilt each morning with the pages, so subscribers' calendars roll
// forward on their own and moving holidays land on the right date every year.
const CAL_URL = `${ORIGIN}/holidays/calendar.ics`;
const CAL_PAGE = `${ORIGIN}/holidays/calendar.html`;
const icsText = (s) => String(s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
const ymd = (dt) => dt.toISOString().slice(0, 10).replace(/-/g, "");
// RFC 5545 lines are at most 75 octets; longer ones continue on a line that starts with a space.
function fold(line) {
  const out = [];
  let cur = "", bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ""; bytes = 0; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}
function calendarEvents(data, todayIso) {
  const [y, m, d] = todayIso.split("-").map(Number);
  const from = Date.UTC(y, m - 1, d) - 30 * 864e5, to = Date.UTC(y, m - 1, d) + 366 * 864e5;
  const events = [];
  for (const year of [y - 1, y, y + 1]) {
    for (const e of data.fixed) {
      const at = new Date(Date.UTC(year, e.month - 1, e.day));
      if (at.getUTCMonth() !== e.month - 1) continue;
      for (const h of e.holidays) events.push({ h, at });
    }
    for (const h of data.moving) {
      const at = resolveRule(h.rule, year);
      if (at) events.push({ h, at });
    }
  }
  return events.filter(({ at }) => at.getTime() >= from && at.getTime() < to).sort((a, b) => a.at - b.at || a.h.name.localeCompare(b.h.name));
}
function calendarFeed(data, todayIso) {
  const stamp = `${todayIso.replace(/-/g, "")}T000000Z`;
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Graysmith Labs//CelebriDay holidays//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:National Days (CelebriDay)", "X-WR-TIMEZONE:America/Denver",
    `X-WR-CALDESC:${icsText(`Every national day and holiday on graysmithlabs.com, dated from named sources. Updated daily. About this feed: ${CAL_PAGE}`)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:P1D", "X-PUBLISHED-TTL:P1D", `SOURCE;VALUE=URI:${CAL_URL}`,
  ];
  for (const { h, at } of calendarEvents(data, todayIso)) {
    const m = at.getUTCMonth() + 1, d = at.getUTCDate(), end = new Date(at.getTime() + 864e5);
    const page = isIndexed(data, m, d) ? `${ORIGIN}/holidays/${slug(m, d)}.html` : `${ORIGIN}/holidays/`;
    const uid = `${ymd(at)}-${show(h.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}@graysmithlabs.com`;
    lines.push("BEGIN:VEVENT", `UID:${uid}`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(at)}`, `DTEND;VALUE=DATE:${ymd(end)}`,
      `SUMMARY:${icsText(`${h.emoji ? `${h.emoji} ` : ""}${show(h.name)}`)}`,
      `DESCRIPTION:${icsText(`${h.description}\n\nThe story and more for ${label(m, d)}: ${page}`)}`,
      `URL;VALUE=URI:${page}`, `CATEGORIES:${icsText(CATEGORY_LABEL[h.category] ?? "Observance")}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

const CAL_FAQ = [
  ["Is the national day calendar free?", "Yes. The feed is free, has no account and no ads inside the events. Subscribe once and it keeps itself up to date."],
  ["How do I add national days to my iPhone calendar?", "Tap the Add to Apple Calendar button on this page on your iPhone, then tap Subscribe. The days show up in the Calendar app under National Days, and you can turn them off any time in Calendars."],
  ["How do I add national days to Google Calendar?", "On a computer, click Add to Google Calendar on this page, then Add. Google refreshes subscribed calendars on its own schedule, usually within a day."],
  ["Does the calendar update by itself?", "Yes. It is rebuilt every morning and always covers the past month and the year ahead, so moving days like Thanksgiving and Mother's Day land on the right date each year without you doing anything."],
  ["Which days are in the feed?", "The same days as our holiday pages: federal holidays, awareness days, food days and fun days, each one published only after its date was checked at a source we can name."],
  ["Can I put this calendar on my website or in a newsletter?", "Yes. Link to this page or to the feed address. To show the holiday itself on a web page, use our free holiday widget at graysmithlabs.com/holidays/widget.html."],
];

function calendarPage(data, todayIso) {
  const events = calendarEvents(data, todayIso);
  const [y, m, d] = todayIso.split("-").map(Number);
  const now = Date.UTC(y, m - 1, d);
  const ahead = events.filter(({ at }) => at.getTime() >= now && at.getTime() < now + 365 * 864e5).length;
  const upcoming = events.filter(({ at }) => at.getTime() >= now).slice(0, 10);
  const webcal = CAL_URL.replace(/^https:/, "webcal:");
  const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;
  const title = "National Day Calendar to Subscribe: iPhone, Google";
  const description = `Free national day calendar feed for iPhone, Google Calendar and Outlook. ${ahead} verified holidays a year, updated daily. Subscribe in one tap.`;
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "DataFeed", name: "National Days (CelebriDay)", url: CAL_PAGE, encodingFormat: "text/calendar", distribution: { "@type": "DataDownload", contentUrl: CAL_URL, encodingFormat: "text/calendar" }, dateModified: todayIso, publisher: { "@type": "Organization", name: "Graysmith Labs", url: `${ORIGIN}/` }, isAccessibleForFree: true },
      { "@type": "FAQPage", mainEntity: CAL_FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ],
  };
  const body = `  <div class="wrap hd">
    <p class="crumbs"><a href="./">Holidays</a> &nbsp;/&nbsp; Calendar feed</p>
    <h1>National day calendar you can subscribe to</h1>
    <p class="lede">Add every national day and holiday to your iPhone, Mac, Google or Outlook calendar with one free subscription. It holds ${ahead} verified days for the year ahead and updates itself every morning.</p>
    ${BYLINE}
    <p class="hd-cal-btns">
      <a class="btn" href="${webcal}">Add to Apple Calendar</a>
      <a class="btn ghost" href="${esc(google)}" rel="noopener">Add to Google Calendar</a>
      <a class="btn ghost" href="calendar.ics" download>Download the .ics file</a>
    </p>
    <p class="hd-cal-url">Feed address for any calendar app: <code>${CAL_URL}</code></p>
${printYear() ? `    <p class="hd-more"><a class="link" href="printable-calendar.html">Prefer paper? Print the ${printYear()} calendar, one page a month &rarr;</a></p>\n` : ""}    <h2 class="hd-h2">Coming up in the feed</h2>
    <ul class="hd-cal-list">
${upcoming.map(({ h, at }) => `      <li><a href="${dayHref(data, at.getUTCMonth() + 1, at.getUTCDate()) ?? "./"}"><b>${WEEKDAYS[at.getUTCDay()]}, ${label(at.getUTCMonth() + 1, at.getUTCDate())}</b> <span>${esc(show(h.name))}</span></a></li>`).join("\n")}
    </ul>
    <h2 class="hd-h2">How to add it</h2>
    <div class="hd-faq">
      <div><h3>iPhone or iPad</h3><p>Open this page in Safari and tap Add to Apple Calendar, then Subscribe. Or go to Settings, Apps, Calendar, Calendar Accounts, Add Account, Other, Add Subscribed Calendar, and paste the feed address.</p></div>
      <div><h3>Mac</h3><p>In Calendar, choose File, New Calendar Subscription, paste the feed address and click Subscribe. Set Auto refresh to Every day.</p></div>
      <div><h3>Google Calendar</h3><p>Click Add to Google Calendar, then Add. Or in Google Calendar on a computer, open Other calendars, the plus sign, From URL, and paste the feed address. It then shows on your phone too.</p></div>
      <div><h3>Outlook</h3><p>In Outlook on the web, open Add calendar, Subscribe from web, paste the feed address and name it National Days.</p></div>
    </div>
${appPitch("one national day")}
    <h2 class="hd-h2">Questions</h2>
    <div class="hd-faq">
${CAL_FAQ.map(([q, a]) => `      <div><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join("\n")}
    </div>
  </div>`;
  return shell({ title, description, canonical: CAL_PAGE, body, extraHead: `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n` });
}

// ---------- sitemap ----------

function updateSitemap(urls) {
  const file = path.join(SITE, "sitemap.xml");
  let xml = fs.readFileSync(file, "utf8");
  xml = xml.replace(/\s*<url><loc>https:\/\/graysmithlabs\.com\/holidays\/[^<]*<\/loc>(?:<lastmod>[^<]*<\/lastmod>)?<\/url>/g, "");
  const block = urls.map((u) => `  <url><loc>${u}</loc></url>\n`).join("");
  xml = xml.replace(/\s*<\/urlset>/, `\n${block}</urlset>`);
  fs.writeFileSync(file, xml);
}

// One time: link the holiday calendar from the CelebriDay app page.
function linkFromAppPage() {
  const file = path.join(SITE, "apps/celebriday.html");
  if (!fs.existsSync(file)) return;
  const html = fs.readFileSync(file, "utf8");
  if (html.includes('href="../holidays/"')) return;
  const button = `<a class="btn" href="${APP_URL}" rel="noopener">Download on the App Store</a>`;
  if (!html.includes(button)) return console.warn("apps/celebriday.html: App Store button not found, add the holidays link by hand");
  fs.writeFileSync(file, html.replace(button, `${button}\n          <a class="btn ghost" href="../holidays/">See today's holiday</a>`));
}

// ---------- main ----------

const published = fs.existsSync(path.join(OUT, "data.json")) ? JSON.parse(fs.readFileSync(path.join(OUT, "data.json"), "utf8")) : null;
const data = args.app ? await refreshData() : published;
{
  const unknown = unknownKinds(data);
  if (unknown.length) stop("unknown rule kind (port it from the app to rules.mjs)", unknown);
}
fs.copyFileSync(path.join(HERE, "holidays.css"), path.join(OUT, "holidays.css"));
const today = todayInNewYork();
const year = Number(today.slice(0, 4));
const years = [year, year + 1];
placeMoving(data, today);
{
  const lost = goneNames(published, data).filter((n) => !ALLOW_GONE.has(n));
  if (lost.length) stop("published observances missing from the new data (--allow-gone to accept)", lost);
  const none = undated(data, today);
  if (none.length && args.app) stop("moving holidays with no date from today on (extend the app's tables)", none);
  if (none.length) console.warn(`holidays: WARNING no date left, extend the app's tables: ${none.join("; ")}`);
}

// Days with something to publish, in calendar order.
const days = [];
for (let m = 1; m <= 12; m++) {
  for (let d = 1; d <= DAYS_IN[m - 1]; d++) {
    if (dayEntries(data, m, d).all.length) days.push([m, d]);
  }
}
const daysWithContent = new Set(days.map(([m, d]) => `${m}-${d}`));
const gonePages = goneDayPages(fs.readdirSync(OUT), daysWithContent, MONTHS);
{
  const lost = gonePages.filter((s) => !ALLOW_GONE.has(s));
  if (lost.length) stop("day pages that exist today would disappear (--allow-gone to accept)", lost);
}

// A refresh must not push a day page out of the sitemap (lost story, lost drawing).
if (args.app) {
  const sitemap = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
  const lost = days.map(([m, d]) => [m, d, slug(m, d)])
    .filter(([m, d, s]) => sitemap.includes(`/holidays/${s}.html<`) && !isIndexed(data, m, d))
    .map(([, , s]) => s).filter((s) => !ALLOW_GONE.has(s));
  if (lost.length) stop("day pages indexed today would turn noindex (--allow-gone to accept)", lost);
}

// The today page redraws itself for the visitor's date from data.json, so each
// observance there carries its drawing.
for (const e of data.fixed) for (const h of e.holidays) { const a = artOf(h, e.month, e.day); if (a) h.art = a; }
fs.writeFileSync(path.join(OUT, "data.json"), JSON.stringify(data));

// Remove day pages accepted as gone (--allow-gone), so nothing thin stays live.
for (const s of gonePages) fs.unlinkSync(path.join(OUT, `${s}.html`));

// The pager steps to the nearest indexed day on each side (item 109).
const linked = days.filter(([m, d]) => isIndexed(data, m, d));
const ord = (m, d) => m * 100 + d;
days.forEach(([m, d]) => {
  const pool = linked.length ? linked : days;
  const prev = [...pool].reverse().find(([a, b]) => ord(a, b) < ord(m, d)) ?? pool[pool.length - 1];
  const next = pool.find(([a, b]) => ord(a, b) > ord(m, d)) ?? pool[0];
  fs.writeFileSync(path.join(OUT, `${slug(m, d)}.html`), dayPage(data, m, d, years, prev, next, daysWithContent));
});
for (let m = 1; m <= 12; m++) fs.writeFileSync(path.join(OUT, `${monthSlug(m)}.html`), monthPage(data, m, today.split("-").map(Number), daysWithContent));
fs.writeFileSync(path.join(OUT, "index.html"), indexPage(data, today, years, daysWithContent));
fs.writeFileSync(path.join(OUT, "calendar.ics"), calendarFeed(data, today));
fs.writeFileSync(path.join(OUT, "calendar.html"), calendarPage(data, today));
writePrintable({ data, shell, esc, byline: BYLINE, pitch: appPitch("one national day"), origin: ORIGIN, dayHref }, OUT, today);
writeEmbed({ data, resolveRule, isIndexed, artOf, storyOf, show, slug, monthSlug, label, esc, shell, byline: BYLINE, pitch: appPitch("one national day") }, OUT, today);

// Check (item 109): no built holiday page links a noindexed day page.
{
  const hidden = new Set(days.filter(([m, d]) => !isIndexed(data, m, d)).map(([m, d]) => `${slug(m, d)}.html`));
  const bad = [];
  for (const f of fs.readdirSync(OUT).filter((x) => x.endsWith(".html"))) {
    for (const [, href] of fs.readFileSync(path.join(OUT, f), "utf8").matchAll(/href="([a-z]+-\d+\.html)"/g)) if (hidden.has(href)) bad.push(`${f} -> ${href}`);
  }
  if (bad.length) { console.error(`holidays: ${bad.length} links to noindexed day pages, first ${bad.slice(0, 5).join(", ")}`); process.exit(1); }
}

// Today's card on the home page.
{
  const file = path.join(SITE, "index.html");
  const [, m, d] = today.split("-").map(Number);
  const all = dayEntries(data, m, d).all, h = all.find((x) => storyOf(x, m, d)) ?? all[0];
  const html = fs.readFileSync(file, "utf8");
  const s = h && storyOf(h, m, d);
  const lead = s ? s.story.split(/\n\n+/)[0] : h?.description ?? "";
  const block = h ? `      <article class="td">
        <img src="assets/holidays/${artOf(h, m, d)}.svg" alt="Drawing for ${esc(show(h.name))}" width="400" height="200" loading="lazy">
        <div>
          <p class="eyebrow">Today, ${label(m, d)}</p>
          <h2>${esc(show(h.name))}</h2>
          <p>${esc(lead)}</p>
          <p><a class="link" href="holidays/">Everything observed today</a></p>
        </div>
      </article>
` : "";
  fs.writeFileSync(file, html.replace(/(<!-- today:start[^>]*-->\n)[\s\S]*?(<!-- today:end -->)/, (_, a, z) => a + block + z));
}

linkFromAppPage();
// ads.txt exists only while a publisher id is set, so the site never claims a seller it is not.
const adsTxt = path.join(SITE, "ads.txt");
const pub = ADS?.publisherId.replace(/^ca-/, "");
if (pub) fs.writeFileSync(adsTxt, `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`);
else if (fs.existsSync(adsTxt) && /^google\.com, pub-/.test(fs.readFileSync(adsTxt, "utf8"))) fs.unlinkSync(adsTxt);
updateSitemap([
  `${ORIGIN}/holidays/`,
  CAL_PAGE,
  ...(printYear() ? [`${ORIGIN}/${PRINT_PAGE}`, `${ORIGIN}/${FOOD_PAGE}`] : []),
  WIDGET_PAGE,
  ...MONTHS.map((n) => `${ORIGIN}/holidays/${n.toLowerCase()}.html`),
  ...days.filter(([m, d]) => isIndexed(data, m, d)).map(([m, d]) => `${ORIGIN}/holidays/${slug(m, d)}.html`),
]);
console.log(`built ${days.length} day pages, 12 month pages and the today page for ${today}`);
// Day, month and app pages carry App Store links; keep their campaign tokens.
tagSite({ root: SITE, quiet: true });
// lastmod from each page's git date, after every page is written (tools/sitemap/lastmod.mjs)
stampFile(SITE);

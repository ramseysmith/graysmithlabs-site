// Builds /days-until-valentines-day/index.html: a live countdown to Valentine's Day
// (February 14, in the visitor's own time zone), the weekday it falls on for the next
// five years, and every verified observance from February 1 to February 14 taken from
// holidays/data.json (the same list as CelebriDay), with Galentine's Day the day before.
//
//   node tools/countdown/valentines.mjs        the next Valentine's Day still ahead
//   node tools/countdown/valentines.mjs 2028   builds the page for February 14, 2028
//
// With no year it keeps Valentine's Day itself, then rolls to the next year on
// February 15 in Denver, so the daily workflow rolls it. The page hides days that
// have passed on its own.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tagHtml } from "../links/tag.mjs";
import { ADS_HEAD } from "../holidays/ads.mjs";
import { dayRow } from "../holidays/linkable.mjs";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const denver = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date());
const [dy, dm, dd] = denver.split("-").map(Number);
const YEAR = Number(process.argv[2]) || (dm < 2 || (dm === 2 && dd <= 14) ? dy : dy + 1);
const data = JSON.parse(fs.readFileSync(path.join(SITE, "holidays/data.json"), "utf8"));
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function nthWeekday(y, month, weekday, n) {
  const first = new Date(Date.UTC(y, month - 1, 1)).getUTCDay();
  return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
}
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
// The shared list spells these without the apostrophe; the page writes them properly.
const nice = (n) => n.replace(/^Valentines Day$/, "Valentine's Day").replace(/^Galentines Day$/, "Galentine's Day");

const wdOf = (y, d = 14) => WEEKDAYS[new Date(Date.UTC(y, 1, d)).getUTCDay()];

const days = [];
for (let d = 1; d <= 14; d++) {
  const fixed = data.fixed.find((x) => x.month === 2 && x.day === d)?.holidays || [];
  const moving = data.moving.filter((m) => {
    const r = m.rule;
    return r.kind === "nthWeekday" && r.month === 2 && nthWeekday(YEAR, 2, r.weekday, r.n) + (r.offsetDays || 0) === d;
  });
  const names = [...moving, ...fixed].map((h) => nice(h.name));
  if (names.length) days.push({ d, names });
}
if (!days.some((x) => x.d === 14)) throw new Error("Valentine's Day missing from holidays/data.json");

const listHtml = days
  .map(({ d, names }) => `        <li data-at="${YEAR}-02-${String(d).padStart(2, "0")}">${dayRow(SITE, `february-${d}.html`, `<b>${wdOf(YEAR, d)}, February ${d}</b><span>${names.map(esc).join(", ")}</span>`)}</li>`)
  .join("\n");

const dates = [];
for (let y = YEAR; y < YEAR + 5; y++) dates.push(`            <tr><th scope="row">${y}</th><td>${wdOf(y, 13)}, February 13</td><td>${wdOf(y)}, February 14</td></tr>`);
const datesHtml = dates.join("\n");

const faq = [
  ["How many days until Valentine's Day?", `The countdown at the top of this page shows the exact number of days, hours, minutes and seconds until midnight on February 14 in your own time zone. Valentine's Day ${YEAR} is ${wdOf(YEAR)}, February 14.`],
  [`What day of the week is Valentine's Day ${YEAR}?`, `February 14, ${YEAR} falls on a ${wdOf(YEAR)}. Valentine's Day is always February 14, so only the weekday changes from year to year.`],
  ["When is Galentine's Day?", `Galentine's Day is February 13, the day before Valentine's Day, a day to celebrate friends. In ${YEAR} it falls on a ${wdOf(YEAR, 13)}.`],
  ["Is Valentine's Day a federal holiday?", "No. Valentine's Day is not a federal holiday in the United States, so banks, schools and post offices keep their usual hours. Presidents Day, the third Monday of February, is the federal holiday that month."],
  ["When should I order a Valentine's gift?", "Most online shops ask for orders about two weeks before February 14 for standard shipping, and made to order clothing and prints take longer, so ordering by the end of January is the safe choice."],
  [`When is Valentine's Day ${YEAR + 1}?`, `Valentine's Day ${YEAR + 1} is ${wdOf(YEAR + 1)}, February 14, ${YEAR + 1}.`],
];
const faqLd = faq.map(([q, a]) => `        {\n          "@type": "Question",\n          "name": ${JSON.stringify(q)},\n          "acceptedAnswer": {\n            "@type": "Answer",\n            "text": ${JSON.stringify(a)}\n          }\n        }`).join(",\n");
const faqHtml = faq.map(([q, a]) => `        <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("\n");

// Days left as of the nightly build in Denver, written into the title and the
// countdown so search results show today's number; the script corrects it live.
const LEFT = Math.round((Date.UTC(YEAR, 1, 14) - Date.UTC(dy, dm - 1, dd)) / 864e5);
const title = LEFT > 1 ? `How Many Days Until Valentine's Day? ${LEFT} Days (${wdOf(YEAR).slice(0, 3)}, Feb 14)` : `How Many Days Until Valentine's Day ${YEAR}? Countdown`;
const desc = `${LEFT > 1 ? `${LEFT} days until Valentine's Day, ${wdOf(YEAR)}, February 14, ${YEAR}. ` : ""}Live countdown in your time zone, plus Galentine's Day and the next five years.`;
const URL = "https://graysmithlabs.com/days-until-valentines-day/";
const VT = "https://valentinetide.com/valentines-gifts.html?utm_source=graysmithlabs&amp;utm_medium=referral&amp;utm_campaign=days-until-valentines-day";

const template = fs.readFileSync(path.join(SITE, "reaction-time-test/index.html"), "utf8");
const footer = template.slice(template.indexOf('<footer class="site-foot">'));
const header = template.slice(template.indexOf("<body>"), template.indexOf('<main id="main">'));

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${URL}">
<meta name="theme-color" content="#f4f1ea" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131513" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Graysmith Labs">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${URL}">
<meta property="og:image" content="https://graysmithlabs.com/assets/apps/celebriday/og.jpg?v=1.9.0.1216">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@GraysmithLabs">
<meta name="twitter:image" content="https://graysmithlabs.com/assets/apps/celebriday/og.jpg?v=1.9.0.1216">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400&family=Spline+Sans:wght@400;500;600&family=Spline+Sans+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../styles.css">
<script src="../main.js" defer></script>
<meta name="apple-itunes-app" content="app-id=6760971240">
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    {"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": 1, "name": "Graysmith Labs", "item": "https://graysmithlabs.com/"}, {"@type": "ListItem", "position": 2, "name": "Days until Valentine's Day", "item": "https://graysmithlabs.com/days-until-valentines-day/"}]},
    {
      "@type": "WebApplication",
      "@id": "${URL}#tool",
      "name": "Valentine's Day countdown",
      "url": "${URL}",
      "applicationCategory": "LifestyleApplication",
      "operatingSystem": "Any (web browser)",
      "browserRequirements": "Requires JavaScript",
      "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
      "description": "A free live countdown to Valentine's Day in your own time zone, with every national day from February 1 to February 14.",
      "publisher": { "@type": "Organization", "name": "Graysmith Labs", "url": "https://graysmithlabs.com" },
      "isRelatedTo": { "@id": "https://graysmithlabs.com/apps/celebriday.html#app" }
    },
    {
      "@type": "Event",
      "name": "Valentine's Day ${YEAR}",
      "startDate": "${YEAR}-02-14",
      "endDate": "${YEAR}-02-14",
      "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
      "eventStatus": "https://schema.org/EventScheduled",
      "location": { "@type": "Country", "name": "United States" },
      "description": "Valentine's Day, February 14, a day for love, cards and gifts."
    },
    {
      "@type": "FAQPage",
      "@id": "${URL}#faq",
      "mainEntity": [
${faqLd}
      ]
    }
  ]
}
</script>
<style>
.cd-tool { margin-top: 32px; padding: 28px 24px; border-radius: 20px; background: var(--card); box-shadow: inset 0 0 0 1px var(--line); text-align: center; }
.cd-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; max-width: 520px; margin: 0 auto; }
.cd-grid div { border: 1px solid var(--line); border-radius: 14px; padding: 14px 6px; }
.cd-grid b { display: block; font-family: var(--serif); font-weight: 500; font-size: clamp(32px, 7vw, 52px); line-height: 1.05; font-variant-numeric: tabular-nums; }
.cd-grid span { font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
.cd-line { margin-top: 16px; font-size: 16px; }
.cd-days { list-style: none; padding: 0; margin: 16px 0 0; display: grid; gap: 8px; }
.cd-days a, .cd-days .cd-row { display: grid; grid-template-columns: minmax(150px, 210px) 1fr; gap: 12px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 12px; color: var(--ink); text-decoration: none; }
.cd-days a:hover { border-color: var(--accent); }
.cd-days b { font-weight: 500; }
.cd-days span { color: var(--muted); }
@media (max-width: 560px) { .cd-days a, .cd-days .cd-row { grid-template-columns: 1fr; gap: 2px; } .cd-tool { padding: 20px 14px; } .cd-grid { gap: 6px; } }
</style>
${ADS_HEAD}</head>
${header}<main id="main">
  <div class="wrap guide">
    <p class="crumbs"><a href="../holidays/">Holidays</a> &nbsp;/&nbsp; Days until Valentine's Day</p>
    <h1>How many days until Valentine's Day?</h1>
    <p class="guide-answer" id="cd-answer">Valentine's Day ${YEAR} is on ${wdOf(YEAR)}, February 14, and Galentine's Day is the ${wdOf(YEAR, 13)} before it. The countdown below shows the days, hours and minutes left until midnight in your own time zone, and the list shows a national day to celebrate on every day of February until then.</p>

    <section class="cd-tool" aria-label="Valentine's Day countdown">
      <div class="cd-grid" aria-live="polite">
        <div><b id="cd-d">${LEFT > 0 ? LEFT : "&nbsp;"}</b><span>days</span></div>
        <div><b id="cd-h">&nbsp;</b><span>hours</span></div>
        <div><b id="cd-m">&nbsp;</b><span>minutes</span></div>
        <div><b id="cd-s">&nbsp;</b><span>seconds</span></div>
      </div>
      <p class="cd-line" id="cd-line">Valentine's Day ${YEAR}: ${wdOf(YEAR)}, February 14.</p>
      <noscript><p class="guide-note">The live countdown needs JavaScript turned on. Valentine's Day ${YEAR} is ${wdOf(YEAR)}, February 14.</p></noscript>
    </section>

    <section class="guide-sec" id="days">
      <h2>Every national day in February until Valentine's Day</h2>
      <p>Something to celebrate on each day of the run up, from Groundhog Day and National Pizza Day to Galentine's Day, from the same checked list as our <a href="../holidays/february.html">February holidays</a> page. Tap a day to see what each one is about.</p>
      <ol class="cd-days" id="cd-days">
${listHtml}
      </ol>
    </section>

    <section class="guide-sec">
      <h2>Valentine's Day for the next five years</h2>
      <p>Valentine's Day is always February 14, so only the day of the week moves: one day later each year, two after a leap year.</p>
      <div class="guide-table">
        <table>
          <thead><tr><th scope="col">Year</th><th scope="col">Galentine's Day</th><th scope="col">Valentine's Day</th></tr></thead>
          <tbody>
${datesHtml}
          </tbody>
        </table>
      </div>
    </section>

    <aside class="guide-app">
      <img src="../assets/apps/celebriday/icon.png?v=1.9.0.1216" alt="CelebriDay app icon" width="64" height="64">
      <div>
        <h2>Get the countdown on your phone</h2>
        <p>CelebriDay names the national day each morning, from Groundhog Day to Galentine's Day, with a fun fact and a card to share for every one of its 700 plus holidays, and counts down to the big ones in its Coming up tab. Today and tomorrow are free.</p>
        <div class="btn-row">
          <a class="btn" href="https://apps.apple.com/us/app/id6760971240" rel="noopener">Download on the App Store</a>
          <a class="btn ghost" href="https://play.google.com/store/apps/details?id=com.graysmithlabs.celebriday" rel="noopener">Get it on Google Play</a>
          <a class="btn ghost" href="../apps/celebriday.html">About CelebriDay</a>
        </div>
      </div>
    </aside>

    <section class="guide-sec" id="gifts">
      <h2>A Valentine's gift with a darker heart</h2>
      <p>Valentine Tide, our goth surf apparel label, keeps a gift guide for people who would rather give black than pink: tees with roses, skulls and waves, printed to order. Order by the end of January so it arrives in time.</p>
      <p><a class="btn ghost" href="${VT}" rel="noopener">See the Valentine's gift guide</a></p>
    </section>

    <section class="guide-sec" id="faq">
      <h2>Questions</h2>
      <div class="faq-list">
${faqHtml}
      </div>
    </section>
  </div>
<script>
(() => {
  const vd = (y) => new Date(y, 1, 14);
  const $ = (id) => document.getElementById(id);
  const now = new Date();
  const isToday = now.getMonth() === 1 && now.getDate() === 14;
  const past = now.getMonth() > 1 || (now.getMonth() === 1 && now.getDate() > 14);
  const target = vd(now.getFullYear() + (past ? 1 : 0));
  const fmt = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((target - midnight) / 86400000);
  if (isToday) {
    $('cd-line').textContent = 'Happy Valentine\\'s Day! Today is the day.';
    $('cd-answer').textContent = 'Today is Valentine\\'s Day, ' + fmt(target) + '. The next one is ' + fmt(vd(now.getFullYear() + 1)) + '.';
  } else {
    $('cd-line').textContent = days + (days === 1 ? ' day' : ' days') + ' until Valentine\\'s Day, ' + fmt(target) + '.';
    $('cd-answer').textContent = 'There ' + (days === 1 ? 'is 1 day' : 'are ' + days + ' days') + ' until Valentine\\'s Day, ' + fmt(target) + '. The countdown below shows the hours and minutes left until midnight in your own time zone, and the list shows a national day to celebrate on each day of February until then.';
  }
  const pad = (n) => String(n).padStart(2, '0');
  function tick() {
    const ms = isToday ? 0 : Math.max(0, target - new Date());
    const s = Math.floor(ms / 1000);
    $('cd-d').textContent = Math.floor(s / 86400);
    $('cd-h').textContent = pad(Math.floor(s / 3600) % 24);
    $('cd-m').textContent = pad(Math.floor(s / 60) % 60);
    $('cd-s').textContent = pad(s % 60);
  }
  tick(); setInterval(tick, 1000);
  const list = $('cd-days');
  const todayKey = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  list.querySelectorAll('li').forEach((li) => { if (li.dataset.at < todayKey) li.remove(); });
  if (!list.children.length) $('days').hidden = true;
})();
</script>
</main>
${footer}`;

const out = path.join(SITE, "days-until-valentines-day");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "index.html"), tagHtml(html, "days-until-valentines-day/index.html"));
console.log(`days-until-valentines-day: Valentine's Day ${YEAR} is ${wdOf(YEAR)}, ${days.length} days with observances`);

// The printable national day calendar: holidays/printable-calendar.html and its PDFs.
// Demand (HQ seo_demand.mjs, Dec 31 2026): "national day calendar 2027 printable free pdf",
// "printable calendar for national days", "national day calendar for january 2027".
//
// The page is written every morning by build.mjs (writePrintable). The PDFs are made by hand,
// because GitHub has no browser for them:
//   "$(bash HQ/scripts/local/pyenv.sh)" tools/printables/national-days.py 2027
// The page shows the newest year whose PDFs exist, so next year's page appears when they are made.
// The maker saves what it printed in tools/holidays/printable-<year>.json. When a day is renamed or
// dropped later, the morning build warns that the PDFs are behind (it never stops the publish).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolveRule } from "./rules.mjs";
import { SPELLED, FEDERAL } from "./names.mjs";
import { byHoliday } from "./guard.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, "../..");
const PDFS = path.join(SITE, "assets/printables");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const artOf = byHoliday(JSON.parse(fs.readFileSync(path.join(HERE, "editorial.json"), "utf8")).art);
const PICKS = JSON.parse(fs.readFileSync(path.join(HERE, "month_picks.json"), "utf8")).kids;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// Besides the full calendar: food days only, and the kids picks with the federal holidays.
// A variant has one PDF for the year, bigger drawings and type, and empty days to write in.
const VARIANTS = {
  food: { file: "national-food-days", label: "National food days", keep: (h) => h.category === "food" },
  kids: { file: "national-days-for-kids", label: "National days for kids", keep: (h, m, d) => FEDERAL.includes(h.name) || (PICKS[m] ?? []).some(([pd, n]) => pd === d && n === h.name) },
};
const html = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Every holiday of one year: { "1-1": [{ name, art }] }, floating days on their real date that year.
export function yearDays(data, year, show = (n) => SPELLED[n] ?? n) {
  const out = {};
  const put = (m, d, h, first) => { const list = (out[`${m}-${d}`] ??= []); const row = { name: show(h.name), art: artOf(h, m, d), category: h.category }; first ? list.unshift(row) : list.push(row); };
  const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  for (const e of data.fixed) for (const h of e.holidays) if (leap || !(e.month === 2 && e.day === 29)) put(e.month, e.day, h);
  for (const h of data.moving) { const at = resolveRule(h.rule, year); if (at) put(at.getUTCMonth() + 1, at.getUTCDate(), h, true); }
  return out;
}

const only = (days, v) => Object.fromEntries(Object.entries(days).map(([k, l]) => [k, l.filter((h) => VARIANTS[v].keep(h, ...k.split("-").map(Number)))]).filter(([, l]) => l.length));
export const foodDays = (days) => only(days, "food");
export const kidsDays = (days) => only(days, "kids");
const flat = (days) => Object.fromEntries(Object.entries(days).map(([k, l]) => [k, l.map((h) => h.name)]));
const countOf = (days, m) => Object.entries(days).reduce((n, [k, l]) => n + (k.startsWith(`${m}-`) ? l.length : 0), 0);

// One landscape letter sheet per month.
export function sheets(days, year, months = MONTHS.map((_, i) => i + 1), variant = "") {
  const label = VARIANTS[variant]?.label;
  const sheet = (m) => {
    const first = new Date(Date.UTC(year, m - 1, 1)).getUTCDay(), len = new Date(Date.UTC(year, m, 0)).getUTCDate();
    const weeks = Math.ceil((first + len) / 7);
    const cells = Array.from({ length: weeks * 7 }, (_, i) => {
      const d = i - first + 1;
      if (d < 1 || d > len) return "<td class=off></td>";
      const list = days[`${m}-${d}`] ?? [];
      const art = list[0]?.art ? `<img src="${pathToFileURL(path.join(SITE, "assets/holidays", `${list[0].art}.svg`))}">` : "";
      return `<td><div class=top><b>${d}</b>${art}</div>${list.map((h) => `<p${FEDERAL.includes(h.name) ? " class=fed" : ""}>${html(h.name)}</p>`).join("")}</td>`;
    });
    const rows = Array.from({ length: weeks }, (_, w) => `<tr>${cells.slice(w * 7, w * 7 + 7).join("")}</tr>`).join("");
    return `<section class="w${weeks}${variant ? " big" : ""}"><h1>${MONTHS[m - 1]} ${year}<small>${label ?? "National days, holidays and observances"}</small></h1>
<table><thead><tr>${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((w) => `<th>${w}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
<footer>${variant === "food" ? "" : "Bold days are United States federal holidays. "}The story behind each day is at graysmithlabs.com/holidays. Free to copy for home and classroom.</footer></section>`;
  };
  return `<!DOCTYPE html><html lang=en><meta charset=utf-8><title>${label ?? "National day calendar"} ${year}${months.length === 1 ? `, ${MONTHS[months[0] - 1]}` : ""}</title><style>
@page{size:letter landscape;margin:0.38in 0.4in} *{box-sizing:border-box;margin:0} body{font-family:"Avenir Next",Helvetica,Arial,sans-serif;color:#1a1a1a}
section{height:7.7in;display:flex;flex-direction:column;break-after:page} section:last-child{break-after:auto}
h1{font:700 25pt Georgia,serif;display:flex;align-items:baseline;justify-content:space-between;margin-bottom:6pt} h1 small{font:500 10pt "Avenir Next",Helvetica,sans-serif;color:#444}
table{width:100%;flex:1;border-collapse:collapse;table-layout:fixed} th{font-size:8.5pt;font-weight:600;padding:3pt;text-align:left;border-bottom:1.5pt solid #1a1a1a}
td{border:.6pt solid #999;vertical-align:top;padding:3.5pt 4pt;height:1.28in} .w6 td{height:1.06in} .off{background:#f3f3f1}
.top{display:flex;justify-content:space-between;align-items:flex-start;height:27pt;margin-bottom:2pt} .top b{font:700 14pt Georgia,serif} .top img{width:52pt;height:26pt;border-radius:3pt}
p{font-size:7.4pt;line-height:1.16;margin-bottom:1.8pt} .w5 p,.w4 p{font-size:8pt} .fed{font-weight:800}
.big .top{height:36pt} .big .top img{width:68pt;height:34pt} .big p{font-size:9pt}
footer{font-size:7.5pt;color:#444;margin-top:5pt}</style>${months.map(sheet).join("\n")}</html>`;
}

const variantPdf = (year, v) => `${VARIANTS[v].file}-${year}.pdf`;
const pdfName = (year, m) => `national-day-calendar-${m ? `${MONTHS[m - 1].toLowerCase()}-` : ""}${year}.pdf`;
export const printYear = () => Math.max(0, ...fs.readdirSync(PDFS).map((f) => +(f.match(/^national-day-calendar-(\d{4})\.pdf$/)?.[1] ?? 0)));
export const PRINT_PAGE = "holidays/printable-calendar.html";

// ctx is what build.mjs already has: { data, shell, esc, byline, pitch, origin }.
export function writePrintable(ctx, out, today) {
  const year = printYear();
  if (!year) return false;
  const { data, shell, esc, byline, pitch, origin } = ctx;
  const days = yearDays(data, year);
  const saved = JSON.parse(fs.readFileSync(path.join(HERE, `printable-${year}.json`), "utf8"));
  const now = flat(days), behind = [...new Set([...Object.keys(now), ...Object.keys(saved)])].filter((k) => JSON.stringify(now[k]) !== JSON.stringify(saved[k]));
  if (behind.length) console.warn(`printable calendar: WARNING the ${year} PDFs are behind on ${behind.length} days (${behind.slice(0, 5).join(", ")}), run tools/printables/national-days.py ${year}`);
  writeFood(ctx, out, today, year, days);
  const total = Object.values(saved).reduce((n, l) => n + l.length, 0);
  const title = `Printable National Day Calendar ${year}, Free PDF`;
  const description = `Free printable national day calendar for ${year}: one page a month, ${total} days and holidays, no sign up. Print the year or a single month.`;
  const faq = [
    ["Is the calendar free?", "Yes. There is no sign up and no watermark. Copy it for home, a classroom, a library or an office."],
    ["What size does it print?", "US letter, landscape, one month to a page. On A4 paper choose Fit to page in the print window."],
    [`Does it have every national day in ${year}?`, `It has ${total}. We print a day only after finding its date at a source we can name, so some days on longer lists are left off.`],
    ["Are the floating holidays on the right dates?", `Yes. Days such as Easter, Mother's Day and Thanksgiving sit on their ${year} dates, not last year's.`],
    ["Can I get it in my phone's calendar instead?", "Yes. Subscribe to the free calendar feed and the days show up in Apple, Google or Outlook Calendar."],
  ];
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  const body = `  <div class="wrap hd">
    <p class="crumbs"><a href="./">Holidays</a> &nbsp;/&nbsp; Printable calendar</p>
    <h1>Printable national day calendar ${year}</h1>
    <p class="lede">Twelve pages, one for each month, with a small drawing for each day and the national days written in. Free, and no email asked.</p>
    ${byline}
    <p class="hd-cal-btns">
      <a class="btn" href="../assets/printables/${pdfName(year)}">Print all of ${year} (PDF)</a>
      <a class="btn ghost" href="../assets/printables/${variantPdf(year, "kids")}">Kids version (PDF)</a>
      <a class="btn ghost" href="../assets/printables/${variantPdf(year, "food")}">Food days only (PDF)</a>
    </p>
    <p class="hd-sheet"><a href="../assets/printables/${pdfName(year, 1)}"><img src="../assets/printables/national-day-calendar-${year}.webp" alt="The January ${year} page of the printable national day calendar" width="1400" height="1097"></a></p>
    <h2 class="hd-h2">Print one month</h2>
    <ul class="hd-cal-list hd-print">
${MONTHS.map((n, i) => `      <li><a href="../assets/printables/${pdfName(year, i + 1)}"><b>${n} ${year}</b> <span>${countOf(days, i + 1)} holidays, PDF</span></a></li>`).join("\n")}
    </ul>
    <p class="hd-more">The kids version keeps ${Object.values(kidsDays(days)).flat().length} days that are easy to mark at home or in a classroom, with room to write in the rest. The food version goes with our <a href="food.html">list of national food days</a>. On a phone, <a href="calendar.html">subscribe to the calendar feed</a> instead.</p>
    <p class="hd-more">Want the story behind a day first? Read ${MONTHS.map((n) => `<a href="${n.toLowerCase()}.html">${n}</a>`).join(", ")}.</p>
${pitch}
    <h2 class="hd-h2">Questions</h2>
    <div class="hd-faq">
${faq.map(([q, a]) => `      <div><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join("\n")}
    </div>
  </div>`;
  fs.writeFileSync(path.join(out, "printable-calendar.html"), shell({ title, description, canonical: `${origin}/${PRINT_PAGE}`, body, extraHead: `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n` }));
  return true;
}

// holidays/food.html: every national food day of the printed year, by month, and today's.
// Demand (Dec 31 2026): "list of national food days", "national food days in january 2027",
// "national food days today". ctx adds dayHref(data, m, d) and art(h, m, d).
export const FOOD_PAGE = "holidays/food.html";
const FAVORITES = [[2, 9, "National Pizza Day"], [4, 12, "National Grilled Cheese Day"], [7, 30, "National Cheesecake Day"], [8, 4, "National Chocolate Chip Cookie Day"], [9, 18, "National Cheeseburger Day"], [9, 29, "National Coffee Day"]];
function writeFood(ctx, out, today, year, all) {
  const { data, shell, esc, byline, pitch, origin, dayHref } = ctx;
  const days = foodDays(all), total = Object.values(days).flat().length;
  const wd = (m, d) => WEEKDAYS[new Date(Date.UTC(year, m - 1, d)).getUTCDay()];
  const link = (m, d, inner) => { const h = dayHref(data, m, d); return h ? `<a href="${h}">${inner}</a>` : inner; };
  const [ty, tm, td] = today.split("-").map(Number);
  const now = (foodDays(yearDays(data, ty))[`${tm}-${td}`] ?? []).map((h) => h.name);
  const list = (names) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  const nextFood = () => {
    for (let i = 1; i < 40; i++) {
      const t = new Date(Date.UTC(ty, tm - 1, td + i)), l = foodDays(yearDays(data, t.getUTCFullYear()))[`${t.getUTCMonth() + 1}-${t.getUTCDate()}`];
      if (l) return `The next one is ${list(l.map((h) => h.name))}, ${MONTHS[t.getUTCMonth()]} ${t.getUTCDate()}.`;
    }
    return "";
  };
  const nowText = now.length ? `${MONTHS[tm - 1]} ${td} is ${list(now)}.` : `${MONTHS[tm - 1]} ${td} has no food day on our list. ${nextFood()}`;
  const jan = [1, 2, 3].flatMap((m) => Object.entries(days).filter(([k]) => k.startsWith(`${m}-`)).map(([k, l]) => `${l[0].name} (${MONTHS[m - 1]} ${k.split("-")[1]})`));
  const title = `National Food Days ${year}: Full List by Month`;
  const description = `All ${total} national food days in ${year}, month by month with the weekday: pizza, coffee, cookies, pie and the odd ones. Free printable PDF.`;
  const faq = [
    ["What national food day is it today?", `${nowText} The page is rebuilt every morning.`],
    [`How many national food days are there in ${year}?`, `This list has ${total}. We add a food day only after finding its date at a source we can name, so longer lists carry some that we leave off.`],
    [`What are the national food days in January ${year}?`, `${list(jan.slice(0, 6))} come first. The full month is at the top of the list.`],
    ["Are national food days official holidays?", "No. Nobody gets the day off. Many were started by a food company, a trade group or one fan. Thanksgiving is the only federal holiday on this list."],
    ["Do food days change date each year?", "Nearly all keep the same date, so only the weekday moves. National Donut Day is the first Friday in June, and Thanksgiving is the fourth Thursday in November."],
  ];
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
  const favorites = FAVORITES.filter(([m, d, n]) => (days[`${m}-${d}`] ?? []).some((h) => h.name === n)).map(([m, d, n]) => {
    const art = days[`${m}-${d}`].find((h) => h.name === n).art;
    const inner = `${art ? `<span class="hd-stage cat-food"><img src="../assets/holidays/${art}.svg" alt="Drawing for ${esc(n)}" width="400" height="200" loading="lazy" decoding="async"></span>` : ""}<b>${wd(m, d).slice(0, 3)}, ${MONTHS[m - 1]} ${d}</b><span>${esc(n)}</span>`;
    const h = dayHref(data, m, d);
    return `      <li>${h ? `<a class="hd-tile" href="${h}">${inner}</a>` : `<div class="hd-tile">${inner}</div>`}</li>`;
  });
  const body = `  <div class="wrap hd">
    <p class="crumbs"><a href="./">Holidays</a> &nbsp;/&nbsp; Food days</p>
    <h1>National food days in ${year}</h1>
    <p class="lede">${total} days with something to eat or drink, month by month. ${now.length ? nowText : nextFood()}</p>
    ${byline}
    <p class="hd-cal-btns">
      <a class="btn" href="../assets/printables/${variantPdf(year, "food")}">Print the food calendar (PDF)</a>
      <a class="btn ghost" href="printable-calendar.html">All national days, printable</a>
    </p>
    <p class="hd-jump">Jump to ${MONTHS.map((n) => `<a href="#${n.toLowerCase()}">${n}</a>`).join(", ")}.</p>
    <h2 class="hd-h2">Six worth planning for</h2>
    <ul class="hd-tiles">
${favorites.join("\n")}
    </ul>
${MONTHS.map((n, i) => {
    const rows = Object.entries(days).filter(([k]) => k.startsWith(`${i + 1}-`)).map(([k, l]) => [+k.split("-")[1], l]).sort((a, b) => a[0] - b[0]);
    return `    <h2 class="hd-h2" id="${n.toLowerCase()}">National food days in ${n} ${year}</h2>
    <ul class="hd-food">
${rows.map(([d, l]) => `      <li><b>${wd(i + 1, d).slice(0, 3)}, ${n.slice(0, 3)} ${d}</b> ${link(i + 1, d, esc(list(l.map((h) => h.name))))}</li>`).join("\n")}
    </ul>`;
  }).join("\n")}
${pitch}
    <h2 class="hd-h2">Questions</h2>
    <div class="hd-faq">
${faq.map(([q, a]) => `      <div><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join("\n")}
    </div>
  </div>`;
  fs.writeFileSync(path.join(out, "food.html"), shell({ title, description, canonical: `${origin}/${FOOD_PAGE}`, body, extraHead: `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n` }));
}

// node tools/holidays/printable.mjs --sheets 2027 DIR : the print HTML (year and each month) for the PDF maker.
if (process.argv[2] === "--sheets") {
  const year = +process.argv[3], dir = process.argv[4];
  const days = yearDays(JSON.parse(fs.readFileSync(path.join(SITE, "holidays/data.json"), "utf8")), year);
  fs.writeFileSync(path.join(dir, pdfName(year).replace(".pdf", ".html")), sheets(days, year));
  for (const v of Object.keys(VARIANTS)) fs.writeFileSync(path.join(dir, variantPdf(year, v).replace(".pdf", ".html")), sheets(only(days, v), year, undefined, v));
  for (let m = 1; m <= 12; m++) fs.writeFileSync(path.join(dir, pdfName(year, m).replace(".pdf", ".html")), sheets(days, year, [m]));
  fs.writeFileSync(path.join(HERE, `printable-${year}.json`), JSON.stringify(flat(days)) + "\n");
}

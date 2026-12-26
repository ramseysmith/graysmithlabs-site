#!/usr/bin/env node
// Seasonal footer links. The Thanksgiving countdown sits in every footer from
// September 1 to Thanksgiving Day (America/Denver), and is taken out of every
// footer and the home page's "Also here" line the day after.
//
// One countdown sits in every footer and on the home page all year: Christmas
// until December 24, New Year from December 25 to January 1, Valentine's Day from
// January 2 to February 14, then Christmas again (Dec 25 2026: the New Year page
// was out of Google from Dec 7 while about 380 footers pointed at the Christmas
// page, whose season was over). Holiday pages list all of them and are left alone.
// The daily holidays workflow runs this, so the
// footer changes on its own; it is safe to run any number of times.
//
//   node tools/links/seasonal.mjs                    apply the rule for today
//   node tools/links/seasonal.mjs --today 2026-11-27 apply it for another date
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const i = process.argv.indexOf("--today");
const today = i > 0 ? process.argv[i + 1] : new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date());
const [y, m, d] = today.split("-").map(Number);
const first = new Date(Date.UTC(y, 10, 1)).getUTCDay();
const tgDay = 1 + ((4 - first + 7) % 7) + 21;
export const showThanksgiving = (m >= 9 && m < 11) || (m === 11 && d <= tgDay);

const md = m * 100 + d;
export const SEASONS = [
  ["days-until-christmas", "Christmas countdown"],
  ["days-until-new-year", "New Year countdown"],
  ["days-until-valentines-day", "Valentine's Day countdown"],
];
export const season = md >= 1225 || md === 101 ? SEASONS[1] : md >= 102 && md <= 214 ? SEASONS[2] : SEASONS[0];
const FOOT = new RegExp(`(<li><a href="(?:\\.\\./)*)(${SEASONS.map((x) => x[0]).join("|")})/">[^<]+</a></li>`, "g");
const HOME = new RegExp(`(<a class="link" href=")(${SEASONS.map((x) => x[0]).join("|")})/">[^<]+</a>`, "g");
// Only pages that carry exactly one of the season countdowns in the footer rotate.
const rotateFoot = (html) => (html.match(FOOT) || []).length === 1 ? html.replace(FOOT, `$1${season[0]}/">${season[1]}</a></li>`) : html;
const rotateHome = (line) => line.replace(HOME, `$1${season[0]}/">${season[1]}</a>`);

const TG = (pre) => `<li><a href="${pre}days-until-thanksgiving/">Thanksgiving countdown</a></li>`;
// The home page's "Also here" line: the Thanksgiving link is always its last item,
// so these work however many links sit before it.
const TG_HOME = `<a class="link" href="days-until-thanksgiving/">Thanksgiving countdown</a>`;
const LINK = `<a class="link" href="[^"]+">[^<]+<\\/a>`;
const homeOff = (line) => line.replace(new RegExp(`, (${LINK}) and ${TG_HOME.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}\\.`), " and $1.");
const homeOn = (line) => line.includes(TG_HOME) ? line : line.replace(new RegExp(` and (${LINK})\\.<\\/p>`), `, $1 and ${TG_HOME}.</p>`);
const moreLinks = (html, fn) => html.replace(/^.*class="more-links".*$/gm, fn);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "tools" || e.name === "node_modules") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".html")) out.push(p);
  }
  return out;
}

let changed = 0;
for (const file of walk(SITE)) {
  const html = fs.readFileSync(file, "utf8");
  let next = moreLinks(rotateFoot(html), rotateHome);
  if (showThanksgiving) {
    // Put the line back just above the Christmas line, with the same indent and prefix.
    next = next.replace(/^( *)<li><a href="((?:\.\.\/)*)days-until-christmas\/">Christmas countdown<\/a><\/li>/gm, (all, ind, pre, at, src) =>
      src.slice(Math.max(0, at - 200), at).includes(TG(pre)) ? all : `${ind}${TG(pre)}\n${all}`);
    next = moreLinks(next, homeOn);
  } else {
    next = next.replace(/^ *<li><a href="(?:\.\.\/)*days-until-thanksgiving\/">Thanksgiving countdown<\/a><\/li>\n/gm, "");
    next = moreLinks(next, homeOff);
  }
  if (next !== html) { fs.writeFileSync(file, next); changed++; }
}
console.log(`seasonal: Thanksgiving footer link ${showThanksgiving ? "shown" : "hidden"} for ${today}, season link ${season[1]}, ${changed} pages changed`);

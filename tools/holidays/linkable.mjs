// Item 109 (Dec 21 2026): pages outside the holiday builder link a day page only when the
// built page is indexed, so an AdSense reviewer never clicks into a thin noindexed page.
// Run after tools/holidays/build.mjs (holidays.yml does).
import fs from "node:fs";
import path from "node:path";

export function dayLinked(site, file) {
  const p = path.join(site, "holidays", file);
  return fs.existsSync(p) && !/<meta name="robots" content="noindex/.test(fs.readFileSync(p, "utf8"));
}

// One countdown row: a link when the day page is indexed, else the same row as plain text.
// A thin day links its month page at that day's tile (month pages are indexed), so the row
// still has a next click.
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
export function dayRow(site, file, inner) {
  if (dayLinked(site, file)) return `<a href="../holidays/${file}">${inner}</a>`;
  const [, month, day] = file.match(/^([a-z]+)-(\d+)\.html$/) || [];
  const m = MONTHS.indexOf(month) + 1;
  return m ? `<a href="../holidays/${month}.html#d${m}-${day}">${inner}</a>` : `<div class="cd-row">${inner}</div>`;
}

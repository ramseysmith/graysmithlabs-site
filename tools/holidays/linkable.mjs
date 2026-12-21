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
export function dayRow(site, file, inner) {
  return dayLinked(site, file) ? `<a href="../holidays/${file}">${inner}</a>` : `<div class="cd-row">${inner}</div>`;
}

// Every kids pick in month_picks.json shows on its built month page (build.mjs leaves out a row
// whose day no longer carries that name). Run after build.mjs: node --test tools/holidays/month_picks.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const { kids } = JSON.parse(fs.readFileSync(path.join(HERE, "month_picks.json"), "utf8"));
const text = (s) => s.replace(/<[^>]+>/g, "").replace(/&#0?39;|&rsquo;|&#x27;|’/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("every month has kids picks", () => {
  for (let m = 1; m <= 12; m++) assert.ok(kids[m]?.length >= 5, `month ${m} has too few picks`);
});

test("every pick is on its month page, on its day", () => {
  for (const [m, rows] of Object.entries(kids)) {
    const page = fs.readFileSync(path.join(HERE, "..", "..", "holidays", `${MONTHS[m - 1]}.html`), "utf8");
    const list = page.match(/<ul class="hd-picks">[\s\S]*?<\/ul>/)?.[0] ?? "";
    const items = list.split("<li>").slice(1).map(text);
    assert.equal(items.length, rows.length, `${MONTHS[m - 1]} shows ${items.length} of ${rows.length} picks`);
    for (const [d, name, what] of rows) {
      const plain = (s) => s.replace(/’/g, "'");
      assert.ok(items.some((i) => i.startsWith(plain(name)) && new RegExp(` ${d}\\b`).test(i) && i.includes(plain(what))), `${MONTHS[m - 1]} ${d}: ${name}`);
    }
  }
});

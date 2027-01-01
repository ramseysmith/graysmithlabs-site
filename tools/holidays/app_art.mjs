// Gives every holiday the site just took from CelebriDay its drawing and, for a famous or moving day,
// its story, in editorial.json. Run after build.mjs --app, then run chain.mjs (Dec 31 2026: this lived in
// a scratch folder and would have been written again for the next day added).
//   node --experimental-strip-types --no-warnings tools/holidays/app_art.mjs --app ../CelebriDay [--story "National Bagel Day"]...
// Moving days bring their story by themselves; a fixed day brings it only when named with --story.
// An entry that exists is never changed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const argv = process.argv.slice(2), famous = new Set();
let app = null;
while (argv.length) {
  const k = argv.shift(), v = argv.shift();
  if (!v || !["--app", "--story"].includes(k)) { console.error(`usage: app_art.mjs --app <CelebriDay clone> [--story "Name"]...`); process.exit(1); }
  if (k === "--app") app = path.resolve(v); else famous.add(v);
}
if (!app) { console.error("usage: --app <CelebriDay clone> is required"); process.exit(1); }

// the app's own rule for which drawing a day gets, with its extensionless imports made loadable by node
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "subjects-"));
const src = fs.readFileSync(path.join(app, "src/theme/subjects.ts"), "utf8").replace(/^import (?!type)[^;]*;$/gm, (l) => { throw new Error(`subjects.ts now imports a value (${l}); load it another way`); });
fs.writeFileSync(path.join(dir, "subjects.ts"), src);
const { subjectFor } = await import(pathToFileURL(path.join(dir, "subjects.ts")));

const ED = "tools/holidays/editorial.json";
const E = JSON.parse(fs.readFileSync(ED, "utf8")), D = JSON.parse(fs.readFileSync("holidays/data.json", "utf8"));
const S = JSON.parse(fs.readFileSync(path.join(app, "src/data/holidayStories.json"), "utf8"));
let n = 0;
const add = (key, h) => {
  if (!E.art[key]) {
    const s = subjectFor(h), own = s && fs.existsSync(path.join(app, `design/subjects/${s}.svg`));
    const name = own ? s : `scene-${h.category}`;
    const to = `assets/holidays/${name}.svg`;
    if (!fs.existsSync(to)) { fs.copyFileSync(path.join(app, own ? `design/subjects/${s}.svg` : `design/scenes/${h.category}.svg`), to); console.log(`new drawing ${to}`); }
    E.art[key] = name; n++; console.log(`art ${key}: ${name}`);
  }
  if (!E.story[key] && S[key] && (key.startsWith("moving|") || famous.has(h.name))) {
    E.story[key] = { story: S[key].story, ways: S[key].ways }; n++; console.log(`story ${key}`);
  }
};
for (const e of D.fixed) for (const h of e.holidays) add(`${e.month}-${e.day}|${h.name}`, h);
for (const h of D.moving) add(`moving|${h.name}`, h);
if (n) fs.writeFileSync(ED, JSON.stringify(E, null, 1) + "\n");
console.log(`${n} entries added`);

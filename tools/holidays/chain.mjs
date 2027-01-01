// The whole holidays chain in one call: build, links, sitemap, then every check the doctor runs on
// push. Stops at the first failure with that step's output and exit code 1, so a problem can never be
// hidden by a pipe (Dec 31 2026: a push went out red because "| tail" ate the exit code).
//   node tools/holidays/chain.mjs                 build and check
//   node tools/holidays/chain.mjs story.json      add the stories first (story_add.mjs --index)
//   node tools/holidays/chain.mjs --check         checks only, writes nothing
// Commit only after "CHAIN OK".
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function steps(args, tests) {
  const unknown = args.filter((a) => a !== "--check" && !a.endsWith(".json"));
  if (unknown.length) throw new Error(`unknown argument ${unknown.join(" ")}`);
  const checkOnly = args.includes("--check");
  const stories = args.filter((a) => a.endsWith(".json"));
  if (checkOnly && stories.length) throw new Error("--check writes nothing, so it takes no story file");
  const write = [
    ...stories.map((f) => ["tools/holidays/story_add.mjs", path.resolve(f), "--index"]),
    ["tools/holidays/build.mjs", "--site", "."],
    ["tools/links/seasonal.mjs"],
    ["tools/links/tag.mjs"],
    ["tools/sitemap/lastmod.mjs"],
  ];
  const check = [
    ["tools/doctor/site.mjs", "--check"],
    ["tools/links/tag.mjs", "--check"],
    ["tools/ai/build.mjs", "--check"],
    ["tools/holidays/ics-check.mjs"],
    ["--test", ...tests],
  ];
  return checkOnly ? check : [...write, ...check];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tests = readdirSync(path.join(SITE, "tools/holidays")).filter((f) => f.endsWith(".test.mjs")).map((f) => `tools/holidays/${f}`);
  let list;
  try { list = steps(process.argv.slice(2), tests); } catch (e) { console.error(`chain: ${e.message}`); process.exit(1); }
  for (const s of list) {
    const r = spawnSync(process.execPath, s, { cwd: SITE, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    const name = s[0] === "--test" ? "holiday tests" : s.map((a) => path.relative(SITE, path.resolve(SITE, a)).startsWith("..") ? path.basename(a) : a).join(" ");
    if (r.status !== 0) {
      console.error(`FAIL ${name}\n${(r.stdout + r.stderr).trim().split("\n").slice(-25).join("\n")}`);
      process.exit(1);
    }
    console.log(`ok ${name}`);
  }
  console.log("CHAIN OK");
}

// Keeps app-versions.json: released versions per app and store, newest last. The update card in
// the apps counts releases on this list, so a version is only ever added, never sorted or guessed.
//
//   node tools/versions/build.mjs                         add any new live App Store version
//   node tools/versions/build.mjs android drift 1.23.0    add a version once it is live on Google Play
//
// Apple has a public lookup; Google Play has none, so Android versions are added at release.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "app-versions.json");
// Slugs match HQ portfolio.json; Penvelo's is signsnap.
export const IDS = {
  celebriday: 6760971240, blitztap: 6759490849, signsnap: 6759199184, drift: 6758258891,
  saybright: 6767243151, tubtender: 6820791512, tallyhand: 6827360818,
};

const parts = (v) => v.split(".").map(Number);
export function newer(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

/** Adds one version if it is newer than the last on the list. A store edge can serve an old answer, so older is ignored. */
export function add(feed, slug, platform, version) {
  if (!(slug in IDS) || !["ios", "android"].includes(platform) || !/^\d+(\.\d+){1,2}$/.test(version || "")) throw new Error(`refused: ${slug} ${platform} ${version}`);
  const list = feed[slug]?.[platform] || [];
  if (list.length && !newer(version, list.at(-1))) return false;
  feed[slug] = { ...feed[slug], [platform]: [...list, version] };
  return true;
}

async function main([platform, slug, version]) {
  const feed = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const added = [];
  if (platform) {
    if (add(feed, slug, platform, version)) added.push(`${slug} ${platform} ${version}`);
  } else {
    let results;
    try {
      const r = await fetch(`https://itunes.apple.com/lookup?id=${Object.values(IDS).join(",")}&country=us&t=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
      results = (await r.json()).results || [];
    } catch (e) {
      console.log(`::warning::App Store lookup failed, list kept: ${e.message}`);
      return;
    }
    for (const [s, id] of Object.entries(IDS)) {
      const live = results.find((r) => r.trackId === id);
      if (!live) console.log(`::warning::${s} is missing from the lookup, list kept`);
      else if (add(feed, s, "ios", live.version)) added.push(`${s} ios ${live.version}`);
    }
  }
  if (added.length) fs.writeFileSync(FILE, JSON.stringify(feed, null, 2) + "\n");
  console.log(added.length ? `added ${added.join(", ")}` : "app-versions.json is current");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));

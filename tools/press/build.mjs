#!/usr/bin/env node
// Writes /press/, the press kit, from tools/ai/products.json, and one zip per app with the icon and
// the screenshots the App Store serves today (Apple's public lookup), so neither can go stale: the
// daily holiday workflow runs this.
//
//   node tools/press/build.mjs            rebuild the page; refetch an app's zip when its version changed
//   node tools/press/build.mjs --offline  rebuild the page only
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tagHtml } from "../links/tag.mjs";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(SITE, "press");
const VERSIONS = path.join(OUT, "versions.json");
const read = (f) => fs.readFileSync(path.join(SITE, f), "utf8");
export const EMAIL = "graysmithlabs@gmail.com";
export const MAX_ZIP = 10 * 1024 * 1024;
// Apps with paid revenue in the last 28 days on Dec 21 2026 (HQ data/latest.json, RevenueCat
// revenue28: BlitzTap, SayBright, CelebriDay, Drift). Add a slug when another app earns.
export const SLUGS = ["drift", "celebriday", "blitztap", "saybright"];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const day = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

// The date the prices were last written: the last commit of products.json, or today if it is edited.
function factsDate() {
  const git = (...a) => execFileSync("git", ["-C", SITE, ...a], { encoding: "utf8" }).trim();
  const f = "tools/ai/products.json";
  return (!git("status", "--porcelain", "--", f) && git("log", "-1", "--format=%cs", "--", f)) || new Date().toLocaleDateString("en-CA", { timeZone: "America/Denver" });
}

async function download(url, file) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}

// Returns the versions record, refetching the zip of every app whose live version or art changed.
async function assets(apps) {
  const have = fs.existsSync(VERSIONS) ? JSON.parse(fs.readFileSync(VERSIONS, "utf8")) : {};
  const ids = apps.map((a) => a.appStoreId).join(",");
  const live = (await (await fetch(`https://itunes.apple.com/lookup?id=${ids}&country=us&t=${Date.now()}`)).json()).results;
  for (const a of apps) {
    const r = live.find((x) => String(x.trackId) === String(a.appStoreId));
    // The lookup sometimes answers without screenshots; keep what we have then.
    if (!r?.screenshotUrls?.length) continue;
    const full = (u, size) => u.replace(/\/[^/]+$/, `/${size}`);
    const shots = r.screenshotUrls.map((u) => {
      const [, w, h] = /\/(\d+)x(\d+)bb\.\w+$/.exec(u) || [];
      return full(u, +w > +h ? "2868x1320bb.jpg" : "1320x2868bb.jpg");
    });
    const icon = full(r.artworkUrl512, "1024x1024bb.png");
    const zip = path.join(OUT, `${a.slug}-press-kit.zip`);
    const next = { version: r.version, icon, shots };
    const was = have[a.slug];
    if (fs.existsSync(zip) && was && was.version === next.version && was.icon === icon && String(was.shots) === String(shots)) continue;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "press-"));
    await download(icon, path.join(tmp, `${a.slug}-icon-1024.png`));
    for (const [i, u] of shots.entries()) await download(u, path.join(tmp, `${a.slug}-screenshot-${i + 1}.jpg`));
    const made = path.join(tmp, "kit.zip");
    execFileSync("zip", ["-X", "-j", "-q", made, ...fs.readdirSync(tmp).sort().map((f) => path.join(tmp, f))]);
    const bytes = fs.statSync(made).size;
    if (bytes > MAX_ZIP) throw new Error(`${a.slug} press kit is ${bytes} bytes, over ${MAX_ZIP}`);
    fs.copyFileSync(made, zip);
    fs.rmSync(tmp, { recursive: true, force: true });
    have[a.slug] = { ...next, bytes };
  }
  fs.writeFileSync(VERSIONS, JSON.stringify(have, null, 2) + "\n");
  return have;
}

// The About page's header and footer, with its relative links pointed one folder up.
const chrome = (html, tag) => new RegExp(`<${tag} class="site-[a-z]+">[\\s\\S]*?</${tag}>`).exec(html)[0]
  .replace(/(href|src)="(?!https?:|mailto:|#|\/)(\.\/)?/g, '$1="../');

export function render(apps, versions, date) {
  const about = read("about.html");
  const fonts = [...about.matchAll(/<link [^>]*fonts\.g[^>]*>/g)].map((m) => m[0]).join("\n");
  const title = "Press Kit | Graysmith Labs";
  const desc = `Facts, prices, icons, live App Store screenshots and contact for ${apps.map((a) => a.name).join(", ")}.`;
  const url = "https://graysmithlabs.com/press/";
  const section = (a) => {
    const v = versions[a.slug];
    const apple = `https://apps.apple.com/app/id${a.appStoreId}`;
    const play = a.playPackage ? `\n        <a class="btn" href="https://play.google.com/store/apps/details?id=${a.playPackage}">Get it on Google Play</a>` : "";
    return `      <section class="kit" id="${a.slug}">
      <h2><img src="${esc(v.icon.replace("1024x1024", "200x200"))}" alt="" width="56" height="56">${esc(a.name)}</h2>
      <p class="one">${esc(a.description)}</p>
      <blockquote><p>${esc(a.press)}</p></blockquote>
      <p><a class="kit-dl" href="${a.slug}-press-kit.zip" download>Download the icon and ${v.shots.length} screenshots</a> <span class="muted">ZIP, ${(v.bytes / 1048576).toFixed(1)} MB, version ${esc(v.version)}</span></p>
      <div class="shots">
${v.shots.map((u, i) => `        <img src="${esc(u.replace(/1320x2868|2868x1320/, "600x1300"))}" alt="${esc(a.name)} App Store screenshot ${i + 1}" width="600" height="1300" loading="lazy">`).join("\n")}
      </div>
      <h3>Facts</h3>
      <dl>
        <dt>Developer</dt><dd>Graysmith Labs LLC, Colorado, United States</dd>
        <dt>Platforms</dt><dd>${esc(a.platforms)}</dd>
        <dt>Category</dt><dd>${esc(a.storeCategory)}</dd>
        <dt>Price</dt><dd>${esc(a.pricing)} <span class="muted">US prices as of ${day(date)}.</span></dd>
        <dt>Page</dt><dd><a href="../apps/${a.slug}.html">graysmithlabs.com/apps/${a.slug}.html</a></dd>
      </dl>
      <h3>Features</h3>
      <ul>
${a.features.map((f) => `        <li>${esc(f)}</li>`).join("\n")}
      </ul>
      <div class="btn-row">
        <a class="btn primary" href="${apple}">Download on the App Store</a>${play}
      </div>
      </section>`;
  };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#f4f1ea" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131513" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Graysmith Labs">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="https://graysmithlabs.com/assets/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="index, follow">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
${fonts}
<link rel="stylesheet" href="../styles.css">
<script src="../main.js" defer></script>
<style>
.press { max-width: 760px; padding: 24px 0 96px; }
.press h1 { font-size: clamp(36px, 6vw, 56px); margin: 8px 0 16px; }
.press p, .press li, .press dd { line-height: 1.7; }
.press a { color: var(--ink); }
.kit { margin-top: 64px; }
.kit h2 { display: flex; align-items: center; gap: 14px; margin: 0 0 12px; }
.kit h2 img { border-radius: 13px; }
.kit h3 { margin: 28px 0 8px; }
.kit blockquote { margin: 16px 0; padding-left: 18px; border-left: 3px solid currentColor; }
.shots { display: flex; gap: 10px; overflow-x: auto; padding: 8px 0 12px; }
.shots img { height: 340px; width: auto; border-radius: 14px; flex: none; }
.kit dl { display: grid; grid-template-columns: 7.5em 1fr; gap: 8px 16px; margin: 0; }
.kit dt { font-weight: 600; }
.kit dd { margin: 0; }
@media (max-width: 520px) { .kit dl { grid-template-columns: 1fr; gap: 2px; } .kit dd { margin-bottom: 10px; } }
</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${chrome(about, "header")}
<main id="main">
  <div class="wrap">
    <article class="press">
      <h1>Graysmith Labs press kit</h1>
      <p class="lede">For writers and list makers. Text, icons and screenshots on this page may be used to write about these apps.</p>
      <p>Graysmith Labs is a small independent app maker in Colorado, United States. Contact: <a href="mailto:${EMAIL}?subject=Press">${EMAIL}</a></p>
      <p>${apps.map((a) => `<a href="#${a.slug}">${esc(a.name)}</a>`).join(" &middot; ")}</p>
${apps.map(section).join("\n")}
    </article>
  </div>
</main>
${chrome(about, "footer")}
</body>
</html>
`;
}

export const paidApps = () => SLUGS.map((s) => JSON.parse(read("tools/ai/products.json")).apps.find((a) => a.slug === s));

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.mkdirSync(OUT, { recursive: true });
  const apps = paidApps();
  let versions;
  try {
    if (process.argv.includes("--offline")) throw new Error("offline");
    versions = await assets(apps);
  } catch (e) {
    // A failed fetch keeps yesterday's downloads; the page is still rebuilt from today's facts.
    console.log(`store assets kept: ${e.message}`);
    versions = JSON.parse(fs.readFileSync(VERSIONS, "utf8"));
  }
  fs.writeFileSync(path.join(OUT, "index.html"), tagHtml(render(apps, versions, factsDate()), "press/index.html"));
  console.log(apps.map((a) => `${a.slug} ${versions[a.slug].version} ${versions[a.slug].shots.length} shots ${versions[a.slug].bytes} bytes`).join("\n"));
}

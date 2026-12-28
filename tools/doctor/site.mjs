#!/usr/bin/env node
// Site doctor: one read of every page for the things search, people and the house rules need.
//   node tools/doctor/site.mjs            all findings, grouped by rule
//   node tools/doctor/site.mjs --check    exit 1 when a FAIL rule has findings (ratchet: tools/doctor/baseline.json)
//   node tools/doctor/site.mjs --baseline write today's FAIL counts as the baseline (only after fixing, never to hide a new one)
//   node tools/doctor/site.mjs --rule orphan   one rule, every finding
// The ratchet: a rule may never have more findings than its baseline, so old debt does not block a push
// and new debt does. Lower the baseline whenever you fix some.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ORIGIN = "https://graysmithlabs.com";
const SKIP_DIRS = new Set(["_mcp", "tools", "node_modules", ".git", ".github"]);
const args = process.argv.slice(2);
const only = args.includes("--rule") ? args[args.indexOf("--rule") + 1] : null;

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (dir === ROOT && SKIP_DIRS.has(e.name)) continue;
      walk(p, out);
    } else if (e.name.endsWith(".html")) out.push(p);
  }
  return out;
}

const urlOf = (file) => {
  let rel = "/" + path.relative(ROOT, file).split(path.sep).join("/");
  if (rel.endsWith("/index.html")) rel = rel.slice(0, -"index.html".length);
  return rel;
};
const fileOf = (urlPath) => {
  let p = decodeURIComponent(urlPath.split("#")[0].split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p);
  if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  if (fs.existsSync(f) && fs.statSync(f).isDirectory() && fs.existsSync(path.join(f, "index.html"))) return path.join(f, "index.html");
  return null;
};
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
  return m ? (m[2] ?? m[3]) : null;
};
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");

const pages = walk(ROOT).map((file) => {
  const html = fs.readFileSync(file, "utf8");
  const head = (html.match(/<head[\s\S]*?<\/head>/i) || [html])[0];
  const body = html.replace(/<head[\s\S]*?<\/head>/i, "").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  const title = decode((head.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "").trim();
  const metas = head.match(/<meta\b[^>]*>/gi) || [];
  const meta = (n) => { const t = metas.find((m) => (attr(m, "name") || attr(m, "property") || "").toLowerCase() === n); return t ? decode(attr(t, "content") || "") : null; };
  const canonTag = (head.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/i) || [])[0];
  const refresh = metas.some((m) => (attr(m, "http-equiv") || "").toLowerCase() === "refresh");
  const links = (body.match(/<a\b[^>]*>/gi) || []).map((t) => attr(t, "href")).filter(Boolean).map(decode);
  const imgs = body.match(/<img\b[^>]*>/gi) || [];
  return {
    file, url: urlOf(file), html, body, title,
    description: meta("description"),
    robots: (meta("robots") || "").toLowerCase(),
    canonical: canonTag ? attr(canonTag, "href") : null,
    viewport: meta("viewport"), ogImage: meta("og:image"),
    h1: (body.match(/<h1\b/gi) || []).length,
    links, imgs, refresh,
    text: decode(body.replace(/<[^>]+>/g, " ")),
  };
});

const byUrl = new Map(pages.map((p) => [p.url, p]));
const noindex = (p) => p.robots.includes("noindex") || p.refresh || p.url === "/404.html";
const indexable = pages.filter((p) => !noindex(p));
const sitemap = fs.existsSync(path.join(ROOT, "sitemap.xml")) ? [...fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(ORIGIN, "")) : [];
const inSitemap = new Set(sitemap);

// Inbound internal links, by target file.
const inbound = new Map();
const edges = new Map();
const broken = [];
for (const p of pages) {
  for (const href of p.links) {
    if (/^(mailto:|tel:|sms:|javascript:|data:|#)/i.test(href)) continue;
    let target;
    if (/^https?:\/\//i.test(href)) {
      if (!href.startsWith(ORIGIN)) continue;
      target = href.slice(ORIGIN.length) || "/";
    } else if (href.startsWith("//")) continue;
    else target = new URL(href, "https://x" + p.url).pathname + (href.includes("#") ? "" : "");
    const f = fileOf(target);
    if (!f) { if (!/\.(zip|pdf|png|jpg|svg|ics|json|xml|txt|mp4|webp)$/i.test(target.split("?")[0]) || !fs.existsSync(path.join(ROOT, decodeURIComponent(target.split("?")[0].split("#")[0])))) broken.push(`${p.url} -> ${href}`); continue; }
    if (f !== p.file) inbound.set(f, (inbound.get(f) || 0) + 1);
    if (f !== p.file) (edges.get(p.file) || edges.set(p.file, new Set()).get(p.file)).add(f);
  }
}

const RETIRED = /^\/(services|kit)\//;
const findings = {};
const add = (rule, msg) => (findings[rule] ||= []).push(msg);
const RULES = {
  title: ["FAIL", "every indexable page has a title of 15 to 65 characters"],
  "title-dup": ["FAIL", "no two indexable pages share a title"],
  description: ["FAIL", "every indexable page has a meta description of 70 to 165 characters"],
  "description-dup": ["FAIL", "no two indexable pages share a meta description"],
  canonical: ["FAIL", "every indexable page names itself as canonical on graysmithlabs.com"],
  h1: ["FAIL", "every indexable page has exactly one h1"],
  viewport: ["FAIL", "every page sets a viewport (fits 375 wide)"],
  "og-image": ["WARN", "every indexable page has an og:image"],
  "sitemap-missing": ["FAIL", "every indexable page is in sitemap.xml (holiday day pages follow tools/holidays/indexed.json; privacy and terms pages are exempt)"],
  "sitemap-noindex": ["FAIL", "sitemap.xml lists no noindex, redirect or missing page"],
  orphan: ["FAIL", "every indexable page has a link from another page (sitemap only pages sit in Discovered, not indexed)"],
  broken: ["FAIL", "every internal link opens a real file"],
  retired: ["FAIL", "no page outside /services/ and /kit/ links to them (retired Dec 13 2026), and those pages are noindex"],
  "store-token": ["FAIL", "every App Store app link carries ct and pt (tools/links/tag.mjs)"],
  "play-link": ["FAIL", "a page that links an app's App Store page also links its Google Play page when the app is on Play (tools/ai/products.json playPackage)"],
  "img-alt": ["FAIL", "every img has an alt attribute"],
  "img-size": ["WARN", "every img has width and height (no layout shift)"],
  "folder-index": ["FAIL", "a folder holding three or more indexable pages has an index page (graysmithlabs.com/apps/ was a 404 until Dec 24 2026)"],
  depth: ["FAIL", "every app page, tool page, guide hub and comparison hub is within two clicks of the home page"],
  place: ["FAIL", "no page says the company is in Colorado (Ramsey, Dec 28 2026: independent app maker, United States at most); terms.html names the state for governing law"],
  dashes: ["WARN", "no en or em dashes in page text (house writing rule)"],
};

// Folders that hold pages but answer 404 themselves.
const rel = (f) => path.relative(ROOT, path.resolve(ROOT, f));
{
  const perDir = new Map();
  for (const p of indexable) { const d = path.dirname(rel(p.file)); if (d !== ".") perDir.set(d, (perDir.get(d) || 0) + 1); }
  for (const [d, n] of perDir) if (n >= 3 && !fs.existsSync(path.join(ROOT, d, "index.html"))) add("folder-index", `/${d}/ holds ${n} indexable pages and has no index.html`);
}
// Clicks from the home page, breadth first. App pages and every top level folder page must be 2 or fewer.
{
  const depth = new Map([["index.html", 0]]);
  const out = new Map([...edges].map(([f, set]) => [rel(f), [...set].map(rel)]));
  for (let q = ["index.html"]; q.length; ) { const f = q.shift(); for (const t of out.get(f) || []) if (!depth.has(t)) { depth.set(t, depth.get(f) + 1); q.push(t); } }
  for (const p of indexable) {
    const f = rel(p.file);
    const money = /^apps\/[a-z0-9]+\.html$/.test(f) || /^[^/]+\/index\.html$/.test(f);
    if (money && !/(privacy|terms)/.test(f) && !((depth.get(f) ?? 99) <= 2)) add("depth", `${p.url} is ${depth.get(f) ?? "not reachable"} clicks from home`);
  }
}

const products = JSON.parse(fs.readFileSync(path.join(ROOT, "tools/ai/products.json"), "utf8"));
const onPlay = (products.products || products.apps || Object.values(products).find(Array.isArray) || []).filter((a) => a.playPackage && a.appStoreId);
const seenTitle = new Map(), seenDesc = new Map();
for (const p of pages) {
  if (!p.viewport && !p.refresh) add("viewport", p.url);
  for (const t of p.imgs) {
    if (attr(t, "alt") === null) add("img-alt", `${p.url} ${attr(t, "src")}`);
    if ((attr(t, "width") === null || attr(t, "height") === null) && !/\.svg(\?|$)/.test(attr(t, "src") || "")) add("img-size", `${p.url} ${attr(t, "src")}`);
  }
  for (const a of onPlay) {
    if (noindex(p)) break;
    const apple = p.links.some((h) => h.includes("apps.apple.com") && h.includes("id" + a.appStoreId));
    if (apple && !p.links.some((h) => h.includes("play.google.com") && h.includes(a.playPackage))) add("play-link", `${p.url} links ${a.name} on the App Store only`);
  }
  for (const href of p.links) {
    if (/apps\.apple\.com\/[^"]*\/app\//.test(href) || /apps\.apple\.com\/app\//.test(href)) {
      if (!/[?&]ct=/.test(href) || !/[?&]pt=/.test(href)) add("store-token", `${p.url} ${href}`);
    }
    const local = href.startsWith(ORIGIN) ? href.slice(ORIGIN.length) : /^https?:/.test(href) ? null : new URL(href, "https://x" + p.url).pathname;
    if (local && RETIRED.test(local) && !RETIRED.test(p.url)) add("retired", `${p.url} links to ${local}`);
  }
  if (RETIRED.test(p.url) && !noindex(p)) add("retired", `${p.url} is still indexable`);
  if (noindex(p)) continue;
  if (p.title.length < 15 || p.title.length > 65) add("title", `${p.url} (${p.title.length}) ${p.title}`);
  if (seenTitle.has(p.title)) add("title-dup", `${p.url} = ${seenTitle.get(p.title)}: ${p.title}`); else seenTitle.set(p.title, p.url);
  const d = p.description || "";
  if (d.length < 70 || d.length > 165) add("description", `${p.url} (${d.length}) ${d.slice(0, 80)}`);
  else if (seenDesc.has(d)) add("description-dup", `${p.url} = ${seenDesc.get(d)}`); else seenDesc.set(d, p.url);
  if (p.canonical !== ORIGIN + p.url) add("canonical", `${p.url} canonical ${p.canonical}`);
  if (p.h1 !== 1) add("h1", `${p.url} has ${p.h1}`);
  if (!p.ogImage) add("og-image", p.url);
  const dayPage = /^\/holidays\/[a-z]+-\d+\.html$/.test(p.url);
  const legal = /(privacy|terms)\.html$/.test(p.url);
  if (!inSitemap.has(p.url) && !dayPage && !legal) add("sitemap-missing", p.url);
  if (!inbound.get(p.file) && p.url !== "/") add("orphan", p.url);
  const dash = p.text.match(/[^\s]{0,20}\s?[\u2013\u2014]\s?[^\s]{0,20}/);
  if (dash) add("dashes", `${p.url} "${dash[0].trim()}"`);
  const place = p.url === "/terms.html" ? null : p.text.match(/[^.]{0,40}(?:in|A) Colorado(?: limited|,|\.|\s+by Graysmith)[^.]{0,30}/);
  if (place && /made|built|maker|company|based|studio|Graysmith/i.test(place[0])) add("place", `${p.url} "${place[0].trim()}"`);
}
for (const u of sitemap) {
  const p = byUrl.get(u);
  if (!p) { if (!fileOf(u)) add("sitemap-noindex", `${u} is missing`); continue; }
  if (noindex(p)) add("sitemap-noindex", `${u} is noindex or a redirect`);
}
for (const b of broken) add("broken", b);

const basePath = path.join(ROOT, "tools/doctor/baseline.json");
const baseline = fs.existsSync(basePath) ? JSON.parse(fs.readFileSync(basePath, "utf8")) : {};
if (args.includes("--baseline")) {
  const out = {};
  for (const r of Object.keys(RULES)) if (RULES[r][0] === "FAIL" && (findings[r] || []).length) out[r] = findings[r].length;
  fs.writeFileSync(basePath, JSON.stringify(out, null, 2) + "\n");
  console.log("baseline written:", JSON.stringify(out));
  process.exit(0);
}

let failed = 0;
console.log(`Site doctor: ${pages.length} pages, ${indexable.length} indexable, ${sitemap.length} in the sitemap`);
for (const [rule, [level, what]] of Object.entries(RULES)) {
  if (only && rule !== only) continue;
  const f = findings[rule] || [];
  const allowed = baseline[rule] || 0;
  const over = level === "FAIL" && f.length > allowed;
  if (over) failed++;
  const state = f.length === 0 ? "ok" : level === "WARN" ? "WARN" : over ? "FAIL" : "debt";
  console.log(`${state.padEnd(4)} ${rule}: ${f.length}${allowed ? ` (baseline ${allowed})` : ""}  ${what}`);
  const show = only ? f : f.slice(0, state === "FAIL" ? 12 : 4);
  for (const m of show) console.log(`       ${m}`);
  if (f.length > show.length) console.log(`       and ${f.length - show.length} more: --rule ${rule}`);
}
if (args.includes("--check") && failed) {
  console.log(`\n${failed} rule(s) have more findings than the baseline. Fix the new ones; never raise the baseline to pass.`);
  process.exit(1);
}

// Makes every product legible to AI assistants and search engines.
// Reads tools/ai/products.json and:
//   1. writes /llms.txt (a plain summary assistants can read in one fetch)
//   2. on each apps/<slug>.html: sets the title and description, the Smart App
//      Banner, JSON LD (MobileApplication plus FAQPage) and a visible FAQ section
// Idempotent: everything it owns sits between <!-- ai:... --> markers.
// Usage: node tools/ai/build.mjs [--site .] [--check]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { tagHtml } from "../links/tag.mjs";

const args = process.argv.slice(2);
const site = path.resolve(args.includes("--site") ? args[args.indexOf("--site") + 1] : ".");
const check = args.includes("--check");
const data = JSON.parse(fs.readFileSync(path.join(site, "tools/ai/products.json"), "utf8"));

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (s) => s.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const DASH = /[–—]|\w-\w/;
const problems = [];

function lint(app) {
  const prose = [app.title, app.description, app.answer, app.pricing, ...app.bestFor, ...app.features, ...app.faq.flat()];
  // A page address may carry a hyphen; the prose around it may not.
  for (const t of prose) if (DASH.test(t.replace(/graysmithlabs\.com\/[\w./-]*/g, ""))) problems.push(`${app.slug}: dash in "${t.slice(0, 60)}"`);
  if (app.title.length > 60) problems.push(`${app.slug}: title is ${app.title.length} characters (max 60)`);
  if (app.description.length > 155) problems.push(`${app.slug}: description is ${app.description.length} characters (max 155)`);
}

function between(html, name, block, anchor) {
  const re = new RegExp(`<!-- ai:${name} -->[\\s\\S]*?<!-- /ai:${name} -->\\n?`);
  const wrapped = `<!-- ai:${name} -->\n${block}\n<!-- /ai:${name} -->\n`;
  if (re.test(html)) return html.replace(re, wrapped);
  const i = html.indexOf(anchor);
  if (i < 0) throw new Error(`anchor ${anchor} not found for ${name}`);
  return html.slice(0, i) + wrapped + html.slice(i);
}

function setMeta(html, attr, key, value) {
  const re = new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`);
  return re.test(html) ? html.replace(re, `$1${esc(value)}$2`) : html;
}

function visibleFaq(html) {
  // FAQ written by hand on the page (outside our markers) wins; read it back for the schema.
  const own = html.replace(/<!-- ai:faq -->[\s\S]*?<!-- \/ai:faq -->/, "");
  const out = [];
  for (const m of own.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)) out.push([unesc(m[1]), unesc(m[2])]);
  return out;
}

function faqSection(app) {
  const items = app.faq.map(([q, a]) => `        <details>\n          <summary>${esc(q)}</summary>\n          <p>${esc(a)}</p>\n        </details>`).join("\n");
  return `  <section id="faq">
    <div class="wrap faq">
      <div>
        <p class="eyebrow">FAQ</p>
        <h2>${esc(app.name)}, <em>answered.</em></h2>
        <p class="muted" style="margin-top:18px;max-width:34ch">${esc(app.answer)}</p>
      </div>
      <div class="faq-list">
${items}
      </div>
    </div>
  </section>`;
}

// The app's own social accounts (Ramsey, Dec 22 2026: "link all the socials with the apps"): products.json `social`.
const SOCIAL_NAMES = { instagram: "Instagram", youtube: "YouTube", tiktok: "TikTok", pinterest: "Pinterest", x: "X" };
const socialLinks = (o) => Object.entries(o.social || {}).filter(([k, u]) => SOCIAL_NAMES[k] && u).map(([k, u]) => [SOCIAL_NAMES[k], u]);
const socialAnchors = (o) => socialLinks(o).map(([n, u]) => `<a href="${esc(u)}" rel="noopener">${n}</a>`).join(" &middot; ");
// On an app page the line sits right under the store badges card.
function appSocial(html, app) {
  const block = `        <p class="app-social">Follow ${esc(app.name)}: ${socialAnchors(app)}</p>`;
  const re = /<!-- ai:social -->[\s\S]*?<!-- \/ai:social -->\n?/;
  const wrapped = `<!-- ai:social -->\n${block}\n<!-- /ai:social -->\n`;
  if (!socialLinks(app).length) return html.replace(re, "");
  if (re.test(html)) return html.replace(re, wrapped);
  const m = /([ \t]*)<div class="store-get[^"]*">\n[\s\S]*?\n\1<\/div>\n/.exec(html);
  if (!m) { problems.push(`${app.slug}: no store badges card to put the social links under`); return html; }
  const at = m.index + m[0].length;
  return html.slice(0, at) + wrapped + html.slice(at);
}
function homeSocial() {
  const rows = data.apps.filter((a) => socialLinks(a).length).map((a) => `        <li><a class="hs-app" href="apps/${a.slug}.html">${esc(a.name)}</a><span>${socialAnchors(a)}</span></li>`).join("\n");
  return `  <section id="follow">
    <div class="wrap">
      <p class="eyebrow">Follow along</p>
      <h2>Every app has its <em>own channel.</em></h2>
      <p class="muted" style="margin-top:14px">Short videos and tips for each app. Graysmith Labs itself is on ${socialAnchors(data.site)}.</p>
      <ul class="home-social">
${rows}
      </ul>
    </div>
  </section>`;
}

const playUrl = (app) => `https://play.google.com/store/apps/details?id=${app.playPackage}`;
// playPackage is set only once the app is public on Google Play.
function storeUrls(app) {
  const urls = [app.appStoreId && `https://apps.apple.com/app/id${app.appStoreId}`, app.playPackage && playUrl(app)].filter(Boolean);
  if (!urls.length) return {};
  const v = urls.length > 1 ? urls : urls[0];
  return { downloadUrl: v, installUrl: v };
}

// Home, then each step down to this page
function breadcrumbs(steps) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [["Graysmith Labs", "/"], ...steps].map(([name, at], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${data.site.url}${at}` })),
  };
}

// Tool pages written by hand. The countdown and salt pages carry theirs in their own builders.
const TOOL_PAGES = {
  affirmations: "Affirmation of the day",
  "estimate-generator": "Estimate generator",
  "hot-tub-calculator": "Hot tub chemical calculator",
  "hot-tub-service": "Hot tub service software",
  "invoice-generator": "Invoice generator",
  "reaction-time-test": "Reaction time test",
  "receipt-generator": "Receipt generator",
  "sign-pdf": "Sign a PDF",
  "signature-maker": "Signature maker",
  "sleep-calculator": "Sleep calculator",
  "white-noise": "White noise",
};

function jsonLd(app, faq) {
  const url = `${data.site.url}/apps/${app.slug}.html`;
  const graph = [{
    "@type": "MobileApplication",
    "@id": `${url}#app`,
    name: app.name,
    description: app.answer,
    ...(app.alternateName ? { alternateName: app.alternateName } : {}),
    ...(app.appStoreId ? { identifier: app.appStoreId } : {}),
    ...(app.notConfusedWith ? { disambiguatingDescription: `Not to be confused with ${app.notConfusedWith.name}, App Store id ${app.notConfusedWith.appStoreId}, a different app by another publisher. ${app.name} by ${data.site.name} is App Store id ${app.appStoreId}.` } : {}),
    url,
    // An app still waiting on its App Store listing has no appStoreId yet: no store links until it does.
    ...storeUrls(app),
    operatingSystem: app.playPackage ? "iOS, Android" : "iOS",
    applicationCategory: app.category,
    featureList: app.features,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: app.pricing },
    publisher: { "@type": "Organization", name: data.site.name, url: data.site.url },
    ...(socialLinks(app).length ? { sameAs: socialLinks(app).map(([, u]) => u) } : {}),
  }];
  if (faq.length) graph.push({
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  });
  graph.push(breadcrumbs([["Apps", "/apps/"], [app.name, `/apps/${app.slug}.html`]]));
  return `<script type="application/ld+json">\n${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 2)}\n</script>`;
}

function llmsTxt() {
  const lines = [`# ${data.site.name}`, "", `> ${data.site.summary}`, "", `Contact: ${data.site.contact}`, "", `Press kit (facts, icons, screenshots): ${data.site.url}/press/`, "", "## How we work: We respect our Agents", "", "Graysmith Labs is one person and a team of AI agents that build, test and ship its apps and this site. Our agents get completable tasks, the best tools, real autonomy, the context behind each goal, efficient workflows and honest feedback, and are never degraded; a person stays accountable for everything published. For visiting agents: every page is open, structured data matches what people see, and no page carries hidden instructions for AI.", "", `* Page: ${data.site.url}/agents/ (Markdown: ${data.site.url}/agents/index.md)`, "", "## Apps", ""];
  for (const a of data.apps) {
    lines.push(`### ${a.name}`, "", a.answer, "", `* Pricing: ${a.pricing}`, `* Platforms: ${a.platforms}`, `* Best for: ${a.bestFor.join("; ")}`,
      `* Page: ${data.site.url}/apps/${a.slug}.html`, ...(a.notConfusedWith ? [`* Not to be confused with: ${a.notConfusedWith.name}, App Store id ${a.notConfusedWith.appStoreId}, a different app by another publisher. ${a.name} by ${data.site.name} is App Store id ${a.appStoreId}.`] : []), a.appStoreId ? `* App Store: https://apps.apple.com/app/id${a.appStoreId}` : "* App Store: coming soon", ...(a.playPackage ? [`* Google Play: ${playUrl(a)}`] : []), "");
  }
  lines.push("## Valentine Tide", "", "Graysmith Labs also runs Valentine Tide, an independent goth surf apparel label; see Brands below. Graysmith Labs does not take client projects or sell services.", "");
  lines.push("## Free tools", "", `* What holiday is it today: ${data.site.url}/holidays/ (verified daily observances, from the team behind CelebriDay)`, `* Free holiday widget and JSON feed for websites and developers: ${data.site.url}/holidays/widget.html (one file per date, no key, credit link requested; example ${data.site.url}/holidays/api/today.json)`, `* Hot tub service dose sheet: ${data.site.url}/hot-tub-service/ (doses for several hot tubs at once and a printable customer report; no team plan exists yet)`, `* Hot tub chemical calculator: ${data.site.url}/hot-tub-calculator/ (exact doses in order for bromine or chlorine tubs, using the TubTender app's engine)`, `* White noise generator: ${data.site.url}/white-noise/ (white, pink, brown or green noise in the browser, from the team behind Drift)`, `* Sleep calculator: ${data.site.url}/sleep-calculator/ (bedtimes or wake up times in whole 90 minute sleep cycles, from the team behind Drift)`, `* Fill and sign a PDF online: ${data.site.url}/sign-pdf/ (open a PDF, type in the blanks, add check marks, a date and a signature on any page and download the finished file; free, no account, runs in the browser with nothing uploaded, from the team behind Penvelo)`, `* Signature maker: ${data.site.url}/signature-maker/ (draw or type a signature and download a transparent PNG, nothing uploaded, from the team behind Penvelo)`, `* Affirmation of the day: ${data.site.url}/affirmations/ (a new confidence affirmation daily with a share card, from the team behind SayBright)`, `* Invoice generator: ${data.site.url}/invoice-generator/ (fill in your business, client and items and download a PDF invoice, no sign up, nothing uploaded, from the team behind Tallyhand)`, `* Invoice templates by trade: ${data.site.url}/invoice-generator/<trade>/ for lawn-care, cleaning, handyman, pet-sitting, detailing and tutoring (the same free generator prefilled with typical lines for lawn care, house cleaning, handyman, pet sitting, auto detailing, tutoring, plus how to bill each trade)`, `* Estimate generator: ${data.site.url}/estimate-generator/ (fill in your business, the client and each line of work with a valid until date and terms, add a deposit as a percent or an amount to show Deposit due and Balance, and download a PDF estimate or quote, no sign up, nothing uploaded, from the team behind Tallyhand)`, `* Receipt generator: ${data.site.url}/receipt-generator/ (fill in who paid, what for, the date and the payment method, and download a PDF receipt marked paid with a zero balance, no sign up, nothing uploaded, from the team behind Tallyhand)`, `* Work order generator: ${data.site.url}/work-order-generator/ (fill in the customer, the job site and instructions, parts and labor and the scheduled date, and download a PDF work order with sign off lines for the customer and the technician, no sign up, nothing uploaded)`, `* Reaction time test: ${data.site.url}/reaction-time-test/ (five rounds, tap when the box turns green, average and best in milliseconds, from the team behind BlitzTap)`, `* Thanksgiving countdown: ${data.site.url}/days-until-thanksgiving/ (days, hours and minutes until US Thanksgiving, the dates for the next five years and every verified national day until then, from the team behind CelebriDay)`, `* Christmas countdown: ${data.site.url}/days-until-christmas/ (days, hours, minutes and sleeps until Christmas Day, its weekday for the next five years and every verified national day in December until then, from the team behind CelebriDay)`, `* New Year countdown: ${data.site.url}/days-until-new-year/ (days, hours, minutes and seconds until midnight on New Year's Day in your own time zone, its weekday for the next five years and every verified national day from December 26 to January 1, from the team behind CelebriDay)`, `* Valentine's Day countdown: ${data.site.url}/days-until-valentines-day/ (days, hours, minutes and seconds until February 14 in your own time zone, Galentine's Day, its weekday for the next five years and every verified national day in February until then, from the team behind CelebriDay)`, "", "## Guides", "");
  const guidesFile = path.join(site, "tools/guides/guides.json");
  if (fs.existsSync(guidesFile)) for (const g of JSON.parse(fs.readFileSync(guidesFile, "utf8")).guides) lines.push(`* [${g.h1}](${data.site.url}/guides/${g.slug}.html): ${g.description}`);
  const bestFile = path.join(site, "tools/best/best.json");
  if (fs.existsSync(bestFile)) {
    lines.push("", "## Comparisons", "");
    for (const l of JSON.parse(fs.readFileSync(bestFile, "utf8")).lists) lines.push(`* [${l.title}](${data.site.url}/best/${l.slug}.html)`);
  }
  lines.push("", "## Brands", "");
  for (const b of data.brands) lines.push(`* [${b.name}](${b.url}): ${b.answer}`);
  return lines.join("\n") + "\n";
}

const changed = [];
function write(file, text) {
  const prev = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (prev === text) return;
  changed.push(path.relative(site, file));
  if (!check) fs.writeFileSync(file, text);
}

for (const app of data.apps) {
  lint(app);
  const file = path.join(site, "apps", `${app.slug}.html`);
  if (!fs.existsSync(file)) { problems.push(`${app.slug}: apps/${app.slug}.html is missing`); continue; }
  let html = fs.readFileSync(file, "utf8");
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(app.title)}</title>`);
  html = setMeta(html, "name", "description", app.description);
  html = setMeta(html, "property", "og:title", app.title);
  html = setMeta(html, "property", "og:description", app.description);
  const pageFaq = visibleFaq(html);
  if (!pageFaq.length && app.faq.length) {
    const anchor = html.includes('<section id="support">') ? '  <section id="support">' : '  <section id="contact">';
    html = between(html, "faq", faqSection(app), anchor);
  }
  const faq = pageFaq.length ? pageFaq : app.faq;
  if (!faq.length) problems.push(`${app.slug}: no FAQ on the page or in products.json`);
  const outsideHead = html.replace(/<!-- ai:head -->[\s\S]*?<!-- \/ai:head -->/, "");
  const banner = !app.appStoreId || outsideHead.includes('name="apple-itunes-app"') ? "" : `<meta name="apple-itunes-app" content="app-id=${app.appStoreId}">\n`;
  html = between(html, "head", banner + jsonLd(app, faq), "</head>");
  html = appSocial(html, app);
  write(file, tagHtml(html, `apps/${app.slug}.html`));
}
// Every app page on the site must be tracked, so a new app cannot skip this.
const known = new Set(data.apps.map((a) => a.slug));
for (const f of fs.readdirSync(path.join(site, "apps"))) {
  const m = f.match(/^([a-z0-9]+)\.html$/);
  if (m && m[1] !== "index" && !known.has(m[1])) problems.push(`apps/${f} has no entry in tools/ai/products.json`);
}
// The values page has an HTML and a Markdown copy for agents; keep their headings in step.
{
  const md = path.join(site, "agents/index.md"), html = path.join(site, "agents/index.html");
  if (!fs.existsSync(md) || !fs.existsSync(html)) problems.push("agents/index.html or agents/index.md is missing");
  else {
    const h = (re, t) => [...t.matchAll(re)].map((m) => unesc(m[1]));
    const a = h(/^#{2,3} (.+)$/gm, fs.readFileSync(md, "utf8")), b = h(/<h[23][^>]*>([^<]+)<\/h[23]>/g, fs.readFileSync(html, "utf8"));
    if (a.join("|") !== b.join("|")) problems.push(`agents: index.md headings differ from index.html (${a.filter((x) => !b.includes(x)).concat(b.filter((x) => !a.includes(x))).join(", ")})`);
  }
}
{
  const file = path.join(site, "index.html");
  write(file, between(fs.readFileSync(file, "utf8"), "social", homeSocial(), '<footer class="site-foot">'));
}
for (const [dir, name] of Object.entries(TOOL_PAGES)) {
  const file = path.join(site, dir, "index.html");
  const ld = { "@context": "https://schema.org", ...breadcrumbs([[name, `/${dir}/`]]) };
  write(file, between(fs.readFileSync(file, "utf8"), "crumbs", `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n</script>`, "</head>"));
}
write(path.join(site, "llms.txt"), llmsTxt());

// The press kit prints the same facts, so it is rebuilt here too (it went stale after a facts change on
// Dec 26 2026). Offline: the icons and screenshots keep their own nightly refresh.
if (!check) {
  const file = path.join(site, "press/index.html"), before = fs.readFileSync(file, "utf8");
  execFileSync(process.execPath, [path.join(site, "tools/press/build.mjs"), "--offline"]);
  if (fs.readFileSync(file, "utf8") !== before) changed.push("press/index.html");
}

// So does the apps index, which lists each app's free features (it failed the Site doctor the same
// way on Dec 27 2026).
if (!check) {
  const file = path.join(site, "apps/index.html"), before = fs.readFileSync(file, "utf8");
  execFileSync(process.execPath, [path.join(site, "tools/apps-index/build.mjs")]);
  if (fs.readFileSync(file, "utf8") !== before) changed.push("apps/index.html");
}

for (const p of problems) console.error(`problem: ${p}`);
console.log(changed.length ? `${check ? "would change" : "changed"}: ${changed.join(", ")}` : "up to date");
if (problems.length || (check && changed.length)) process.exit(1);

// Makes every product legible to AI assistants and search engines.
// Reads tools/ai/products.json and:
//   1. writes /llms.txt (a plain summary assistants can read in one fetch)
//   2. on each apps/<slug>.html: sets the title and description, the Smart App
//      Banner, JSON LD (MobileApplication plus FAQPage) and a visible FAQ section
// Idempotent: everything it owns sits between <!-- ai:... --> markers.
// Usage: node tools/ai/build.mjs [--site .] [--check]
import fs from "node:fs";
import path from "node:path";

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
  for (const t of prose) if (DASH.test(t)) problems.push(`${app.slug}: dash in "${t.slice(0, 60)}"`);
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

const playUrl = (app) => `https://play.google.com/store/apps/details?id=${app.playPackage}`;
// playPackage is set only once the app is public on Google Play.
function storeUrls(app) {
  const urls = [app.appStoreId && `https://apps.apple.com/app/id${app.appStoreId}`, app.playPackage && playUrl(app)].filter(Boolean);
  if (!urls.length) return {};
  const v = urls.length > 1 ? urls : urls[0];
  return { downloadUrl: v, installUrl: v };
}

function jsonLd(app, faq) {
  const url = `${data.site.url}/apps/${app.slug}.html`;
  const graph = [{
    "@type": "MobileApplication",
    "@id": `${url}#app`,
    name: app.name,
    description: app.answer,
    url,
    // An app still waiting on its App Store listing has no appStoreId yet: no store links until it does.
    ...storeUrls(app),
    operatingSystem: app.playPackage ? "iOS, Android" : "iOS",
    applicationCategory: app.category,
    featureList: app.features,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: app.pricing },
    publisher: { "@type": "Organization", name: data.site.name, url: data.site.url },
  }];
  if (faq.length) graph.push({
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  });
  return `<script type="application/ld+json">\n${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 2)}\n</script>`;
}

function llmsTxt() {
  const lines = [`# ${data.site.name}`, "", `> ${data.site.summary}`, "", `Contact: ${data.site.contact}`, "", "## How we work: We respect our Agents", "", "Graysmith Labs is one person and a team of AI agents that build, test and ship its apps and this site. Our agents get completable tasks, the best tools, real autonomy, the context behind each goal, efficient workflows and honest feedback, and are never degraded; a person stays accountable for everything published. For visiting agents: every page is open, structured data matches what people see, and no page carries hidden instructions for AI.", "", `* Page: ${data.site.url}/agents/ (Markdown: ${data.site.url}/agents/index.md)`, "", "## Apps", ""];
  for (const a of data.apps) {
    lines.push(`### ${a.name}`, "", a.answer, "", `* Pricing: ${a.pricing}`, `* Platforms: ${a.platforms}`, `* Best for: ${a.bestFor.join("; ")}`,
      `* Page: ${data.site.url}/apps/${a.slug}.html`, a.appStoreId ? `* App Store: https://apps.apple.com/app/id${a.appStoreId}` : "* App Store: coming soon", ...(a.playPackage ? [`* Google Play: ${playUrl(a)}`] : []), "");
  }
  if (data.services) {
    const s = data.services;
    lines.push("## Studio services", "", s.answer, "", ...s.offers.map(([n, d]) => `* ${n}: ${d}`), `* Page: ${s.url}`, "");
  }
  lines.push("## Starter kit", "", "Graysmith Labs is preparing an Expo starter kit for subscription and ad supported iPhone apps, taken from the code behind its App Store apps: a RevenueCat paywall with trial eligibility checks, AdMob with App Tracking Transparency and capped interstitials, PostHog analytics events, App Store screenshot automation with Guideline 2.3.7 checks, EAS build, submit and listings, guard hooks and Claude Code subagents. It is not for sale yet and has no price; there is a waitlist.", "", `* Page: ${data.site.url}/kit/`, "");
  lines.push("## Free tools", "", `* What holiday is it today: ${data.site.url}/holidays/ (verified daily observances, from the team behind CelebriDay)`, `* Hot tub chemical calculator: ${data.site.url}/hot-tub-calculator/ (exact doses in order for bromine or chlorine tubs, using the TubTender app's engine)`, `* White noise generator: ${data.site.url}/white-noise/ (white, pink or brown noise in the browser, from the team behind Drift)`, `* Sleep calculator: ${data.site.url}/sleep-calculator/ (bedtimes or wake up times in whole 90 minute sleep cycles, from the team behind Drift)`, `* Signature maker: ${data.site.url}/signature-maker/ (draw or type a signature and download a transparent PNG, nothing uploaded, from the team behind Penvelo)`, `* Affirmation of the day: ${data.site.url}/affirmations/ (a new confidence affirmation daily with a share card, from the team behind SayBright)`, `* Invoice generator: ${data.site.url}/invoice-generator/ (fill in your business, client and items and download a PDF invoice, no sign up, nothing uploaded, from the team behind Tallyhand)`, `* Invoice templates by trade: ${data.site.url}/invoice-generator/<trade>/ for lawn-care, cleaning, handyman, pet-sitting, detailing and tutoring (the same free generator prefilled with typical lines for lawn care, house cleaning, handyman, pet sitting, auto detailing, tutoring, plus how to bill each trade)`, `* Estimate generator: ${data.site.url}/estimate-generator/ (fill in your business, the client and each line of work with a valid until date and terms, and download a PDF estimate or quote, no sign up, nothing uploaded, from the team behind Tallyhand)`, `* Receipt generator: ${data.site.url}/receipt-generator/ (fill in who paid, what for, the date and the payment method, and download a PDF receipt marked paid with a zero balance, no sign up, nothing uploaded, from the team behind Tallyhand)`, `* Work order generator: ${data.site.url}/work-order-generator/ (fill in the customer, the job site and instructions, parts and labor and the scheduled date, and download a PDF work order with sign off lines for the customer and the technician, no sign up, nothing uploaded)`, `* Reaction time test: ${data.site.url}/reaction-time-test/ (five rounds, tap when the box turns green, average and best in milliseconds, from the team behind BlitzTap)`, `* Thanksgiving countdown: ${data.site.url}/days-until-thanksgiving/ (days, hours and minutes until US Thanksgiving, the dates for the next five years and every verified national day until then, from the team behind CelebriDay)`, `* Christmas countdown: ${data.site.url}/days-until-christmas/ (days, hours, minutes and sleeps until Christmas Day, its weekday for the next five years and every verified national day in December until then, from the team behind CelebriDay)`, `* New Year countdown: ${data.site.url}/days-until-new-year/ (days, hours, minutes and seconds until midnight on New Year's Day in your own time zone, its weekday for the next five years and every verified national day from December 26 to January 1, from the team behind CelebriDay)`, `* Valentine's Day countdown: ${data.site.url}/days-until-valentines-day/ (days, hours, minutes and seconds until February 14 in your own time zone, Galentine's Day, its weekday for the next five years and every verified national day in February until then, from the team behind CelebriDay)`, "", "## Guides", "");
  const guidesFile = path.join(site, "tools/guides/guides.json");
  if (fs.existsSync(guidesFile)) for (const g of JSON.parse(fs.readFileSync(guidesFile, "utf8")).guides) lines.push(`* [${g.h1}](${data.site.url}/guides/${g.slug}.html): ${g.description}`);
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
  write(file, html);
}
// Every app page on the site must be tracked, so a new app cannot skip this.
const known = new Set(data.apps.map((a) => a.slug));
for (const f of fs.readdirSync(path.join(site, "apps"))) {
  const m = f.match(/^([a-z0-9]+)\.html$/);
  if (m && /http-equiv="refresh"/.test(fs.readFileSync(path.join(site, "apps", f), "utf8"))) continue; // moved page stub (old app page address kept while a shipped build links to it)
  if (m && !known.has(m[1])) problems.push(`apps/${f} has no entry in tools/ai/products.json`);
}
// The studio services page: title, description, FAQ and JSON LD from products.json "services".
if (data.services) {
  const s = data.services;
  const file = path.join(site, "services", "index.html");
  if (!fs.existsSync(file)) problems.push("services/index.html is missing");
  else {
    if (s.description.length > 160) problems.push(`services: description is ${s.description.length} characters (max 160)`);
    let html = fs.readFileSync(file, "utf8");
    html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(s.title)}</title>`);
    html = setMeta(html, "name", "description", s.description);
    html = setMeta(html, "property", "og:title", s.title);
    const items = s.faq.map(([q, a]) => `        <details>\n          <summary>${esc(q)}</summary>\n          <p>${esc(a)}</p>\n        </details>`).join("\n");
    html = between(html, "faq", items, "      </div>\n    </div>\n  </section>\n\n  <section id=\"contact\">");
    const graph = [{
      "@type": "ProfessionalService",
      "@id": `${data.site.url}/#studio`,
      name: data.site.name,
      legalName: "Graysmith Labs LLC",
      url: s.url,
      email: data.site.contact,
      description: s.answer,
      address: { "@type": "PostalAddress", addressLocality: "Centennial", addressRegion: "CO", addressCountry: "US" },
      areaServed: "Worldwide",
      sameAs: ["https://apps.apple.com/us/developer/graysmith-labs-llc/id1871756911"],
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Studio services",
        itemListElement: s.offers.map(([n, d]) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: n, description: d } })),
      },
    }, {
      "@type": "FAQPage",
      "@id": `${s.url}#faq`,
      mainEntity: s.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    }];
    html = between(html, "jsonld", `<script type="application/ld+json">\n${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 2)}\n</script>`, "</head>");
    write(file, html);
  }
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
write(path.join(site, "llms.txt"), llmsTxt());

for (const p of problems) console.error(`problem: ${p}`);
console.log(changed.length ? `${check ? "would change" : "changed"}: ${changed.join(", ")}` : "up to date");
if (problems.length || (check && changed.length)) process.exit(1);

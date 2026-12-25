// Builds the how to guides at /guides/ from tools/guides/guides.json.
// node tools/guides/build.mjs            writes guides/*.html and updates sitemap.xml
// node tools/guides/build.mjs --check    exits 1 when a page is stale
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tagHtml } from '../links/tag.mjs';
import { stampFile, stripLastmod } from '../sitemap/lastmod.mjs';
import { dayLinked } from '../holidays/linkable.mjs';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = 'https://graysmithlabs.com';
const data = JSON.parse(fs.readFileSync(path.join(site, 'tools/guides/guides.json'), 'utf8'));
const facts = JSON.parse(fs.readFileSync(path.join(site, 'tools/ai/products.json'), 'utf8'));
const check = process.argv.includes('--check');

// Header and footer come from an app page so the guides never drift from the site
const shell = fs.readFileSync(path.join(site, 'apps/penvelo.html'), 'utf8');
const header = shell
  .slice(shell.indexOf('<header class="site-head">'), shell.indexOf('</header>') + 9)
  .replace(' aria-current="page"', '');
const footer = shell.slice(shell.indexOf('<footer class="site-foot">'), shell.indexOf('</footer>') + 9);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Prose may carry a few trusted inline links from guides.json
const html = (s) => String(s);
const strip = (s) => String(s).replace(/<[^>]+>/g, '');

function head({ title, description, url, image, extra = '' }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#f4f1ea" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131513" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Graysmith Labs">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@GraysmithLabs">
<meta name="twitter:image" content="${image}">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400&family=Spline+Sans:wght@400;500;600&family=Spline+Sans+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../styles.css">
<script src="../main.js" defer></script>
${extra}</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${header}
<main id="main">
`;
}

function section(s) {
  let out = `    <section class="guide-sec">\n      <h2>${esc(s.h2)}</h2>\n`;
  if (s.intro) out += `      <p>${html(s.intro)}</p>\n`;
  for (const p of s.paras ?? []) out += `      <p>${html(p)}</p>\n`;
  if (s.steps) out += `      <ol class="guide-steps">\n${s.steps.map((x) => `        <li>${html(x)}</li>`).join('\n')}\n      </ol>\n`;
  if (s.list) out += `      <ul class="guide-list">\n${s.list.map((x) => `        <li>${html(x)}</li>`).join('\n')}\n      </ul>\n`;
  if (s.table) {
    out += `      <div class="guide-table"><table>\n        <thead><tr>${s.table.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>\n        <tbody>\n`;
    out += s.table.rows.map((r) => `          <tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('\n');
    out += `\n        </tbody>\n      </table></div>\n`;
  }
  if (s.note) out += `      <p class="guide-note">${html(s.note)}</p>\n`;
  if (s.after) out += `      <p>${html(s.after)}</p>\n`;
  return out + `    </section>\n`;
}

function guidePage(g) {
  const app = facts.apps.find((a) => a.slug === g.app);
  if (!app) throw new Error(`${g.slug}: no facts for app ${g.app}`);
  const url = `${BASE}/guides/${g.slug}.html`;
  // Keep the cache stamp the app page uses for its own art (set by tools/app-assets/build.py)
  const appPage = fs.readFileSync(path.join(site, `apps/${app.slug}.html`), 'utf8');
  const stamp = (file) => appPage.match(new RegExp(`assets/apps/${app.slug}/${file.replace('.', '\\.')}(\\?v=[\\w.]+)`))?.[1] ?? '';
  const image = `${BASE}/assets/apps/${app.slug}/og.jpg${stamp('og.jpg')}`;
  // g.ppid opens the app's custom product page for the guide's keyword (HQ data/cpp)
  const store = `https://apps.apple.com/us/app/id${app.appStoreId}?ct=guide-${g.slug}${g.ppid ? `&amp;ppid=${g.ppid}` : ''}&amp;mt=8`;
  const play = app.playPackage ? `\n          <a class="btn ghost" href="https://play.google.com/store/apps/details?id=${app.playPackage}" rel="noopener">Get it on Google Play</a>` : '';
  for (const [k, max] of [['title', 60], ['description', 155]]) {
    if (g[k].length > max) throw new Error(`${g.slug}: ${k} is ${g[k].length} characters, limit ${max}`);
  }
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': `${url}#article`,
        headline: g.h1,
        description: strip(g.answer),
        url,
        image,
        dateModified: g.updated,
        author: { '@type': 'Organization', name: 'Graysmith Labs', url: `${BASE}/about.html` },
        publisher: { '@type': 'Organization', name: 'Graysmith Labs', url: BASE },
        about: { '@id': `${BASE}/apps/${app.slug}.html#app` },
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: g.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Guides', item: `${BASE}/guides/` },
          { '@type': 'ListItem', position: 2, name: g.h1, item: url },
        ],
      },
    ],
  };
  // A guide for an app still in App Review sets cta, so it never offers a download that does not exist yet
  const banner = g.cta ? '' : `<meta name="apple-itunes-app" content="app-id=${app.appStoreId}">\n`;
  const extra = `${banner}<script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n</script>\n`;
  // holdLinksFrom: guides with an open experiment row stay as they are until it is read (HQ experiments.md)
  const others = data.guides.filter((o) => o.slug !== g.slug && o.app === g.app && !o.holdLinksFrom?.includes(g.slug));
  return (
    head({ title: g.title, description: g.description, url, image, extra }) +
    `  <article class="wrap guide">
    <p class="crumbs"><a href="./">Guides</a> &nbsp;/&nbsp; ${esc(app.name)}</p>
    <h1>${esc(g.h1)}</h1>
    <p class="guide-answer">${html(g.answer)}</p>
    <p class="guide-meta">Updated ${new Date(g.updated + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} by <a href="../about.html">Graysmith Labs</a></p>
    <div class="guide-art">${spot(g)}</div>
${g.sections.map(section).join('')}
    <aside class="guide-app">
      <img src="../assets/apps/${app.slug}/icon.png${stamp('icon.png')}" alt="${esc(app.name)} app icon" width="64" height="64">
      <div>
        <h2>${esc(app.name)}</h2>
        <p>${esc(app.answer)}</p>
        <p class="guide-note">${esc(app.pricing)}</p>
        <div class="btn-row">
          ${g.cta ? `<a class="btn" href="${g.cta.href}">${esc(g.cta.label)}</a>` : `<a class="btn" href="${store}" rel="noopener">Download on the App Store</a>${play}`}
          <a class="btn ghost" href="../apps/${app.slug}.html">About ${esc(app.name)}</a>
        </div>
      </div>
    </aside>

    <section class="guide-sec" id="faq">
      <h2>Questions</h2>
      <div class="faq-list">
${g.faq.map(([q, a]) => `        <details>\n          <summary>${esc(q)}</summary>\n          <p>${html(a)}</p>\n        </details>`).join('\n')}
      </div>
    </section>
${others.length ? `\n    <section class="guide-sec">\n      <h2>More guides</h2>\n      <ul class="guide-list">\n${others.map((o) => `        <li><a href="${o.slug}.html">${esc(o.h1)}</a></li>`).join('\n')}\n      </ul>\n    </section>\n` : ''}  </article>
</main>
${footer}
</body>
</html>
`
  );
}

const SPOT = {"drift": "noise", "celebriday": "calendar", "penvelo": "signature", "blitztap": "reaction", "saybright": "affirmation", "tubtender": "hottub", "tallyhand": "invoice"};
const TINT = {"drift": "#dbe6f8", "celebriday": "#fde1d6", "penvelo": "#e5e5fb", "blitztap": "#fdf0c4", "saybright": "#ffe6cf", "tubtender": "#d5eeec", "tallyhand": "#dff0e4"};
const spot = (g) => `<span class="tc-art" style="--tint:${TINT[g.app]}"><img src="../assets/art/spots/${g.art ?? SPOT[g.app]}.svg" alt="" width="320" height="200"></span>`;

// The index is grouped by subject, most guides first: one wide lead guide, then compact rows.
// Never one long grid of equal cards (HQ docs/design/slop.md tells 1 and 2; 23,000 px tall on a phone before Dec 24 2026).
const GROUP_NAMES = { tubtender: 'Hot tub care', penvelo: 'Signing and forms', saybright: 'Affirmations', drift: 'Sleep and sound', celebriday: 'Holidays and national days', tallyhand: 'Invoices and getting paid', blitztap: 'Reaction time' };
const GROUPS = Object.entries(GROUP_NAMES).filter(([app]) => data.guides.some((g) => g.app === app));
for (const g of data.guides) if (!GROUP_NAMES[g.app]) throw new Error(`guides index: no subject name for app ${g.app}`);

function indexPage() {
  const url = `${BASE}/guides/`;
  const title = 'How To Guides: Sleep, Hot Tubs, PDFs, Invoices and More';
  const description = 'Free how to guides on hot tub care, signing PDFs, affirmations, sleep sounds, weird holidays, invoices and reaction time, from Graysmith Labs.';
  const listed = GROUPS.flatMap(([app]) => data.guides.filter((g) => g.app === app));
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    description,
    url,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: listed.length,
      itemListElement: listed.map((g, i) => ({ '@type': 'ListItem', position: i + 1, name: g.h1, url: `${url}${g.slug}.html` })),
    },
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Graysmith Labs', item: `${BASE}/` },
      { '@type': 'ListItem', position: 2, name: 'Guides', item: url },
    ],
  };
  const extra = [ld, crumbs].map((o) => `<script type="application/ld+json">\n${JSON.stringify(o, null, 2)}\n</script>\n`).join('');
  return (
    head({ title, description, url, image: `${BASE}/assets/og.jpg`, extra }) +
    `  <div class="wrap guide">
    <h1>Guides</h1>
    <p class="guide-answer">Short how to guides for everyday tasks on your phone. Each one shows the free built in way first, then where one of our apps saves time.</p>
    <nav class="gi-jump" aria-label="Subjects">${GROUPS.map(([app, name]) => `<a href="#${app}">${name}</a>`).join('')}</nav>
${GROUPS.map(([app, name]) => {
  const list = data.guides.filter((g) => g.app === app);
  const fact = facts.apps.find((a) => a.slug === app);
  const row = (g) => `<a href="${g.slug}.html">${spot(g)}<b>${esc(g.h1)}</b><span>${esc(g.description)}</span></a>`;
  return `    <section class="gi-group" id="${app}">
      <div class="gi-head"><h2>${name}</h2><p>${list.length} guides. The app for this is <a href="../apps/${app}.html">${esc(fact.name)}</a>.</p></div>
      <div class="gi-lead">${row(list[0])}</div>
      <ul class="gi-rows">
${list.slice(1).map((g) => `        <li>${row(g)}</li>`).join('\n')}
      </ul>
    </section>`;
}).join('\n')}
  </div>
</main>
${footer}
</body>
</html>
`
  );
}

const pages = new Map([['guides/index.html', indexPage()]]);
for (const g of data.guides) pages.set(`guides/${g.slug}.html`, guidePage(g));

// Sitemap: one line per guide, kept between markers
const sitemapPath = path.join(site, 'sitemap.xml');
let sitemap = fs.readFileSync(sitemapPath, 'utf8');
const block =
  '  <!-- guides -->\n' +
  [`${BASE}/guides/`, ...data.guides.map((g) => `${BASE}/guides/${g.slug}.html`)].map((u) => `  <url><loc>${u}</loc></url>`).join('\n') +
  '\n  <!-- /guides -->\n';
sitemap = sitemap.includes('<!-- guides -->')
  ? sitemap.replace(/  <!-- guides -->[\s\S]*?<!-- \/guides -->\n/, block)
  : sitemap.replace('</urlset>', block + '</urlset>');
pages.set('sitemap.xml', sitemap);

let stale = 0;
for (const [rel, raw] of pages) {
  const content = rel.endsWith('.html') ? tagHtml(raw, rel) : raw;
  const file = path.join(site, rel);
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  // stampFile below owns lastmod, so the sitemap compares without it
  if (rel === 'sitemap.xml' ? stripLastmod(current) === stripLastmod(content) : current === content) continue;
  stale++;
  if (check) console.log(`stale: ${rel}`);
  else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    console.log(`wrote ${rel}`);
  }
}
if (!check) stampFile(site); // lastmod from each page's git date (tools/sitemap/lastmod.mjs)
// Item 109 (Dec 21 2026): a guide never links a noindexed holiday day page (AdSense
// Low value content). Link the month page instead until that day has its 300 word story.
const thin = [];
for (const [rel, raw] of pages) {
  if (!rel.endsWith('.html')) continue;
  for (const [, f] of raw.matchAll(/href="[^"]*holidays\/([a-z]+-\d+\.html)"/g)) if (!dayLinked(site, f)) thin.push(`${rel} -> ${f}`);
}
if (thin.length) { console.error(`guides: ${thin.length} links to noindexed day pages: ${thin.slice(0, 5).join(', ')}`); process.exit(1); }
if (check && stale) process.exit(1);

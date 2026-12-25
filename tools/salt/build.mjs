#!/usr/bin/env node
// Builds /hot-tub-salt-calculator/index.html. Header, footer and styles come from the hot tub
// calculator page so the two never drift. Run: node tools/salt/build.mjs && node tools/links/tag.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = fs.readFileSync(path.join(site, 'hot-tub-calculator/index.html'), 'utf8');
const header = src.slice(src.indexOf('<a class="skip"'), src.indexOf('<main id="main">'));
const footer = src.slice(src.indexOf('<footer class="site-foot">'), src.indexOf('</footer>') + 9);
const aside = src.slice(src.indexOf('<aside class="guide-app">'), src.indexOf('</aside>') + 8)
  .replace('ct=hot-tub-calculator', 'ct=hot-tub-salt-calculator').replace(/ id="htc-store"/, '');
const URL = 'https://graysmithlabs.com/hot-tub-salt-calculator/';
const TITLE = 'Hot Tub Salt Calculator: How Much Salt to Add';
const DESC = 'Free hot tub salt calculator. Enter tub size, your salt reading and your system to get the grams to add or the water to drain, with ranges by maker.';
const ANSWER = 'To raise salt in a hot tub, add ppm needed x liters / 1000 grams of salt: a 380 liter tub going from 0 to about 1,737 ppm takes 660 grams. Enter your tub size, your current salt reading and your system below to get the amount to add, or the water to drain if the reading is too high.';
const faq = [
  ['How much salt do I add to a hot tub?', 'Grams of salt = ppm to add x liters / 1000, divided by the salt purity. A 380 liter tub going from 0 to about 1,737 ppm takes 660 grams, which is one maker\'s own dose. Your system\'s target is in the table above, and your owner\'s manual wins over any calculator.'],
  ['How do I lower the salt level in a hot tub?', 'Salt only leaves with water, so drain part of the tub and refill with fresh water. The calculator gives the fraction: drain 1 minus target over reading. A tub reading 2,500 ppm with a 1,750 ppm target needs about 30 percent of the water replaced. Retest after the jets have run for a while.'],
  ['What salt level should a saltwater hot tub have?', 'It depends on the system. The makers\' manuals give 1,500 to 2,000 ppm for FreshWater, 750 to 1,500 ppm for ACE, 1,400 to 1,500 ppm sodium bromide for Gecko in.clear and 2,000 to 3,000 ppm for a typical drop in kit. Check your own manual.'],
  ['Is salt the same as sodium bromide?', 'No. Most systems use sodium chloride, ordinary salt, and the cell makes chlorine. Gecko in.clear uses sodium bromide and makes bromine. Never swap one for the other.'],
  ['Why is my salt hot tub not making chlorine?', 'Check that the salt reading is inside your maker\'s range, then clean or inspect the cell on the schedule in your manual. A cell that is dirty or worn can read low output with plenty of salt. Stabilizer from dichlor can also hold the chlorine reading at zero, so some makers point to unstabilized liquid chlorine instead.'],
  ['Does a salt hot tub still need testing?', 'Yes. Salt is a way of making chlorine or bromine, so you still test chlorine or bromine, pH and alkalinity and keep the soak safe. TubTender logs chlorine, bromine, pH and alkalinity.'],
];
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ld = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [['Graysmith Labs', '/'], ['Hot tub chemical calculator', '/hot-tub-calculator/'], ['Salt calculator', '/hot-tub-salt-calculator/']]
        .map(([name, at], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `https://graysmithlabs.com${at}` })),
    },
    { '@type': 'WebApplication', '@id': URL + '#tool', name: 'Hot tub salt calculator', url: URL, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any (web browser)', browserRequirements: 'Requires JavaScript', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, description: 'Calculates the grams of salt to add to a hot tub, or the water to drain, from tub size, the current salt reading and the salt system, using the ranges in the makers\' owner\'s manuals.', publisher: { '@type': 'Organization', name: 'Graysmith Labs', url: 'https://graysmithlabs.com' }, isRelatedTo: { '@id': 'https://graysmithlabs.com/apps/tubtender.html#app' } },
    { '@type': 'FAQPage', '@id': URL + '#faq', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ],
};
const head = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${TITLE}</title>
<meta name="description" content="${esc(DESC)}">
<link rel="canonical" href="${URL}">
<meta name="theme-color" content="#f4f1ea" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131513" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Graysmith Labs">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${esc(DESC)}">
<meta property="og:url" content="${URL}">
<meta property="og:image" content="https://graysmithlabs.com/assets/apps/tubtender/og.jpg?v=1.3.2.1216">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@GraysmithLabs">
<meta name="twitter:image" content="https://graysmithlabs.com/assets/apps/tubtender/og.jpg?v=1.3.2.1216">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400&family=Spline+Sans:wght@400;500;600&family=Spline+Sans+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../styles.css">
<script src="../main.js" defer></script>
<meta name="apple-itunes-app" content="app-id=6820791512">
<script type="application/ld+json">
${JSON.stringify(ld, null, 2)}
</script>
</head>
<body>
`;
const manuals = [
  ['FreshWater owner\'s manual (Hot Spring)', 'https://www.hotspring.com/wp-content/uploads/2020/03/hot-spring-fresh-water-salt-system-owners-manual.pdf'],
  ['ACE salt water sanitizing system manual', 'https://cdn.shopify.com/s/files/1/0175/8776/files/ACE-Salt-Water-Sanitizing-System-Owners-Manual.pdf'],
  ['Gecko in.clear guide (reseller copy)', 'https://www.poolsupplyunlimited.com/Products/Manuals/151939_201525162521.pdf'],
  ['KT1012 saltwater kit quick start guide', 'https://cdn.shopify.com/s/files/1/0610/4370/3865/files/KT1012-Saltwater-Spa-Supplies-Kit-Quick-Start-Guide.pdf'],
];
const body = `<main id="main">
  <div class="wrap guide htc">
    <img class="tool-art" src="../assets/art/spots/hottub.svg" alt="" width="320" height="200" style="background:#d5eeec">
    <p class="crumbs"><a href="../apps/tubtender.html">TubTender</a> &nbsp;/&nbsp; <a href="../hot-tub-calculator/">Hot tub calculator</a> &nbsp;/&nbsp; Salt</p>
    <h1>Hot tub salt calculator</h1>
    <p class="guide-answer">${ANSWER}</p>

    <form class="htc-form" id="salt-form" novalidate>
      <fieldset class="htc-box">
        <legend>Your tub and system</legend>
        <div class="htc-grid">
          <label class="htc-field">Tub size
            <input type="number" id="salt-vol" inputmode="decimal" min="50" max="6000" step="any" value="380" required>
          </label>
          <label class="htc-field">Unit
            <select id="salt-unit"><option value="L">Liters</option><option value="gal">US gallons</option></select>
          </label>
          <label class="htc-field htc-wide">Salt system
            <select id="salt-system"></select>
            <small id="salt-sysnote"></small>
          </label>
          <label class="htc-field">Salt reading now (ppm)
            <input type="number" id="salt-now" inputmode="numeric" min="0" max="10000" step="50" value="0" required>
            <small>From a salt test strip or a digital salt tester. A fresh fill reads near 0.</small>
          </label>
          <label class="htc-field">Salt purity (percent)
            <input type="number" id="salt-purity" inputmode="decimal" min="50" max="100" step="0.1" value="100">
            <small>Use the label if it is below 100.</small>
          </label>
        </div>
      </fieldset>
      <button class="btn htc-go" type="submit">Get my salt amount</button>
    </form>
    <section class="htc-result" id="salt-result" aria-live="polite" hidden></section>
    <noscript><p class="guide-note">The calculator needs JavaScript turned on.</p></noscript>
    <p class="guide-note">Your owner's manual wins. These are the ranges printed in the makers' manuals; if yours says something different, follow yours. Add salt a little at a time with the pump running and retest before adding more.</p>

    <section class="guide-sec">
      <h2>Salt ranges by system</h2>
      <div class="guide-table">
        <table>
          <thead><tr><th scope="col">System</th><th scope="col">Salt</th><th scope="col">Makes</th><th scope="col">Range (target)</th></tr></thead>
          <tbody>
            <tr><th scope="row">FreshWater (Hot Spring, Caldera)</th><td>Sodium chloride</td><td>Chlorine</td><td>1,500 to 2,000 ppm (1,750)</td></tr>
            <tr><th scope="row">ACE (older Hot Spring)</th><td>Sodium chloride</td><td>Chlorine</td><td>750 to 1,500 ppm (1,000)</td></tr>
            <tr><th scope="row">Gecko in.clear</th><td>Sodium bromide</td><td>Bromine</td><td>1,400 to 1,500 ppm (1,440)</td></tr>
            <tr><th scope="row">Drop in kit (KT1012)</th><td>Sodium chloride</td><td>Chlorine</td><td>2,000 to 3,000 ppm</td></tr>
          </tbody>
        </table>
      </div>
      <p>Sodium chloride is ordinary salt. Sodium bromide is a different compound and only for systems that ask for it, such as Gecko in.clear. Never use one in place of the other. Gecko also asks you to keep total dissolved solids between 1,600 and 1,900 ppm.</p>
    </section>

    <section class="guide-sec">
      <h2>Salt level too high</h2>
      <p>Salt is not used up. It leaves only with water: splash out, draining and dilution. So a high reading is fixed by draining some water and refilling with fresh water, which is what the calculator works out. A reading below the range with no water change is more often a cell or test problem than lost salt.</p>
    </section>

    <section class="guide-sec">
      <h2>Low chlorine or bromine output</h2>
      <ol class="guide-steps">
        <li><strong>Check the salt reading</strong> against your maker's range above. Too low and the cell cannot make enough.</li>
        <li><strong>Clean or inspect the cell</strong> on your manual's schedule. FreshWater lists a cartridge about every 4 months, ACE cleaning about every 3 months and the KT1012 an inspection every 3 months.</li>
        <li><strong>Watch stabilizer from dichlor.</strong> The FreshWater manual says it can hold the chlorine reading at zero and points to unstabilized liquid chlorine as the backup.</li>
        <li><strong>Check phosphates and calcium.</strong> FreshWater says phosphates above 300 ppb can cut output, and Hot Spring caps calcium at 75 ppm for FreshWater and ACE, lower than the usual 150 or more for other tubs.</li>
        <li><strong>Test the water.</strong> Salt makes chlorine or bromine, so the reading that decides if the tub is safe is still chlorine or bromine, with pH and alkalinity in range. See <a href="../guides/how-often-to-test-hot-tub-water.html">how often to test hot tub water</a> and the <a href="../hot-tub-calculator/">hot tub chemical calculator</a>.</li>
      </ol>
    </section>

    <section class="guide-sec">
      <h2>Read the maker's manual</h2>
      <ul class="guide-list">
${manuals.map(([n, u]) => `        <li><a href="${u}" rel="noopener">${n}</a></li>`).join('\n')}
      </ul>
      <p>Related guides: <a href="../guides/bromine-vs-chlorine-hot-tub.html">bromine vs chlorine</a>, <a href="../guides/how-much-chlorine-to-add-to-hot-tub.html">how much chlorine to add</a>, <a href="../guides/hot-tub-log-sheet.html">hot tub log sheet</a>.</p>
    </section>

    ${aside.replace('The same engine in your pocket', 'Log the readings that matter')}

    <section class="guide-sec" id="faq">
      <h2>Questions</h2>
      <div class="faq-list">
${faq.map(([q, a]) => `        <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
      </div>
    </section>
  </div>
<script src="salt.js"></script>
<script src="page.js"></script>
</main>
`;
fs.writeFileSync(path.join(site, 'hot-tub-salt-calculator/index.html'), head + header + body + footer + '\n</body>\n</html>\n');
console.log('wrote hot-tub-salt-calculator/index.html');

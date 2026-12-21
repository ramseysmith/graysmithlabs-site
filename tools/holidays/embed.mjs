// The free holiday widget and JSON feed (HQ Backlog, Dive Dec 21, items 7 and 13).
// tools/holidays/build.mjs calls writeEmbed() every morning. It writes:
//   holidays/api/YYYY-MM-DD.json   one file per date, yesterday to 400 days ahead
//   holidays/api/today.json        the same shape for today's date in Denver
//   holidays/api/openapi.json      the feed described for tools
//   holidays/widget.js             the script version of the widget
//   holidays/embed.html            the iframe version (noindex, no ads)
//   holidays/widget.html           the page with the snippets, the feed and the terms
// The widget asks for the visitor's own date, so a page that embeds it never shows yesterday.
// Its credit link is nofollow on purpose: Google's link spam policy names links spread by widgets.
import fs from "node:fs";
import path from "node:path";

const ORIGIN = "https://graysmithlabs.com";
export const WIDGET_PAGE = `${ORIGIN}/holidays/widget.html`;
export const DAYS_AHEAD = 400;
const DAY = 864e5;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// ctx: { data, resolveRule, isIndexed, artOf, storyOf, show, slug, monthSlug, label }
export function feedDay(ctx, date) {
  const [y, m, d] = date.split("-").map(Number);
  const fixed = ctx.data.fixed.find((e) => e.month === m && e.day === d)?.holidays ?? [];
  const moving = ctx.data.moving.filter((h) => { const at = ctx.resolveRule(h.rule, y); return at && iso(at) === date; });
  const all = [...moving, ...fixed];
  // The one with a story leads, the same pick as the home page card.
  const lead = all.find((h) => ctx.storyOf(h, m, d)) ?? all[0];
  const list = lead ? [lead, ...all.filter((h) => h !== lead)] : [];
  const url = ctx.isIndexed(ctx.data, m, d) ? `${ORIGIN}/holidays/${ctx.slug(m, d)}.html` : `${ORIGIN}/holidays/${ctx.monthSlug(m)}.html#d${m}-${d}`;
  return {
    date,
    weekday: WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()],
    label: ctx.label(m, d),
    url,
    holidays: list.map((h) => {
      const art = ctx.artOf(h, m, d);
      return { name: ctx.show(h.name), description: h.description, category: h.category, emoji: h.emoji, image: art ? `${ORIGIN}/assets/holidays/${art}.svg` : null };
    }),
    credit: { text: "CelebriDay by Graysmith Labs", url: `${ORIGIN}/holidays/` },
  };
}

const OPENAPI = {
  openapi: "3.1.0",
  info: {
    title: "National days and holidays feed",
    version: "1.0.0",
    description: "Free static JSON files, one per date, with the national days and holidays on that date. No key and no sign up. Please credit CelebriDay by Graysmith Labs with a link.",
    contact: { name: "Graysmith Labs", url: `${ORIGIN}/about.html` },
  },
  servers: [{ url: `${ORIGIN}/holidays/api` }],
  paths: {
    "/today.json": { get: { operationId: "getToday", summary: "Today's holidays, for the date in Denver, Colorado", responses: { 200: { description: "One day", content: { "application/json": { schema: { $ref: "#/components/schemas/Day" } } } } } } },
    "/{date}.json": {
      get: {
        operationId: "getDay",
        summary: "Holidays on one date, from yesterday to 400 days ahead",
        parameters: [{ name: "date", in: "path", required: true, schema: { type: "string", format: "date" }, example: "2027-03-14" }],
        responses: { 200: { description: "One day", content: { "application/json": { schema: { $ref: "#/components/schemas/Day" } } } }, 404: { description: "The date is outside the window" } },
      },
    },
  },
  components: {
    schemas: {
      Day: {
        type: "object",
        required: ["date", "weekday", "label", "url", "holidays", "credit"],
        properties: {
          date: { type: "string", format: "date" },
          weekday: { type: "string" },
          label: { type: "string", description: "Month and day in words" },
          url: { type: "string", format: "uri", description: "The page about this day" },
          holidays: { type: "array", description: "The main holiday first. Empty when no date could be verified.", items: { $ref: "#/components/schemas/Holiday" } },
          credit: { type: "object", required: ["text", "url"], properties: { text: { type: "string" }, url: { type: "string", format: "uri" } } },
        },
      },
      Holiday: {
        type: "object",
        required: ["name", "description", "category", "emoji", "image"],
        properties: { name: { type: "string" }, description: { type: "string" }, category: { type: "string" }, emoji: { type: "string" }, image: { type: ["string", "null"], format: "uri", description: "A drawing of the day, SVG, two wide by one high" } },
      },
    },
  },
};

// Plain ES5 style with no dependencies: it runs on other people's sites. Feed text only ever
// enters the page through textContent, and a shadow root keeps the host's styles out.
const WIDGET_JS = `/* Today's holiday widget, free from https://graysmithlabs.com/holidays/widget.html */
(function () {
  var me = document.currentScript;
  if (!me || !me.parentNode) return;
  var base = "${ORIGIN}/holidays/";
  var dark = me.getAttribute("data-theme") === "dark";
  var host = document.createElement("div");
  me.parentNode.insertBefore(host, me);
  var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function link(cls, href, text) {
    var a = el("a", cls, text);
    a.href = href;
    a.target = "_blank";
    a.rel = "nofollow noopener";
    return a;
  }
  var css = el("style");
  css.textContent =
    ":host{display:block;max-width:600px}*{box-sizing:border-box;margin:0}" +
    ".c{container-type:inline-size;font:15px/1.45 -apple-system,'Segoe UI',system-ui,sans-serif;color:" + (dark ? "#ece8df" : "#15171a") + "}" +
    ".b{border:1px solid " + (dark ? "#2d312d" : "#d8d3c8") + ";border-radius:16px;overflow:hidden;background:" + (dark ? "#1b1e1b" : "#fbf9f4") + "}" +
    ".i{display:block;width:100%;aspect-ratio:2/1;object-fit:contain;background:" + (dark ? "#2a302b" : "#ece6d8") + "}" +
    ".t{padding:14px 16px 12px;min-width:0}.d{font-size:13px;color:" + (dark ? "#aaa59b" : "#625e57") + "}" +
    ".n{display:block;margin:2px 0 6px;font:600 21px/1.2 Georgia,serif;color:inherit;text-decoration:none}.n:hover,.n:focus{text-decoration:underline}" +
    ".k{display:inline-block;margin-top:10px;font-size:12px;color:" + (dark ? "#8fb398" : "#3b5641") + "}" +
    "@container (min-width:460px){.b{display:flex;align-items:stretch}.i{width:44%;aspect-ratio:auto}.t{flex:1}}";
  root.appendChild(css);
  function draw(day) {
    var h = day.holidays[0];
    if (!h) throw new Error("no holiday");
    var c = el("div", "c"), b = el("div", "b"), t = el("div", "t");
    if (h.image) {
      var i = el("img", "i");
      i.alt = "";
      i.width = 400;
      i.height = 200;
      i.src = h.image;
      b.appendChild(i);
    }
    t.appendChild(el("p", "d", day.weekday + ", " + day.label));
    t.appendChild(link("n", day.url, h.name));
    t.appendChild(el("p", "", h.description));
    t.appendChild(link("k", day.credit.url, day.credit.text));
    b.appendChild(t);
    c.appendChild(b);
    root.appendChild(c);
  }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  var now = new Date();
  fetch(base + "api/" + now.getFullYear() + "-" + two(now.getMonth() + 1) + "-" + two(now.getDate()) + ".json")
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(draw)
    .catch(function () { root.appendChild(link("", base, "See today's holiday")); });
})();
`;

const embedHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>Today's holiday</title>
<style>body{margin:0}</style>
</head>
<body>
<script src="widget.js"></script>
</body>
</html>
`;

export const SCRIPT_SNIPPET = `<script async src="${ORIGIN}/holidays/widget.js"></script>`;
export const IFRAME_SNIPPET = `<iframe src="${ORIGIN}/holidays/embed.html" title="Today's holiday" width="320" height="450" style="border:0" loading="lazy"></iframe>`;

const FAQ = [
  ["Is the holiday widget free?", "Yes, on any site, including a business site. There is no account, no key and no ad in it. Please keep the small credit line."],
  ["Does it update by itself?", "Yes. It shows the holiday for each visitor's own date, so it changes at midnight where they are and you never edit it again."],
  ["Does the widget track my visitors?", "It sets no cookies and runs no analytics. The visitor's browser loads three small files from graysmithlabs.com, which is hosted on GitHub Pages, so GitHub sees the request the way any web host does."],
  ["Can I use it on a school or classroom site?", "Yes. Google Sites takes the iframe version: choose Insert, Embed, Embed code, and paste it. The days are written for a general audience, food days and awareness days included, so look a week ahead if you teach young children."],
  ["Does it work in WordPress and Squarespace?", "Yes. In WordPress add a Custom HTML block, in Squarespace add a Code block, and paste either version. If your plan blocks scripts, use the iframe."],
  ["Where do the dates come from?", "The same list as our holiday pages. A day is published only after its date was checked at a source we can name, and moving days such as Thanksgiving are worked out for each year."],
];

function page(ctx, today, sample) {
  const { esc, shell, byline } = ctx;
  const title = "Free Holiday Widget and National Day API (JSON)";
  const description = "Put today's national day on your website with one line of code, or read the free JSON feed: one file per date, 400 days ahead, no key and no sign up.";
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebAPI", name: "National days and holidays feed", url: WIDGET_PAGE, documentation: WIDGET_PAGE, description: OPENAPI.info.description, isAccessibleForFree: true, provider: { "@type": "Organization", name: "Graysmith Labs", url: `${ORIGIN}/` } },
    { "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ] };
  const code = (id, text) => `    <div class="hd-code"><pre id="${id}" tabindex="0"><code>${esc(text)}</code></pre><button class="btn sm" type="button" data-copy="${id}">Copy</button></div>`;
  const body = `  <div class="wrap hd">
    <p class="crumbs"><a href="./">Holidays</a> &nbsp;/&nbsp; Widget and feed</p>
    <h1>Today's holiday on your website, free</h1>
    <p class="lede">Paste one line and your page shows the national day, a drawing and a sentence about it. It changes by itself every day. For developers, the same days come as a plain JSON feed.</p>
    ${byline}
    <h2 class="hd-h2">What it looks like</h2>
    <p>This is the real widget, showing the holiday for your date.</p>
    <div class="hd-widget"><script async src="widget.js"></script></div>
    <h2 class="hd-h2">Add it to your site</h2>
    <p>Script version. It fits the width it is given, from a 300 pixel sidebar to a full column.</p>
${code("snip-script", SCRIPT_SNIPPET)}
    <p>On a dark page, add <code>data-theme="dark"</code> to the script tag.</p>
    <p>Iframe version, for Google Sites and any builder that blocks scripts.</p>
${code("snip-iframe", IFRAME_SNIPPET)}
    <h2 class="hd-h2" id="feed">The JSON feed</h2>
    <p>One file per date, from yesterday to ${DAYS_AHEAD} days ahead, open to any origin and rebuilt every morning. Ask for the date you want:</p>
${code("snip-url", `${ORIGIN}/holidays/api/${today}.json`)}
    <p>There is also <a href="api/today.json">today.json</a>, which follows the date in Denver, Colorado. If your readers are elsewhere, use the dated file. A tool can read the <a href="api/openapi.json">OpenAPI description</a>.</p>
${code("snip-js", `const date = new Date().toLocaleDateString("en-CA"); // 2027-03-14\nconst day = await fetch(\`${ORIGIN}/holidays/api/\${date}.json\`).then((r) => r.json());\nconsole.log(day.holidays[0].name);`)}
    <p>A day looks like this. The main holiday comes first.</p>
    <div class="hd-code"><pre tabindex="0"><code>${esc(JSON.stringify(sample, null, 2))}</code></pre></div>
    <h2 class="hd-h2">Terms, in plain words</h2>
    <ul>
      <li>Free for personal, school and business use.</li>
      <li>Credit CelebriDay by Graysmith Labs with a visible link. The widget already does it.</li>
      <li>Show the drawings as part of a day. Do not sell them or offer them as a clip art set.</li>
      <li>Files can be kept for a day. Please do not download the whole window more than once a day.</li>
      <li>The feed comes as it is. If a date looks wrong, <a href="../about.html">tell us</a> and we will check it.</li>
    </ul>
${ctx.pitch}
    <h2 class="hd-h2">Questions</h2>
    <div class="hd-faq">
${FAQ.map(([q, a]) => `      <div><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join("\n")}
    </div>
    <p class="hd-more"><a class="link" href="calendar.html">Prefer a calendar? Subscribe to every national day &rarr;</a></p>
  </div>
  <script>
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      navigator.clipboard.writeText(document.getElementById(b.dataset.copy).textContent).then(function () {
        b.textContent = "Copied";
        setTimeout(function () { b.textContent = "Copy"; }, 1600);
      });
    });
  });
  </script>`;
  return shell({ title, description, canonical: WIDGET_PAGE, body, extraHead: `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n` });
}

export function writeEmbed(ctx, out, today) {
  const api = path.join(out, "api");
  fs.mkdirSync(api, { recursive: true });
  const start = Date.parse(`${today}T00:00:00Z`) - DAY;
  const keep = new Set(["today.json", "openapi.json"]);
  for (let i = 0; i <= DAYS_AHEAD + 1; i++) {
    const date = iso(start + i * DAY);
    keep.add(`${date}.json`);
    fs.writeFileSync(path.join(api, `${date}.json`), `${JSON.stringify(feedDay(ctx, date))}\n`);
  }
  for (const f of fs.readdirSync(api)) if (!keep.has(f) && /^\d{4}-\d\d-\d\d\.json$/.test(f)) fs.unlinkSync(path.join(api, f));
  const day = feedDay(ctx, today);
  fs.writeFileSync(path.join(api, "today.json"), `${JSON.stringify(day)}\n`);
  fs.writeFileSync(path.join(api, "openapi.json"), `${JSON.stringify(OPENAPI, null, 2)}\n`);
  fs.writeFileSync(path.join(out, "widget.js"), WIDGET_JS);
  fs.writeFileSync(path.join(out, "embed.html"), embedHtml);
  fs.writeFileSync(path.join(out, "widget.html"), page(ctx, today, { ...day, holidays: day.holidays.slice(0, 1) }));
}

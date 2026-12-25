// One block right after a page's answer (Lab 45, Dec 24 2026): the one thing the app does that the
// page cannot, one real screen and the store badges. Builders (guides, best, countdown, holidays)
// import answerApp; hand written pages carry its output. Campaign tokens come from tools/links/tag.mjs.
// Every claim must stay true to tools/ai/products.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const APPS = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(SITE, "tools/ai/products.json"), "utf8"))
  .apps.map((a) => [a.slug, a]));

export const REASONS = {
  celebriday: { shot: 1, alt: "today's holiday", title: "Let the day come to you",
    text: "A page waits until you look. CelebriDay sends a note each morning that names the holiday, with a fun fact and a card to share." },
  blitztap: { shot: 2, alt: "a reaction time and its 7 day trend", title: "See if you are getting faster",
    text: "One score is one moment. BlitzTap keeps your reaction time from every game and shows your best today and your 7 day trend." },
  tallyhand: { shot: 3, alt: "money owed and recent invoices", title: "Know who still owes you",
    text: "A page makes one document. Tallyhand keeps your clients and invoices, reminds you when one is overdue and turns an estimate into an invoice in one tap." },
  drift: { shot: 1, alt: "a sound playing with a sleep timer", title: "Keep the sound on all night",
    text: "A browser tab can stop when the phone locks. Drift keeps playing with the screen locked, works offline and has a sleep timer." },
  saybright: { shot: 2, alt: "an affirmation and a streak", title: "Have the words find you",
    text: "A list is read once. SayBright picks five affirmations a day from your topics and can send them as notes at the times you choose." },
  tubtender: { shot: 2, alt: "a dose plan in order", title: "Get the amounts for your tub",
    text: "A guide gives general ranges. TubTender turns your strip colors into exact amounts for your tub size, in order, and reminds you to test again." },
  penvelo: { shot: 1, alt: "a signature placed on a document", title: "Sign it from your camera",
    text: "Penvelo scans the paper with your iPhone camera, places your signature and the date, and shares the PDF, with no account." },
};

// Inline on purpose: styles.css and main.js carry a content hash on every page, so a change there
// rewrites the whole site. Only the pages with the block need these.
const CSS = `.answer-app { display: grid; grid-template-columns: 112px 1fr; grid-template-areas: "shot text" "shot get"; column-gap: 22px; align-content: center; margin: 28px 0; padding: 22px; text-align: left; border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--card); box-shadow: var(--shadow); } .answer-app .aa-shot { grid-area: shot; align-self: center; width: 112px; height: auto; border-radius: 16px; border: 1px solid var(--line); } .answer-app .aa-text { grid-area: text; align-self: end; min-width: 0; } .answer-app h2 { font-size: 22px; line-height: 1.2; margin: 0 0 6px; } .answer-app p { color: var(--body); line-height: 1.5; margin: 0; } .answer-app .aa-get { grid-area: get; min-width: 0; } .answer-app .store-badges { margin-top: 8px; } .answer-app .aa-more { font-size: 14px; margin-top: 4px; } .answer-app .aa-more a { text-decoration: underline; } @media (max-width: 520px) { .answer-app { grid-template-columns: 84px 1fr; grid-template-areas: "shot text" "get get"; column-gap: 14px; padding: 16px; } .answer-app .aa-shot { width: 84px; } .answer-app .aa-text { align-self: center; } .answer-app h2 { font-size: 19px; } .answer-app p { font-size: 15px; } .answer-app .aa-get { margin-top: 8px; } }`;
// Counts store taps on the pages with the block (the Lab 45 read): page, store and a new random
// number per tap, no cookie (privacy.html says so). Our own checks carry utm_source=gltest.
const COUNT = `if(!window.glTap&&/(^|\\.)graysmithlabs\\.com$/.test(location.hostname)&&!/utm_source=gltest/.test(location.search)){window.glTap=1;document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;var s=a.hostname==="apps.apple.com"?"apple":a.hostname==="play.google.com"?"play":null;if(!s)return;try{fetch("https://us.i.posthog.com/i/v0/e/",{method:"POST",keepalive:true,body:JSON.stringify({api_key:"phc_vMLLD6ip4tqbFEKexKPgbqgaG45ScfsZcBfvfULsNC8L",event:"web_store_click",distinct_id:"web-"+Date.now().toString(36)+Math.random().toString(36).slice(2,10),properties:{store:s,page:location.pathname,in_block:!!a.closest(".answer-app"),$process_person_profile:false}})}).catch(function(){})}catch(x){}},true)}`;

const stamps = {};
const stamp = (slug, file) => {
  stamps[slug] ??= fs.readFileSync(path.join(SITE, `apps/${slug}.html`), "utf8");
  return stamps[slug].match(new RegExp(`assets/apps/${slug}/${file.replace(".", "\\.")}(\\?v=[\\w.]+)`))?.[1] ?? "";
};

// up is the way to the site root ("../"); apple and play override the links (ppid, campaign).
export function answerApp({ slug, up = "../", apple, play, title, text, extra = "", cls = "" }) {
  const app = APPS[slug];
  const r = REASONS[slug];
  if (!app || !r) throw new Error(`answerApp: no reason written for ${slug}`);
  const a = apple || `https://apps.apple.com/us/app/id${app.appStoreId}?mt=8`;
  const p = app.playPackage ? play || `https://play.google.com/store/apps/details?id=${app.playPackage}` : "";
  const google = p ? `\n        <a class="sb sb-google" href="${p}" rel="noopener"><img src="${up}assets/badges/google-play-badge.png" alt="Get ${app.name} on Google Play" width="155" height="60"></a>` : "";
  const shot = `shot${r.shot}.jpg`;
  return `    <style>${CSS}</style>
    <aside class="answer-app${cls ? ` ${cls}` : ""}" aria-label="${app.name} app">
      <img class="aa-shot" src="${up}assets/apps/${slug}/${shot}${stamp(slug, shot)}" alt="${app.name} showing ${r.alt}" width="112" height="243">
      <div class="aa-text">
        <h2>${title || r.title}</h2>
        <p>${text || r.text}</p>
      </div>
      <div class="aa-get">
        <div class="store-badges">
          <a class="sb sb-apple" href="${a}" rel="noopener"><img src="${up}assets/badges/app-store-badge-black.svg" alt="Download ${app.name} on the App Store" width="120" height="40"></a>${google}
        </div>
        <p class="aa-more"><a href="${up}apps/${slug}.html">About ${app.name}</a>${extra}</p>
      </div>
    </aside>
    <script>${COUNT}</script>
`;
}

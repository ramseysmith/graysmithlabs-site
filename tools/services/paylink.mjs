#!/usr/bin/env node
// Puts a Stripe payment link beside an audit form on /services/, so a visitor can
// pay in two taps (Pay, then Stripe checkout). Two products, both $499:
//
//   node tools/services/paylink.mjs https://buy.stripe.com/XXXX        app audit
//   node tools/services/paylink.mjs --ai https://buy.stripe.com/XXXX   AI workflow audit
//   node tools/services/paylink.mjs [--ai] --remove                    take it off again
//
// Set each payment link's confirmation page in Stripe to redirect to
// https://graysmithlabs.com/services/?sent=audit#audit-request (app audit) or
// https://graysmithlabs.com/services/?sent=ai#ai-request (AI audit), so buyers land on the thank you panel.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const file = path.join(SITE, "services/index.html");
const args = process.argv.slice(2);
const ai = args.includes("--ai");
const arg = args.filter((a) => a !== "--ai")[0];
const remove = arg === "--remove";
if (!remove && !/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_]+$/.test(arg ?? "")) {
  console.error("usage: node tools/services/paylink.mjs [--ai] https://buy.stripe.com/<id> | [--ai] --remove");
  process.exit(1);
}
const what = ai ? "AI workflow audit" : "audit";
const pay = remove ? "" : `          <p class="btn-row" style="margin-top:18px"><a class="btn ghost" href="${arg}" rel="noopener">Pay $499 now <span class="arrow" aria-hidden="true">&rarr;</span></a></p>
          <p class="muted" style="max-width:40ch">Secure checkout by Stripe. Rather talk first? Send the form and pay after our reply.</p>
`;
const paySent = remove ? "" : `          <p>Ready to start now? <a class="link" href="${arg}" rel="noopener">Pay the $499 ${what} securely with Stripe</a>.</p>
`;
let html = fs.readFileSync(file, "utf8");
const put = (name, block) => {
  const re = new RegExp(`(<!-- ${name}:start[^>]*-->\\n)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!re.test(html)) throw new Error(`marker ${name} missing in services/index.html`);
  html = html.replace(re, (_, a, z) => a + block + z);
};
put(ai ? "aipay" : "pay", pay);
put(ai ? "aipaysent" : "paysent", paySent);
fs.writeFileSync(file, html);
console.log(remove ? `${what} payment link removed` : `${what} payment link placed: ${arg}`);

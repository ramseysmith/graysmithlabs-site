// The documentation, privacy, support and terms pages the directories ask for,
// served by the tool's own host so they describe exactly what is deployed.
const CONTACT = "graysmithlabs@gmail.com";
const PAGES = {
  "/": ["Today's Holiday, by Graysmith Labs", `<p>A read only tool for AI assistants. It answers which holidays fall today in your time zone, on a date, or on a birthday (month and day). The data is the verified set behind <a href="https://graysmithlabs.com/holidays/">graysmithlabs.com/holidays</a>. No account is needed.</p><p>Server address: add <code>/mcp</code> to this page's address in your assistant's connector settings.</p><p>Try asking: What holiday is it today in Denver? What is celebrated on March 14? What holiday is on my July 8 birthday?</p><p>Each answer links the day page and our CelebriDay app.</p>`],
  "/privacy": ["Privacy policy", `<p>Effective at launch. This tool receives only what a request needs: a time zone name, a date, or a month and day. It does not ask for your name or birth year, has no accounts, sets no cookies, keeps no logs of our own and stores nothing. Inputs are used to build the reply and then discarded. We share and sell nothing.</p><p>The server runs on Cloudflare, which processes connection details such as your IP address to deliver and protect the service under its own privacy policy, and shows us request totals. Holiday data is read from graysmithlabs.com. Your assistant's provider handles your conversation under its own policy. There is no data of yours for us to retain or delete.</p><p>Graysmith Labs LLC. Questions: <a href="mailto:${CONTACT}">${CONTACT}</a></p>`],
  "/support": ["Support", `<p>Email <a href="mailto:${CONTACT}">${CONTACT}</a> about a wrong date, a problem or a security concern.</p>`],
  "/terms": ["Terms of service", `<p>This free tool is offered as is, without warranty. Observances are collected and checked with care but can change or contain mistakes, so confirm anything important with an official source. Do not overload or attack the service. We may change or stop it at any time. The website terms at <a href="https://graysmithlabs.com/terms.html">graysmithlabs.com/terms.html</a> also apply. Graysmith Labs LLC.</p>`],
};

export function page(pathname) {
  const found = PAGES[pathname];
  if (!found) return null;
  const [title, body] = found;
  const nav = `<p><a href="/">About</a> <a href="/privacy">Privacy</a> <a href="/support">Support</a> <a href="/terms">Terms</a></p>`;
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><body style="font:16px/1.6 system-ui;max-width:40rem;margin:2rem auto;padding:0 1rem"><h1>${title}</h1>${body}${nav}</body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
}

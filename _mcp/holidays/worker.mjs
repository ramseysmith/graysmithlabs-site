// Web standard entry (Cloudflare Workers). Stateless: no sessions, storage or logs.
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createServer, ORIGIN } from "./tools.mjs";
import { page } from "./pages.mjs";

const DATA_URL = `${ORIGIN}/holidays/data.json`;
const MAX_BODY = 16 * 1024;
// Server side clients send no Origin. A browser page must be one of these (MCP transport rule).
const ORIGINS = /^(https:\/\/(claude\.ai|chatgpt\.com|chat\.openai\.com)|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;

export function createApp({ loadData, now } = {}) {
  let cached = null;
  let until = 0;
  // The site's data file, kept for an hour. A stale copy beats an error.
  loadData ??= async () => {
    if (cached && Date.now() < until) return cached;
    try {
      const res = await fetch(DATA_URL, { cf: { cacheTtl: 3600, cacheEverything: true } });
      if (!res.ok) throw new Error(`data ${res.status}`);
      cached = await res.json();
      until = Date.now() + 3600_000;
    } catch (e) {
      if (!cached) throw new Error("Holiday data is unavailable right now. Try again shortly.");
    }
    return cached;
  };
  const mcp = createMcpHandler(() => createServer({ loadData, now }));

  return {
    async fetch(request, env = {}) {
      const { pathname } = new URL(request.url);
      // OpenAI proves domain ownership with a token served here.
      if (pathname === "/.well-known/openai-apps-challenge" && env.OPENAI_CHALLENGE) return new Response(env.OPENAI_CHALLENGE);
      if (pathname !== "/mcp") return page(pathname) ?? new Response("Not found", { status: 404 });
      const origin = request.headers.get("origin");
      if (origin && !ORIGINS.test(origin)) return new Response("Forbidden origin", { status: 403 });
      if (request.method === "POST") {
        const body = await request.arrayBuffer();
        if (body.byteLength > MAX_BODY) return new Response("Request too large", { status: 413 });
        request = new Request(request.url, { method: "POST", headers: request.headers, body });
      }
      return mcp.fetch(request);
    },
  };
}

export default createApp();

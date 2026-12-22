# Holiday tool for AI assistants

Three read only MCP tools over the site's `holidays/data.json`. Not published by
Pages (folders starting with `_` are left out). Verdict and directory rules:
HQ `docs/research/holiday-tool-2026-12.md`.

    npm install
    npm test
    npm run local      # then the MCP Inspector against http://localhost:8787/mcp

Deploy (Ramsey only, Cloudflare Workers Free): `npx wrangler@4.176.2 login`, then `npm run deploy`.
OpenAI domain check: `npx wrangler@4.176.2 secret put OPENAI_CHALLENGE`.

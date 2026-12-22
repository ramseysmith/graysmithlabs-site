// Runs the worker on this machine with the site's data file, for the MCP Inspector:
//   npm run local
//   npx @modelcontextprotocol/inspector --cli http://localhost:8787/mcp --transport http --method tools/list
import http from "node:http";
import { readFileSync } from "node:fs";
import { createApp } from "./worker.mjs";

const data = JSON.parse(readFileSync(new URL("../../holidays/data.json", import.meta.url)));
const app = createApp({ loadData: async () => data });
const port = Number(process.env.PORT ?? 8787);

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = req.method === "POST" ? Buffer.concat(chunks) : undefined;
  const out = await app.fetch(new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: req.headers, body }));
  res.writeHead(out.status, Object.fromEntries(out.headers));
  if (out.body) for await (const part of out.body) res.write(part);
  res.end();
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}/mcp`));

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createApp } from "./worker.mjs";
import { APP_LINK } from "./tools.mjs";

const data = JSON.parse(readFileSync(new URL("../../holidays/data.json", import.meta.url)));
let clock = new Date("2026-12-25T12:00:00Z");
const app = createApp({ loadData: async () => data, now: () => clock });
const URL_ = "https://holidays.example.workers.dev/mcp";

async function connect(options) {
  const client = new Client({ name: "test", version: "1.0.0" }, options);
  await client.connect(new StreamableHTTPClientTransport(new URL(URL_), { fetch: (u, init) => app.fetch(new Request(u, init)) }));
  return client;
}
const client = await connect();
const call = (name, args) => client.callTool({ name, arguments: args });
const names = (r) => r.structuredContent.holidays.map((h) => h.name);

test("three read only tools with titles and hints, no promotion in descriptions", async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["birthday_holiday", "holidays_on_date", "holidays_today"]);
  for (const t of tools) {
    assert.ok(t.title);
    assert.equal(t.annotations.readOnlyHint, true);
    assert.equal(t.annotations.destructiveHint, false);
    assert.equal(t.annotations.openWorldHint, false);
    assert.doesNotMatch(t.description, /celebriday|app|always|must|you should/i);
  }
});

test("a newer protocol client can call too", async () => {
  const modern = await connect({ versionNegotiation: { mode: "auto" } });
  const r = await modern.callTool({ name: "holidays_on_date", arguments: { date: "2026-12-25" } });
  assert.ok(names(r).includes("Christmas Day"));
});

test("several holidays on one day, one page link and one app link", async () => {
  const r = await call("holidays_on_date", { date: "2026-12-25" });
  assert.ok(names(r).length > 1);
  assert.equal(r.structuredContent.page, "https://graysmithlabs.com/holidays/december-25.html");
  const text = r.content[0].text;
  assert.equal(text.split(APP_LINK).length, 2);
  assert.equal(text.match(/apps\.apple\.com/g).length, 1);
});

test("moving holidays follow the year", async () => {
  assert.ok(names(await call("holidays_on_date", { date: "2026-11-26" })).includes("Thanksgiving"));
  assert.ok(!names(await call("holidays_on_date", { date: "2027-11-26" })).includes("Thanksgiving"));
});

test("leap day", async () => {
  assert.ok(names(await call("holidays_on_date", { date: "2028-02-29" })).includes("Leap Day"));
  assert.ok(names(await call("birthday_holiday", { month: 2, day: 29 })).includes("Leap Day"));
  assert.equal((await call("holidays_on_date", { date: "2027-02-29" })).isError, true);
  assert.equal((await call("holidays_on_date", { date: "2100-02-29" })).isError, true);
});

test("bad dates and oversized or unknown inputs are refused", async () => {
  for (const date of ["2026-13-01", "2026-04-31", "26-01-01", "tomorrow", "1899-12-31", "2101-01-01", "2026-01-01 ", "x".repeat(500)]) {
    assert.equal((await call("holidays_on_date", { date })).isError, true, date);
  }
  for (const args of [{ month: 4, day: 31 }, { month: 0, day: 1 }, { month: 1, day: 1.5 }, { month: 1, day: 1, year: 1990 }, { month: 1, day: 1, name: "A" }]) {
    assert.equal((await call("birthday_holiday", args)).isError, true, JSON.stringify(args));
  }
  assert.equal((await call("holidays_today", { time_zone: "Mars/Base" })).isError, true);
  assert.equal((await call("holidays_today", { time_zone: "A".repeat(65) })).isError, true);
});

test("time zone edges", async () => {
  clock = new Date("2027-01-01T02:00:00Z");
  const date = async (time_zone) => (await call("holidays_today", time_zone ? { time_zone } : {})).structuredContent.date;
  assert.equal(await date(), "2027-01-01");
  assert.equal(await date("America/Denver"), "2026-12-31");
  assert.equal(await date("Pacific/Kiritimati"), "2027-01-01");
  clock = new Date("2026-12-31T11:00:00Z");
  assert.equal(await date("Pacific/Kiritimati"), "2027-01-01");
  assert.equal(await date("Pacific/Pago_Pago"), "2026-12-31");
});

test("every date of a leap year answers with a day page that exists", async () => {
  for (let t = Date.UTC(2028, 0, 1); t < Date.UTC(2029, 0, 1); t += 86400_000) {
    const r = await call("holidays_on_date", { date: new Date(t).toISOString().slice(0, 10) });
    assert.ok(!r.isError);
    readFileSync(new URL(`../..${new URL(r.structuredContent.page).pathname}`, import.meta.url));
  }
});

test("origin, size and the listing pages", async () => {
  const post = (headers, body = "{}") => app.fetch(new Request(URL_, { method: "POST", headers: { "content-type": "application/json", ...headers }, body }));
  assert.equal((await post({ origin: "https://evil.example" })).status, 403);
  assert.equal((await post({}, "x".repeat(20000))).status, 413);
  for (const p of ["/", "/privacy", "/support", "/terms"]) {
    assert.equal((await app.fetch(new Request(new URL(p, URL_)))).status, 200);
  }
});

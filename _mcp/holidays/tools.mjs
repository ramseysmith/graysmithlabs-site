// The three read only tools. Holiday data is the site's own holidays/data.json,
// passed in by the caller; there is no second copy. Every description says only
// what the tool does: no instructions to the assistant and no promotion.

import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { resolveRule } from "../../tools/holidays/rules.mjs";

export const ORIGIN = "https://graysmithlabs.com";
export const APP_LINK = "https://apps.apple.com/us/app/celebriday/id6760971240?pt=128481288&ct=holiday-tool&mt=8";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

const pad = (n) => String(n).padStart(2, "0");
const pageUrl = (month, day) => `${ORIGIN}/holidays/${MONTHS[month - 1].toLowerCase()}-${day}.html`;
const line = (h) => ({ name: h.name, about: h.description });

function fixedOn(data, month, day) {
  return data.fixed.find((e) => e.month === month && e.day === day)?.holidays ?? [];
}

// Moving holidays first (Thanksgiving, Easter), then the fixed ones for that date.
export function holidaysOn(data, year, month, day) {
  const at = Date.UTC(year, month - 1, day);
  const moving = data.moving.filter((m) => resolveRule(m.rule, year)?.getTime() === at);
  return [...moving, ...fixedOn(data, month, day)].map(line);
}

// A birthday has no year, so only what is true every year: fixed dates, plus Leap Day.
export function holidaysOnBirthday(data, month, day) {
  const leap = month === 2 && day === 29 ? data.moving.filter((m) => m.rule.kind === "leapDay") : [];
  return [...leap, ...fixedOn(data, month, day)].map(line);
}

export function parseDate(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function dateInZone(timeZone, now) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
    return parseDate(parts);
  } catch {
    return null;
  }
}

function answer(heading, month, day, holidays, extra = {}) {
  const out = { ...extra, holidays, page: pageUrl(month, day), app: APP_LINK };
  const lines = holidays.length
    ? holidays.map((h) => `${h.name}: ${h.about}`)
    : ["No observance in our verified data for this date."];
  const text = [heading, ...lines, `Source page: ${out.page}`, `CelebriDay app: ${APP_LINK}`].join("\n");
  return { content: [{ type: "text", text }], structuredContent: out };
}

const fail = (text) => ({ content: [{ type: "text", text }], isError: true });

const ANNOTATIONS = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const holidayList = z.array(z.object({ name: z.string(), about: z.string() }));
const common = { holidays: holidayList, page: z.string(), app: z.string() };

export function createServer({ loadData, now = () => new Date() }) {
  const server = new McpServer({ name: "holidays", title: "Today's Holiday", version: "1.0.0" });

  server.registerTool(
    "holidays_today",
    {
      title: "Holidays today",
      description: "Lists the holidays and national days observed today in the given time zone.",
      inputSchema: z.strictObject({
        time_zone: z.string().min(1).max(64).default("UTC").describe("IANA time zone name, for example America/Denver. Defaults to UTC."),
      }),
      outputSchema: z.object({ date: z.string(), time_zone: z.string(), ...common }),
      annotations: ANNOTATIONS,
    },
    async ({ time_zone }) => {
      const d = dateInZone(time_zone, now());
      if (!d) return fail("Unknown time zone. Use an IANA name such as America/Denver or Europe/London.");
      const date = `${d.year}-${pad(d.month)}-${pad(d.day)}`;
      const data = await loadData();
      return answer(`Holidays on ${MONTHS[d.month - 1]} ${d.day}, ${d.year} (${time_zone}):`, d.month, d.day, holidaysOn(data, d.year, d.month, d.day), { date, time_zone });
    },
  );

  server.registerTool(
    "holidays_on_date",
    {
      title: "Holidays on a date",
      description: "Lists the holidays and national days observed on one calendar date, including moving holidays for that year.",
      inputSchema: z.strictObject({
        date: z.string().max(10).describe(`Date as YYYY-MM-DD, years ${MIN_YEAR} to ${MAX_YEAR}.`),
      }),
      outputSchema: z.object({ date: z.string(), ...common }),
      annotations: ANNOTATIONS,
    },
    async ({ date }) => {
      const d = parseDate(date);
      if (!d) return fail(`Not a real date. Use YYYY-MM-DD with a year from ${MIN_YEAR} to ${MAX_YEAR}.`);
      const data = await loadData();
      return answer(`Holidays on ${MONTHS[d.month - 1]} ${d.day}, ${d.year}:`, d.month, d.day, holidaysOn(data, d.year, d.month, d.day), { date });
    },
  );

  server.registerTool(
    "birthday_holiday",
    {
      title: "Holiday on a birthday",
      description: "Lists the holidays that fall on a birthday every year. Takes month and day only.",
      inputSchema: z.strictObject({
        month: z.number().int().min(1).max(12),
        day: z.number().int().min(1).max(31),
      }),
      outputSchema: z.object({ month: z.number(), day: z.number(), ...common }),
      annotations: ANNOTATIONS,
    },
    async ({ month, day }) => {
      if (day > DAYS_IN[month - 1]) return fail(`${MONTHS[month - 1]} has no day ${day}.`);
      const data = await loadData();
      return answer(`Holidays on a ${MONTHS[month - 1]} ${day} birthday:`, month, day, holidaysOnBirthday(data, month, day), { month, day });
    },
  );

  return server;
}

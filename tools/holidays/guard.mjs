// Checks build.mjs runs before it writes anything: a holiday page that is live today
// must never drop out without someone saying so (day pages are search traffic).

import { KINDS, resolveRule } from "./rules.mjs";

// The app has been adding apostrophes to names ("Valentines Day" to "Valentine's Day"),
// so every lookup by name ignores them.
export const plain = (name) => name.replace(/['\u2019]/g, "");

// Drawings and stories are keyed "moving|name" or "month-day|name". A holiday that moved
// from a fixed date to a rule keeps the ones it had under its old date.
export function byHoliday(map) {
  const exact = new Map(), dated = new Map();
  for (const [key, value] of Object.entries(map)) {
    const [when, name] = [key.slice(0, key.indexOf("|")), plain(key.slice(key.indexOf("|") + 1))];
    exact.set(`${when}|${name}`, value);
    if (when !== "moving") dated.set(name, value);
  }
  return (h, m, d) => {
    const name = plain(h.name);
    return exact.get(h.rule ? `moving|${name}` : `${m}-${d}|${name}`) ?? (h.rule ? dated.get(name) : null) ?? null;
  };
}

export const unknownKinds = (data) =>
  data.moving.filter((m) => !KINDS.includes(m.rule.kind)).map((m) => `${m.name} (${m.rule.kind})`);

// An app date with no verification row, while the same name is verified on another date,
// is a moved observance that would be held back without a word.
export function movedUnverified(fixedAll, verification) {
  const rows = new Set(verification.map((v) => `${v.month}/${v.day}/${plain(v.name)}`));
  const verified = new Map();
  for (const v of verification) if (v.status === "verified") verified.set(plain(v.name), [...(verified.get(plain(v.name)) ?? []), `${v.month}/${v.day}`]);
  return fixedAll.flatMap((e) => e.holidays
    .filter((h) => !rows.has(`${e.month}/${e.day}/${plain(h.name)}`) && verified.has(plain(h.name)))
    .map((h) => `${h.name} now ${e.month}/${e.day}, verified at ${verified.get(plain(h.name)).join(", ")}`));
}

const names = (data) => new Set([...data.fixed.flatMap((e) => e.holidays.map((h) => h.name)), ...data.moving.map((m) => m.name)]);

export function goneNames(before, after) {
  if (!before) return [];
  const now = new Set([...names(after)].map(plain));
  return [...names(before)].filter((n) => !now.has(plain(n)));
}

export function undated(data, todayIso) {
  const today = Date.parse(`${todayIso}T00:00:00Z`), year = Number(todayIso.slice(0, 4));
  return data.moving.filter((m) => ![0, 1, 2, 3, 4].some((n) => resolveRule(m.rule, year + n)?.getTime() >= today)).map((m) => m.name);
}

export function goneDayPages(files, daysWithContent, months) {
  return files.flatMap((f) => {
    const match = f.match(/^([a-z]+)-(\d+)\.html$/);
    if (!match) return [];
    const m = months.findIndex((n) => n.toLowerCase() === match[1]) + 1;
    return daysWithContent.has(`${m}-${match[2]}`) ? [] : [`${match[1]}-${match[2]}`];
  });
}

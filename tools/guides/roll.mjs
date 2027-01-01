// Moves a monthly guide to its next year once the month is over: every "Weekday, Month D" is worked
// out again, the year in the text changes, and lines that need a human eye are listed (weekend jokes,
// holidays that change date). Edit those in guides.json, then run build.mjs.
//   node tools/guides/roll.mjs weird-holidays-december 2027
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EYE = /Hanukkah|Thanksgiving|Giving Tuesday|Daylight saving|Black Friday|solstice|Easter|this year|comes next|(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day(?!, [A-Z][a-z]+ \d)/i;

export function rollText(text, month, year) {
  const name = MONTHS[month - 1];
  return text
    .replace(new RegExp(`(${DAYS.join('|')}), ${name} (\\d{1,2})\\b`, 'g'),
      (_, d, n) => `${DAYS[new Date(Date.UTC(year, month - 1, Number(n))).getUTCDay()]}, ${name} ${n}`)
    .replace(new RegExp(`\\b${name} ${year - 1}\\b`, 'g'), `${name} ${year}`);
}

export function roll(guide, month, year, today) {
  const looks = [];
  const walk = (v) => {
    if (typeof v === 'string') {
      const out = rollText(v, month, year);
      if (EYE.test(out)) looks.push(out);
      return out;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return { guide: { ...walk(guide), updated: today }, looks };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [slug, y] = process.argv.slice(2);
  const year = Number(y);
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'guides.json');
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  const list = Array.isArray(data) ? data : data.guides;
  const at = list.findIndex((g) => g.slug === slug);
  const month = MONTHS.findIndex((m) => slug?.endsWith(m.toLowerCase())) + 1;
  if (at < 0 || !month || !Number.isInteger(year)) throw new Error('usage: roll.mjs <guide slug ending in a month> <year>');
  if (!list[at].title.includes(String(year - 1))) throw new Error(`${slug} is not on ${year - 1}: ${list[at].title}`);
  const now = new Date();
  if (now < new Date(year - 1, month, 1)) throw new Error(`${MONTHS[month - 1]} ${year - 1} is not over yet`);
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const { guide, looks } = roll(list[at], month, year, today);
  list[at] = guide;
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  console.log(`${slug} is on ${year}. Read these by eye:\n${looks.map((l) => `  ${l}`).join('\n')}`);
}

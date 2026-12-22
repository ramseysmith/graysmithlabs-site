// Moving holiday rules, the same as in the CelebriDay app. One copy, used by build.mjs
// and by the holiday tool for AI assistants (_mcp/holidays).

function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

export function resolveRule(rule, year) {
  switch (rule.kind) {
    case "nthWeekday": {
      const first = new Date(Date.UTC(year, rule.month - 1, 1));
      const delta = (rule.weekday - first.getUTCDay() + 7) % 7;
      return new Date(Date.UTC(year, rule.month - 1, 1 + delta + (rule.n - 1) * 7 + (rule.offsetDays ?? 0)));
    }
    case "lastWeekday": {
      const last = new Date(Date.UTC(year, rule.month, 0));
      const delta = (last.getUTCDay() - rule.weekday + 7) % 7;
      return new Date(Date.UTC(year, rule.month - 1, last.getUTCDate() - delta));
    }
    case "easter": {
      const d = easterSunday(year);
      d.setUTCDate(d.getUTCDate() + rule.offsetDays);
      return d;
    }
    case "leapDay": {
      const d = new Date(Date.UTC(year, 1, 29));
      return d.getUTCMonth() === 1 ? d : null;
    }
  }
  return null;
}

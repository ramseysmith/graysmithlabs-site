// The one quiet Amazon link on /holidays/ (today's page only).
// The classification is CelebriDay's src/lib/affiliateLinks.ts (gift signature, name override,
// keyword, food days), copied because CI has no app checkout. Change the rules there first.
// The site is stricter: only food and gift kinds, and a date that also holds any serious,
// health, awareness or religious day shows nothing.

export const AMAZON_TAG = "graysmithlabs-20";
export const DISCLOSURE = "As an Amazon Associate we earn from qualifying purchases.";

// App gift signatures and name overrides that are gift days (shop kinds are left out on purpose).
const GIFT = {
  "valentines day": ["valentines day gifts", "Valentine's gifts"],
  "mothers day": ["mothers day gifts", "Mother's Day gifts"],
  "fathers day": ["fathers day gifts", "Father's Day gifts"],
  halloween: ["halloween costumes", "Halloween costumes"],
  thanksgiving: ["thanksgiving decorations", "Thanksgiving decor"],
  "national grandparents day": ["grandparents day gifts", "Grandparents Day gifts"],
  "world teachers day": ["teacher gifts", "Teacher gifts"],
  "national teacher day": ["teacher gifts", "Teacher gifts"],
  "cinco de mayo": ["cinco de mayo party supplies", "Cinco de Mayo party supplies"],
  "new years eve": ["new years eve party supplies", "New Year's Eve party supplies"],
  "national ugly sweater day": ["ugly christmas sweater", "Ugly sweaters"],
};
const GIFT_KEYWORDS = [
  [/\bgraduat\w*\b/i, ["graduation gifts", "Graduation gifts"]],
  [/\b(wedding|bridal|bride)s?\b/i, ["wedding gifts", "Wedding gifts"]],
  [/\banniversary\b/i, ["anniversary gifts", "Anniversary gifts"]],
];

const SERIOUS = /\b(cancer|suicide|memorial|remembrance|disease|abuse|victims?|death|dead|veterans?|war|wars|battle|d day|pearl harbor|assault|aids|hiv|diabetes|alzheimer\w*|mental|autis\w*|trauma|violence|grief|tragedy|disaster|syndrome|awareness|stroke|epilepsy|lupus|disorder|loss|holocaust|genocide|massacre|attack|9\/11|survivors?|prevention|safety|missing|homeless\w*|hunger|poverty|refugees?|endangered|extinction|cruelty|neglect|rescue|orphan\w*|funeral|mourning|kidney|heart|lung|blood|donor|organ|vaccin\w*|pandemic|addiction|overdose|sobriety|recovery)\b/i;
// No category marks religious days, so they are matched by name.
const RELIGIOUS = /\b(christmas (eve|day)|orthodox|easter|good friday|palm sunday|ash wednesday|lent|epiphany|all saints|all souls|saint|ramadan|eid|hanukkah|passover|yom kippur|rosh hashanah|diwali|vesak|holy|candlemas|twelfth night|kwanzaa)\b|\bst\. /i;
// Military days the app's list has no reason to name (it never shops them anyway, but a food day can share the date).
const MILITARY = /\b(vj day|ve day|marine corps|coast guard|armed forces|armistice|patriot day)\b/i;
const NEVER = new Set(["awareness", "health"]);
const SKIP = /\b(eat|eating|food|foods|hunger|diet|leftovers?|moldy|junk|nothing|picnic|lunch|dinner|breakfast|brunch|meal|cook|cooking|recipe|vegan|vegetarian|homemade|grilling|bake|baking|drive thru|culinarians)\b/i;
// Site only: Amazon does not sell drinks with alcohol, so those searches would be odd.
const ALCOHOL = /\b(beer|wine|champagne|vodka|rum|tequila|whisk(e)?y|bourbon|scotch|gin|margarita|martini|cocktail|daiquiri|mimosa|sangria|liqueur|absinthe|mojito|pina colada|piña colada|brandy|cognac|sake|mead|eggnog|toddy|drink|anisette|grand marnier|brandied)\b/i;

// Remembrance dates the data may not name: Holocaust Remembrance, Juneteenth, September 11, Pearl Harbor.
const SOLEMN_DATES = new Set(["1-27", "6-19", "9-11", "12-7"]);

/** Solemn by the calendar alone, including Good Friday, which no holiday names. */
export function isSolemnDate(date, easterSunday) {
  if (SOLEMN_DATES.has(`${date.getUTCMonth() + 1}-${date.getUTCDate()}`)) return true;
  return date.getTime() === easterSunday(date.getUTCFullYear())?.getTime() - 2 * 864e5;
}

const plain = (s) => s.trim().toLowerCase().replace(/['’]/g, "");

export function amazonSearchUrl(search) {
  return `https://www.amazon.com/s?k=${encodeURIComponent(search)}&tag=${AMAZON_TAG}`;
}

/** Whether a holiday on a date rules the whole date out. */
export const isSerious = (h) => NEVER.has(h.category) || SERIOUS.test(h.name) || RELIGIOUS.test(h.name) || MILITARY.test(h.name);

function giftLink(h) {
  const hit = GIFT[plain(h.name)] ?? (h.category !== "food" && GIFT_KEYWORDS.find(([re]) => re.test(h.name))?.[1]);
  return hit ? { holiday: h.name, kind: "gift", label: `${hit[1]} on Amazon`, url: amazonSearchUrl(hit[0]) } : null;
}

function foodLink(h) {
  if (h.category !== "food") return null;
  const thing = h.name
    .replace(/^(National|International|World|Global|Great American)\s+/i, "")
    .replace(/\s+(Day|Week|Month)\b.*$/i, "")
    .replace(/['’]s$/i, "")
    .trim();
  if (!thing || thing.length > 32 || SKIP.test(thing) || ALCOHOL.test(thing) || thing.split(/\s+/).length > 4) return null;
  return { holiday: h.name, kind: "food", label: `${thing} finds on Amazon`, url: amazonSearchUrl(thing.toLowerCase()) };
}

/** The link for one date's holidays, or null. Gift days win over food days. */
export function amazonLink(holidays) {
  if (!holidays.length || holidays.some(isSerious)) return null;
  for (const make of [giftLink, foodLink]) {
    for (const h of holidays) {
      const link = make(h);
      if (link) return link;
    }
  }
  return null;
}

/** Every holiday on a UTC date, moving ones resolved for that year (same order as the page). */
export function holidaysOn(data, date, resolveRule) {
  const m = date.getUTCMonth() + 1, d = date.getUTCDate();
  const moving = data.moving.filter((mh) => resolveRule(mh.rule, date.getUTCFullYear())?.getTime() === date.getTime());
  return [...moving, ...(data.fixed.find((e) => e.month === m && e.day === d)?.holidays ?? [])];
}

/** The link /holidays/ shows on one UTC date, or null. */
export function amazonForDate(data, date, resolveRule) {
  const easter = (year) => resolveRule({ kind: "easter", offsetDays: 0 }, year);
  return isSolemnDate(date, easter) ? null : amazonLink(holidaysOn(data, date, resolveRule));
}

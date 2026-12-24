// What a hazard's own text says: which checks disable it, and how it is noticed. Pure.

const RANKS = ["untrained", "trained", "expert", "master", "legendary"];
const CHECK = /@Check\[([^\]]*)\](?:\{([^}]*)\})?/g;
const RANK = /^\s*\(\s*(untrained|trained|expert|master|legendary)\b/i;
// Some name the check "Thievery (master)" instead.
const NAMED_RANK = /\((untrained|trained|expert|master|legendary)\)/i;
const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const COUNT = `(${NUMBERS.slice(2).join("|")}|[2-9]|10)`;
// "three successes", "four total successes", "2 successful checks", "two successful Arcana or Occultism checks".
const SUCCESSES = new RegExp(`\\b${COUNT} (?:(?:total|combined|separate|different) )*success(?:es|ful\\b|\\b)`, "i");
const LEADING = new RegExp(`\\b${COUNT} successful $`, "i");
const TIMES = new RegExp(`^\\s*(?:twice|${COUNT} times)\\b`, "i");
const ALTERNATIVE = /^[\s,(]*(?:or)?\s*$/i;
const REQUIRED = /\b(requir|need|necessary|must|disabl|total)/i;
/** The most successes the dock keeps dots for. */
export const MOST = 10;

const plain = (html) => String(html ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

/** The proficiency said right after a check: "(expert)" is 2; 0 without one. */
const rankAt = (text, pattern = RANK) => Math.max(0, RANKS.indexOf(pattern.exec(text)?.[1]?.toLowerCase()));

const amount = (word) => Number(word) || NUMBERS.indexOf(word.toLowerCase());

/** What a check needs by itself: "(requires four successes)" or "twice" after it, "Two successful" before it. */
function ownNeed(before, after) {
  const next = after.split("@Check[")[0];
  const times = TIMES.exec(next.replace(/\([^()]*\)/g, " "));
  const said = next.match(/\([^()]*\)/g)?.map((part) => SUCCESSES.exec(part)).find(Boolean) ?? LEADING.exec(before);
  return times ? amount(times[1] ?? "two") : said ? amount(said[1]) : null;
}

/** The successes it takes in all, with whichever checks: "three total successes are required". 1 when it says nothing. */
export function neededIn(html) {
  const text = plain(html).replace(CHECK, " ").replace(/\([^()]*\)/g, (part) => (/\b(total|either|any)\b/i.test(part) ? part : " ")).replace(/\s+/g, " ");
  const found = text.split(/[.;]\s/).filter((part) => REQUIRED.test(part)).map((part) => SUCCESSES.exec(part)).find(Boolean);
  return found ? amount(found[1]) : 1;
}

/** Each check a text links to, with the words around it. */
function linksIn(html) {
  const text = plain(html);
  const seen = new Set();
  const links = [...text.matchAll(CHECK)];
  return links.flatMap((match, i) => {
    const [first, ...rest] = match[1].split("|").map((part) => part.trim());
    const params = Object.fromEntries(rest.concat(first.includes(":") ? [first] : []).map((part) => [part.slice(0, part.indexOf(":")).trim(), part.slice(part.indexOf(":") + 1).trim()]));
    const skills = (first.includes(":") ? params.type ?? "" : first).split(",").map((skill) => skill.trim().toLowerCase()).filter((skill) => skill && skill !== "flat");
    const dc = /^\d+$/.test(params.dc ?? "") ? Number(params.dc) : null;
    const label = match[2] || params.name || "";
    const before = text.slice(i ? links[i - 1].index + links[i - 1][0].length : 0, match.index);
    const after = text.slice(match.index + match[0].length);
    const rank = rankAt(after) || rankAt(label, NAMED_RANK);
    const traits = (params.traits ?? "").split(",").map((trait) => trait.trim()).filter(Boolean);
    return skills.map((skill) => ({ check: { skill, dc, rank, label, traits }, link: i, before, after }));
  }).filter(({ check }) => {
    const key = [check.skill, check.dc, check.label].join("|");
    return !seen.has(key) && seen.add(key);
  });
}

/**
 * The checks a text links to: [{ skill, dc, rank, label, traits }]. A DC the text leaves to a formula is null. The same
 * check said twice counts once.
 */
export const checksIn = (html) => linksIn(html).map(({ check }) => check);

/**
 * How a hazard is disabled: { checks, counts }. counts: [{ key, need }], the successes to keep count of; each check has
 * the key of its own as `count`. All share one, unless the text gives some a number of their own.
 */
export function disabling(html) {
  const links = linksIn(html);
  const all = neededIn(html);
  const groups = [];
  for (const { check, link, before, after } of links) {
    const last = groups.at(-1);
    const need = ownNeed(before, after);
    // "Arcana or Nature (requires two successes)": one number for both.
    const joined = last && (last.link === link || ALTERNATIVE.test(before.replace(/\([^()]*\)/g, " ")));
    const group = joined ? last : { key: `${check.skill}-${check.dc ?? "x"}`, need: null };
    if (!joined) groups.push(group);
    group.need ??= need;
    group.link = link;
    check.count = group.key;
  }
  const checks = links.map(({ check }) => check);
  if (all === 1 && groups.some(({ need }) => need)) return { checks, counts: groups.map(({ key, need }) => ({ key, need: need ?? 1 })) };
  for (const check of checks) check.count = "all";
  return { checks, counts: plain(html).trim() ? [{ key: "all", need: all }] : [] };
}

/**
 * How a hazard is noticed: its Stealth DC first (null when it isn't hidden), with the proficiency in Perception the
 * details ask for, then other checks they name: [{ skill, dc, rank, label, traits }].
 */
export function noticeChecks({ dc = null, details = "" } = {}) {
  const text = plain(details);
  const own = Number.isFinite(dc) ? [{ skill: "perception", dc, rank: rankAt(text), label: "", traits: [] }] : [];
  // One in the bestiary links its own Stealth where the finder's Perception is meant.
  const named = checksIn(details).map((check) => (check.skill === "stealth" ? { ...check, skill: "perception" } : check));
  return own.concat(named.filter((check) => !own.some((o) => o.skill === check.skill && o.dc === check.dc)));
}

/** The text without its markup, for a line; "" when it says nothing. */
export const plainText = (html) => plain(String(html ?? "").replace(CHECK, (_all, params, label) => label || params.split("|")[0])).trim();

/** Whether a rank reaches what a check asks for. An unknown rank (null) isn't held against anyone. */
export const reaches = (rank, needed) => !needed || !Number.isInteger(rank) || rank >= needed;

/**
 * What became of an ask, from the rolls after it: the last one that fits, or null. `rolls`: [{ time, actor, options,
 * total, outcome }], oldest first; `until`: when the same was asked again.
 */
export function answerTo(ask, rolls, until = Infinity) {
  return rolls.findLast((roll) => roll.time >= ask.time && roll.time < until && roll.actor === ask.hero && roll.options.includes(ask.tag)) ?? null;
}

const GOOD = new Set(["success", "criticalSuccess"]);
export const succeeded = (answer) => GOOD.has(answer?.outcome);

/** The successes an answer is worth: a critical success on a check to disable counts as two. */
export const worth = (answer) => (answer?.outcome === "criticalSuccess" ? 2 : succeeded(answer) ? 1 : 0);

/** The counts with what the GM kept of them: { key: { have, need } }, both optional. */
export const withKept = (counts, kept) => counts.map(({ key, need }) => {
  const own = Math.min(MOST, Math.max(1, kept?.[key]?.need ?? need));
  return { key, need: own, have: Math.min(own, Math.max(0, kept?.[key]?.have ?? 0)) };
});

/** Whether one of the counts has all it needs. */
export const enough = (counts) => (counts ?? []).some(({ have, need }) => have >= need);

/** The count after a click on a dot: filled up to it, or without it when it was the last filled one. */
export const dotTo = (have, index) => (have === index + 1 ? index : index + 1);

/**
 * What the GM still has to do once an ask is answered: "reveal", "count", "disable" or null. `count`: the dock's count
 * the check belongs to, null without one.
 */
export function followUp(ask, answer, { hidden = false, disabled = false, counted = false, count = null } = {}) {
  if (!succeeded(answer)) return null;
  if (ask.what === "notice") return hidden ? "reveal" : null;
  // PF2e Hazarder counts the success by itself.
  if (counted || disabled) return null;
  if (!count || count.have >= count.need) return "disable";
  if (ask.counted) return null;
  // The only success it takes leaves nothing to count.
  return count.need > 1 ? "count" : "disable";
}

/** Successes towards an option of Hazarder's: { have, need }, with those of the options that share its count. */
export function progressOf(option, options) {
  const shared = options.filter((other) => other.instanceKey === option.instanceKey && option.pooledWith?.includes(other.disableId));
  const have = shared.reduce((sum, other) => sum + other.have, option.have);
  return { have, need: have + option.successesLeft };
}

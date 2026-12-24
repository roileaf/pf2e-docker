// What a hazard's own text says: which checks disable it, and how it is noticed. Pure.

const RANKS = ["untrained", "trained", "expert", "master", "legendary"];
const CHECK = /@Check\[([^\]]*)\](?:\{([^}]*)\})?/g;
const RANK = /^\s*\(\s*(untrained|trained|expert|master|legendary)\b/i;
// Some name the check "Thievery (master)" instead.
const NAMED_RANK = /\((untrained|trained|expert|master|legendary)\)/i;

const plain = (html) => String(html ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

/** The proficiency said right after a check: "(expert)" is 2; 0 without one. */
const rankAt = (text, pattern = RANK) => Math.max(0, RANKS.indexOf(pattern.exec(text)?.[1]?.toLowerCase()));

/**
 * The checks a text links to: [{ skill, dc, rank, label, traits }]. A DC the text leaves to a formula is null. The same
 * check said twice counts once.
 */
export function checksIn(html) {
  const text = plain(html);
  const seen = new Set();
  return [...text.matchAll(CHECK)].flatMap((match) => {
    const [first, ...rest] = match[1].split("|").map((part) => part.trim());
    const params = Object.fromEntries(rest.concat(first.includes(":") ? [first] : []).map((part) => [part.slice(0, part.indexOf(":")).trim(), part.slice(part.indexOf(":") + 1).trim()]));
    const skills = (first.includes(":") ? params.type ?? "" : first).split(",").map((skill) => skill.trim().toLowerCase()).filter((skill) => skill && skill !== "flat");
    const dc = /^\d+$/.test(params.dc ?? "") ? Number(params.dc) : null;
    const label = match[2] || params.name || "";
    const rank = rankAt(text.slice(match.index + match[0].length)) || rankAt(label, NAMED_RANK);
    const traits = (params.traits ?? "").split(",").map((trait) => trait.trim()).filter(Boolean);
    return skills.map((skill) => ({ skill, dc, rank, label, traits }));
  }).filter((check) => {
    const key = [check.skill, check.dc, check.label].join("|");
    return !seen.has(key) && seen.add(key);
  });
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

/** What the GM still has to do once an ask is answered: "reveal", "disable" or null. */
export function followUp(ask, answer, { hidden = false, disabled = false, counted = false } = {}) {
  if (!succeeded(answer)) return null;
  if (ask.what === "notice") return hidden ? "reveal" : null;
  // PF2e Hazarder counts the success by itself.
  return counted || disabled ? null : "disable";
}

/** Successes towards an option of Hazarder's: { have, need }, with those of the options that share its count. */
export function progressOf(option, options) {
  const shared = options.filter((other) => other.instanceKey === option.instanceKey && option.pooledWith?.includes(other.disableId));
  const have = shared.reduce((sum, other) => sum + other.have, option.have);
  return { have, need: have + option.successesLeft };
}

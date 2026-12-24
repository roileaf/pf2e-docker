// What a spell's or ability's text does to whoever rolled a degree of success: the conditions under "Failure" and the
// like. Only what the text plainly gives: a condition it merely mentions, makes depend on something or offers a choice
// of is left to the reader. Pure.
import { DEGREES } from "./incoming.js";

// Kept by the system, or by the GM, in ways a plain condition doesn't show.
const NOT_GIVEN = new Set(["dying", "wounded", "persistent-damage", "hidden", "observed", "undetected", "unnoticed", "friendly", "helpful", "hostile", "indifferent", "unfriendly", "cursebound", "malevolence", "broken", "encumbered"]);
// These go down by themselves: a time after them belongs to what they stand with.
const RUNS_DOWN = new Set(["frightened", "stunned"]);
const ASKS_FIRST = /^(?:(?!<strong>\s*(?:Critical )?(?:Success|Failure))[^])*?@Check\[(?:type:)?(?:fortitude|reflex|will)\b/i;
const UNITS = "round|minute|hour|day";
const GIVES = /(?:\b(?:is|are|be|becomes?|becoming|falls?|lands?|lies|knocked|gains?|and|but|also|then)|\w['’]s|,)\s+(?:(?:also|then|both|knocked|rendered|made|the|temporarily|permanently)\s+)*$/i;
const UNSURE = /\b(?:if|unless|already|immune|immunity|except|when|whenever|while|once|removes?|reduces?|lowers?|increases?|decreases?|can|could|would|may|might|must|attempts?|save|saves|saving throw|check|fails?|failure|succeeds?|at the (?:start|end)|until|each time|those who)\b(?![’']t\b)|\byou(?:[’']re| are| become| gain| fall)\b[^.;]*$|(?:\bnot|\bno longer|n[’']t)(?:\s+\w+){0,2}\s*$/i;
const BETWEEN = /^\s*(?:,?\s*(?:and|then|also|is|are|becomes?|falls?|knocked|gains?|but|both|it|they)\b|,|\s)*\s*$/i;
const LASTS = new RegExp(`^\\s*(?:(?:with|by) [\\w'’ ]{1,25}?)?,?\\s*(?:for (?:the next )?(\\d+|one|a|an) (${UNITS})s?\\b|until the (start|end) of (?:your|the (?!target|creature|victim)[\\w' -]{2,30}['’]s) next turn\\b)`, "i");

/** The text under each degree of success: { failure: "…" }. Null when there is no list of them, or more than one. `words`: name in lower case → degree. */
export function resultsOf(html, words) {
  const marks = [...String(html ?? "").matchAll(/<strong>([^<]+)<\/strong>/gi)].map((mark) => ({ at: mark.index, from: mark.index + mark[0].length, degree: words[mark[1].replace(/[\s:.]+$/, "").trim().toLowerCase()] })).filter(({ degree }) => degree);
  if (!marks.length || new Set(marks.map(({ degree }) => degree)).size !== marks.length) return null;
  return Object.fromEntries(marks.map(({ from, degree }, i) => {
    const ends = [marks[i + 1]?.at, html.indexOf("</p>", from)].filter((at) => at > 0);
    return [degree, html.slice(from, Math.min(html.length, ...ends))];
  }));
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The text with each condition it names as "⟦slug:value⟧", and nothing else but words. */
function marked(html, known) {
  const byId = new Map(known.flatMap(({ slug, name, id }) => [[id, slug], [name.toLowerCase(), slug]]));
  const text = html
    .replace(/@UUID\[Compendium\.[\w-]+\.conditionitems\.Item\.([^\]]+)\](?:\{([^}]*)\})?(?:\s+(\d+))?/g, (all, id, label = "", after = "") => {
      const slug = byId.get(id) ?? byId.get(id.toLowerCase());
      return slug ? `⟦${slug}:${/(\d+)\s*$/.exec(label)?.[1] ?? after}⟧` : label;
    })
    .replace(/@\w+\[[^\]]*(?:\[[^\]]*\][^\]]*)*\](?:\{([^}]*)\})?/g, (all, label = "") => label)
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const names = known.map(({ name }) => escaped(name)).sort((a, b) => b.length - a.length).join("|");
  return names ? text.replace(new RegExp(`(⟦[^⟧]*⟧)|\\b(${names})\\b(?:\\s+(\\d+)\\b)?`, "gi"), (all, done, name, value = "") => done ?? `⟦${byId.get(name.toLowerCase())}:${value}⟧`) : text;
}

const lastsOf = (text) => {
  const found = LASTS.exec(text);
  if (!found) return { lasts: null, length: 0 };
  const [all, n, unit, edge] = found;
  return { length: all.length, lasts: edge ? { value: 1, unit: "rounds", expiry: `turn-${edge.toLowerCase()}` } : { value: Number(n) || 1, unit: `${unit.toLowerCase()}s`, expiry: "turn-start" } };
};

/** What one sentence gives: [{ slug, value, lasts }]. */
function given(sentence) {
  const tokens = [...sentence.matchAll(/⟦([^:⟧]+):(\d*)⟧/g)];
  if (!tokens.length || /\binstead of\b/i.test(sentence)) return [];
  const before = sentence.slice(0, tokens[0].index);
  if (UNSURE.test(before) || !(GIVES.test(before) || !before.trim())) return [];
  const out = [];
  for (const [i, token] of tokens.entries()) {
    const rest = sentence.slice(token.index + token[0].length, tokens[i + 1]?.index);
    const { lasts, length } = lastsOf(rest);
    // "Off-guard against the attack": not for everyone.
    if (/^\s*(?:to|against)\b/i.test(rest)) break;
    out.push({ slug: token[1], value: Number(token[2]) || null, lasts });
    if (lasts) for (const other of out.slice(0, -1)) if (!other.lasts && !(RUNS_DOWN.has(other.slug) && other.value)) other.lasts = lasts;
    // A choice between them is the reader's.
    if (i < tokens.length - 1 && /\bor\b/i.test(rest)) return [];
    if (!BETWEEN.test(rest.slice(length))) break;
  }
  return out;
}

const LIKE = /^\W*(?:the same )?as (?:a |an |the |on a |with a )?(critical success|critical failure|success|failure)\b/i;
const ENGLISH = { "critical success": "criticalSuccess", "critical failure": "criticalFailure", success: "success", failure: "failure" };

/** The conditions of one degree, "as failure, but" included: [{ slug, value, lasts }]. */
function conditionsOf(degree, results, deep = 0) {
  const text = results[degree];
  if (!text || deep > 2) return [];
  const like = LIKE.exec(text);
  const own = (like ? text.slice(like[0].length).replace(/^\W*(?:but|except)(?: that)?\b/i, ", but") : text).split(/(?<=[.;])\s+/).flatMap(given);
  if (!like) return own;
  const base = conditionsOf(ENGLISH[like[1].toLowerCase()], results, deep + 1).filter(({ slug }) => !own.some((other) => other.slug === slug));
  // "…but for 1 minute", "…but the value is 2": what is different isn't said condition by condition.
  const differs = !own.length && /\b(?:value|duration|rounds?|minutes?|hours?|days?|permanent\w*|unlimited|instead)\b/i.test(text.slice(like[0].length));
  const but = differs && new RegExp(`^\\W*(?:but|except)\\W+(?:the )?(?:duration is|it lasts|lasts|for|the effect lasts(?: for)?|the duration is) (\\d+) (${UNITS})s?\\W*$`, "i").exec(text.slice(like[0].length));
  if (but) return base.map((entry) => (RUNS_DOWN.has(entry.slug) && entry.value ? entry : { ...entry, lasts: { value: Number(but[1]), unit: `${but[2].toLowerCase()}s`, expiry: "turn-start" } }));
  return differs ? [] : [...base, ...own];
}

/**
 * The conditions each degree of success gives: { failure: [{ slug, value, lasts }] }. `known`: the system's conditions,
 * [{ slug, name, id }]. `lasts`: { value, unit, expiry }, or null when the text gives no simple time. `own`: the save is
 * the item's own; otherwise the text has to ask for it before the list, or the list is about an attack or a check.
 */
export function saveEffects(html, { known, words, own = false }) {
  const found = resultsOf(html, words);
  if (!found || !(own || ASKS_FIRST.test(html))) return {};
  const results = Object.fromEntries(Object.entries(found).map(([degree, text]) => [degree, marked(text, known)]));
  return Object.fromEntries(DEGREES.filter((degree) => results[degree]).map((degree) => {
    const last = new Map();
    for (const entry of conditionsOf(degree, results)) if (!NOT_GIVEN.has(entry.slug)) last.set(entry.slug, entry);
    return [degree, [...last.values()]];
  }));
}

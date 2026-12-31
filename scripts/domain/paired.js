// Activities that are several Strikes in one: Flurry of Blows, Double Slice, Hunted Shot and their like. Which weapons
// and targets each allows, the multiple attack penalty of every Strike, how many attacks they count as, and which hits
// are one lot of damage. Pure; foundry/paired.js rolls them.

/**
 * By slug: `strikes`, one entry each: { pool, with?, who? }. `pool`: see POOLS. `with`: "same" as the first Strike's
 * weapon, "other" for another one, "rest" for the pool the first one left. `who`: "eidolon" or "construct" makes it.
 * `map`: "normal", or "flat" when the penalty only grows after all of them. `counts`: as how many attacks they count
 * (each by default). `target`: "any", "same" or "different". `combine`: hits on one creature are one lot of damage;
 * `once`: with precision damage only once. `oneShot`: all of it is one piece of ammunition.
 */
const two = (pool, rule = {}) => ({ strikes: [{ pool }, { pool, with: "other" }], map: "normal", target: "any", ...rule });
const again = (pool, rule = {}, n = 2) => ({ strikes: Array.from({ length: n }, (_, i) => (i ? { pool, with: "same" } : { pool })), map: "normal", target: "any", ...rule });

export const PAIRS = {
  "flurry-of-blows": { strikes: [{ pool: "monk" }, { pool: "monk" }], map: "normal", target: "any", combine: true },
  "twin-takedown": two("melee", { target: "same", combine: true }),
  "hunted-shot": again("quick", { target: "same", combine: true }),
  "overwhelming-combination": { strikes: [{ pool: "light", or: "fist" }, { pool: "light", or: "fist", with: "rest" }], map: "normal", target: "same", combine: true },
  "double-slice": two("melee", { map: "flat", target: "same", combine: true, once: true, second: "double-slice-second" }),
  "paired-shots": two("pistol", { map: "flat", target: "same", combine: true, once: true }),
  "flowing-spirit-strike": again("blade", { map: "flat", target: "same", combine: true, once: true, options: [["flowing-spirit-strike", "flowing-spirit-strike:first-strike"], ["flowing-spirit-strike", "flowing-spirit-strike:second-strike"]], clumsy: true }),
  "triangle-shot": again("bow", { map: "flat", counts: 2, target: "same", combine: true, all: ["triangle-shot"], penalty: -2, bonus: { hits: 3, formula: "3d6[persistent,bleed]" } }, 3),
  "rebounding-assault": { strikes: [{ pool: "thrown" }, { pool: "gun" }], map: "flat", target: "same", combine: true, retype: true, bonus: { hits: 2, formula: "(1d6[precision])[{type}]" } },
  "tandem-strike": { strikes: [{ pool: "anyMelee", who: "eidolon" }, { pool: "anyMelee" }], map: "flat", target: "same", combine: true },
  "duo-dragon-kick": { strikes: [{ pool: "unarmed" }, { pool: "anyMelee", who: "construct" }], map: "normal", target: "any", combine: true },
  "time-dilation-cascade": { strikes: Array.from({ length: 6 }, () => ({ pool: "any" })), map: "normal", target: "any", combine: true },
  "impossible-flurry": { strikes: Array.from({ length: 6 }, (_, i) => ({ pool: "melee", ...(i ? { with: i % 2 ? "other" : "same" } : {}) })), map: [1, 1, 2, 2, 2, 2], target: "any" },
  "twin-feint": two("melee", { target: "same", offGuard: [1] }),
  "two-weapon-flurry": two("weapon"),
  "two-weapon-fusillade": two("weapon", { needs: "gun" }),
  "recharging-flurry": two("melee", { fresh: "recharging-flurry-reduced-map", note: "Recharge" }),
  "dual-finisher": two("melee", { map: "flat", target: "different", second: "dual-finisher-second", all: ["finisher", "finisher:dual"] }),
  "haft-beatdown": { strikes: Array.from({ length: 4 }, (_, i) => ({ pool: "anyMelee", ...(i ? { with: i % 2 ? "other" : "same" } : {}) })), map: "pairs", target: "same" },
  "hindquarter-kick": again("unarmed", { target: "same" }),
  "clans-edge": again("clanDagger", { target: "different", note: "Parry" }),
  "twin-shot-knockdown": two("pistol", { target: "same", note: "Prone" }),
  "quick-reversal": again("anyMelee", { map: "flat", counts: 1, target: "different" }),
  "double-shot": again("quick", { map: "flat", target: "different", all: ["double-shot"], penalty: -2, more: { feat: "triple-shot", target: "any", cost: 1, options: ["triple-shot"], penalty: -4 } }),
  "bullet-split": again("gun", { map: "flat", counts: 1, oneShot: true, target: "different", all: ["bullet-split"], penalty: -2 }),
  "rejoin-in-flight": two("thrown", { map: "flat", target: "same", offGuard: [0, 1], note: "WeaponDie" }),
};

export const isPairOf = (item) => Object.hasOwn(PAIRS, item?.slug ?? "");

const has = (way, trait) => way.traits.includes(trait);
const GUNS = new Set(["firearm", "crossbow"]);
const quick = (way) => way.ranged && !way.unarmed && !way.thrown && String(way.reload) === "0";
/** What a Strike may be made with. `way`: { id, ranged, thrown, unarmed, fist, traits, group, base, hands, reload }; `can`: { monastic, archer }, what a monk's feats add. */
const POOLS = {
  any: () => true,
  weapon: (way) => !way.unarmed,
  unarmed: (way) => way.unarmed,
  fist: (way) => way.fist,
  anyMelee: (way) => !way.ranged,
  melee: (way) => !way.ranged && !way.unarmed,
  blade: (way) => !way.ranged,
  light: (way) => !way.ranged && !way.unarmed && (way.hands <= 1 || has(way, "agile") || has(way, "finesse")),
  quick,
  bow: (way) => quick(way) && way.group === "bow",
  gun: (way) => way.ranged && GUNS.has(way.group),
  pistol: (way) => way.ranged && GUNS.has(way.group) && way.hands <= 1,
  thrown: (way) => way.ranged && way.thrown,
  clanDagger: (way) => way.base === "clan-dagger" && !way.ranged,
  monk: (way, can) => way.unarmed || Boolean(can.monastic && !way.ranged && has(way, "monk")) || Boolean(can.archer && quick(way) && way.group === "bow"),
};

/** The ways to make the `n`th Strike. `first`: what the first one is made with, or null. `ways`: those of whoever makes it. */
export function waysFor(rule, n, ways, { first = null, can = {} } = {}) {
  const { pool, or, with: rel } = rule.strikes[n];
  const fits = (way) => POOLS[pool](way, can) || Boolean(or && POOLS[or](way, can));
  const all = ways.filter(fits);
  if (!first || !rel) return all;
  if (rel === "same") return all.filter(({ key }) => key === first.key);
  if (rel === "rest") return all.filter(POOLS[pool](first, can) ? (way) => POOLS[or](way, can) : (way) => POOLS[pool](way, can));
  const others = all.filter(({ id }) => id !== first.id);
  return rule.needs && !POOLS[rule.needs](first, can) ? others.filter((way) => POOLS[rule.needs](way, can)) : others;
}

/** What each Strike is made with, from what was picked, or null when the creature has nothing for one of them. `waysOf(n)`: all the ways of whoever makes it. An agile weapon goes second. */
export function fillWays(rule, picked, waysOf, can = {}) {
  const at = (n, first) => waysFor(rule, n, waysOf(n), { first, can });
  const works = (first) => rule.strikes.every((_, n) => at(n, n ? first : null).length);
  const firsts = at(0, null).filter(works);
  const agileOther = (way) => rule.strikes[1]?.with === "other" && has(way, "agile") && firsts.some((other) => other.id !== way.id && !has(other, "agile"));
  const first = firsts.find(({ key }) => key === picked[0]) ?? firsts.find((way) => !agileOther(way)) ?? firsts[0];
  if (!first) return null;
  const filled = [first];
  for (let n = 1; n < rule.strikes.length; n += 1) {
    const ways = at(n, first);
    // The second of the two weapons is the same one every time.
    const paired = rule.strikes[n].with === "other" && n > 1 ? ways.find(({ key }) => key === filled[1].key) : null;
    filled.push(paired ?? ways.find(({ key }) => key === picked[n]) ?? ways.find(({ key }) => key === filled[n - 1].key) ?? ways.find((way) => has(way, "agile")) ?? ways[0]);
  }
  return filled;
}

/** The rule with a Strike more, where a feat allows it (Triple Shot). */
export const withMore = (rule) => ({ ...rule, strikes: [...rule.strikes, rule.strikes.at(-1)], all: [...rule.all, ...rule.more.options], penalty: rule.more.penalty });

/** Which penalty the `n`th Strike takes: 0, 1 or 2. `before`: attacks made before the activity; `partnerBefore`: those of a companion with a count of its own. */
export function mapOf(rule, n, before, partnerBefore = 0) {
  if (rule.strikes[n].who === "construct") return Math.min(2, partnerBefore);
  if (Array.isArray(rule.map)) return Math.min(2, Math.max(rule.map[n], before));
  if (rule.map === "flat") return Math.min(2, before);
  if (rule.map === "pairs") return Math.min(2, before + 2 * Math.floor(n / 2));
  return Math.min(2, before + rule.strikes.slice(0, n).filter(({ who }) => who !== "construct").length);
}

/** Whether the `n`th Strike counts toward the penalty of what comes after. */
export const countsAsAttack = (rule, n, counts = rule.counts ?? rule.strikes.length) => n < counts;

/** The roll options of the `n`th Strike, and what they change its roll by: { options, change }. `way`: what it is made with; `fresh`: its target wasn't the first one's. */
export function optionsOf(rule, n, way, { map = 0, fresh = false } = {}) {
  const options = [...(rule.all ?? []), ...(rule.options?.[n] ?? [])];
  let change = rule.penalty ?? 0;
  if (n === 1 && rule.second) options.push(rule.second);
  if (n === 1 && (rule.second || rule.clumsy) && !has(way, "agile")) change -= 2;
  if (n === 1 && rule.fresh && fresh) {
    options.push(rule.fresh);
    // Recharging Flurry: −4 and −8 instead of −5 and −10, or −3 and −6 instead of −4 and −8.
    change += map;
  }
  return { options, change };
}

/** The Strikes there isn't ammunition for: the first of them, or null. `strikes`: [{ n, uses, stack, left }], `stack` null for one that needs none. */
export function dryAt(rule, strikes) {
  const used = new Map();
  for (const { n, uses, stack, left } of strikes) {
    if (!uses || (rule.oneShot && n)) continue;
    const total = (used.get(stack) ?? 0) + uses;
    if (total > left) return n;
    used.set(stack, total);
  }
  return null;
}

/** Which hits are rolled together: [[n, …], …]. `hits`: [{ n, target }]. */
export function damageLots(rule, hits) {
  if (!rule.combine) return hits.map(({ n }) => [n]);
  const lots = new Map();
  for (const { n, target } of hits) lots.set(target, [...(lots.get(target) ?? []), n]);
  return [...lots.values()];
}

/* Damage, as the JSON of the system's rolls */

export const flavorsOf = (json) => String(json?.options?.flavor ?? "").split(",").map((flavor) => flavor.trim()).filter(Boolean);
const joined = (lists) => [...new Set(lists.flat())].join(",");

/** What two lots of damage have to share to be one: the kind. Persistent damage stays apart. `types`: every damage type. */
export function lotOf(json, types) {
  const flavors = flavorsOf(json);
  return flavors.includes("persistent") ? null : flavors.find((flavor) => types.has(flavor)) ?? "untyped";
}

/** The flavors of several lots that are now one: its kind first, then every material and trait. */
export const sharedFlavor = (jsons) => joined(jsons.map(flavorsOf));

/** One sum of several terms. */
export const sumOf = (terms) => terms.reduce((left, right) => ({ class: "ArithmeticExpression", options: {}, evaluated: true, operator: "+", operands: [left, right] }));

/** A term without its precision damage; null when it was nothing else. */
export function withoutPrecision(term) {
  if (flavorsOf(term).includes("precision")) return null;
  if (term.term) {
    const inner = withoutPrecision(term.term);
    return inner && { ...term, term: inner };
  }
  if (!term.operands) return term;
  const operands = term.operands.map(withoutPrecision);
  if (operands.every(Boolean)) return { ...term, operands };
  // "2 × precision" is nothing without it; of a sum, the other part stays.
  return term.operator === "+" ? operands.find(Boolean) ?? null : null;
}

/** Damage as another kind: Rebounding Assault's shot is the thrown weapon's. */
export function asType(json, type, types) {
  const flavors = flavorsOf(json);
  if (flavors.includes("persistent")) return json;
  const changed = { ...json, ...(flavors.length ? { options: { ...json.options, flavor: joined([flavors.map((flavor) => (types.has(flavor) ? type : flavor))]) } } : {}) };
  if (json.term) changed.term = asType(json.term, type, types);
  if (json.operands) changed.operands = json.operands.map((operand) => asType(operand, type, types));
  if (json.terms) changed.terms = json.terms.map((term) => (typeof term === "object" ? asType(term, type, types) : term));
  return changed;
}

// An activity of several Strikes under way, on the computer that started it: what each is made with and at whom, their
// rolls, and the damage. The rules are in domain/paired.js, the card in ui/paired.js. Nothing is spent until the first
// Strike is rolled: then the activity is posted and paid for, and its Strikes cost nothing more.
import { MODULE_ID } from "../constants.js";
import { isHit } from "../domain/attacks.js";
import { PAIRS, countsAsAttack, damageLots, dryAt, fillWays, mapOf, optionsOf, waysFor, withMore } from "../domain/paired.js";
import { setting } from "../settings.js";
import { MAX_AGE, rollsDamageItself } from "./attacks.js";
import { bondOf } from "./bond.js";
import { isActing, isTracking, readRecord } from "./economy-store.js";
import { flatOf, withFlatCheck } from "./flat-check.js";
import { strikeName } from "./hits.js";
import { REROLLED, after } from "./incoming.js";
import { rollMerged } from "./merged-damage.js";
import { strikeReady } from "./npc-weapons.js";
import { contextOf } from "./roll-facts.js";
import { isUntracked, runUntracked } from "./untracked.js";

/** On each Strike's roll: which one of which activity it is. A reroll keeps its options. */
const PART = "docker:pair:";
// PF2e Combater reads these: the activity has paid for this Strike, and one that is no attack for the penalty.
const INCLUDED = "combater:included";
const NO_MAP = "combater:no-map";

const list = (items) => [...(items?.values?.() ?? items ?? [])];
const slugOf = (item) => item.slug ?? game.pf2e.system.sluggify(item.name);
const turnNow = () => (game.combat?.started ? `${game.combat.id}:${game.combat.round}:${game.combat.combatant?.id}` : null);

/** By creature: the one under way. */
const open = new Map();
/** By creature and activity: the weapons picked last time. */
const last = new Map();
const changed = () => Hooks.callAll(`${MODULE_ID}.cards`);

/** Every way this creature can Strike now, thrown and other usages too: [{ key, strike, … }], as waysFor() reads them. */
export function waysOf(actor) {
  return (actor?.system?.actions ?? []).filter((strike) => strike?.type === "strike" && strike.visible !== false && strike.variants?.length && strikeReady(strike)).flatMap((strike) => [strike, ...list(strike.altUsages).filter((alt) => alt?.variants?.length && alt.ready !== false)].map((usage, at) => {
    const { item } = usage;
    const slug = usage.slug ?? strike.slug ?? "";
    const traits = item.system.traits.value ?? [];
    return {
      key: [item.id, slug, at].join(":"), id: `${item.id}:${slug}`, strike: usage, name: strikeName(strike), img: item.img ?? strike.imageUrl, traits,
      ranged: Boolean(item.isRanged), thrown: Boolean(item.isThrown), unarmed: traits.includes("unarmed"), fist: ["fist", "basic-unarmed"].includes(slug),
      group: item.group ?? null, base: item.baseType ?? null, hands: Number(item.handsHeld) || 1, reload: item.reload ?? null,
      stance: usage.origin?.type === "effect" || strike.origin?.type === "effect",
    };
  }));
}

const has = (actor, type, slug) => (actor.itemTypes?.[type] ?? []).some((item) => slugOf(item) === slug);
const canOf = (actor) => ({ monastic: has(actor, "feat", "monastic-weaponry"), archer: has(actor, "effect", "stance-monastic-archer-stance") });

/** The eidolon or companion that Strikes along, on this scene, or null. */
function partnerOf(actor, who) {
  const token = canvas.tokens?.placeables.find(({ actor: other }) => {
    const bond = other && other !== actor && !other.isDead ? bondOf(other) : null;
    return bond?.owner === actor && (who === "eidolon" ? bond.kind === "eidolon" : bond.kind === "minion" && other.system.traits?.value?.includes("construct"));
  });
  return token?.actor ?? null;
}

const makerOf = (state, n) => state.makers[n];
/** The ways of whoever makes the `n`th Strike; a stance's attacks first, as they are why it was entered. */
function choices(state, n) {
  const ways = waysOf(makerOf(state, n)).sort((a, b) => Number(b.stance) - Number(a.stance));
  // In this stance a bow is all there is.
  return n || !state.can.archer ? ways : ways.sort((a, b) => Number(b.group === "bow") - Number(a.group === "bow"));
}
const refill = (state) => fillWays(state.rule, state.picked, (n) => choices(state, n), state.can);

/** The first targets of this user, as far as the rule allows more than one. */
function aims(rule) {
  const targets = [...game.user.targets].filter(({ actor }) => actor && !actor.isDead);
  return rule.strikes.map((_, n) => (rule.target === "different" ? targets[n] : targets[0]) ?? null);
}

/**
 * Starts one for `item`, when this module knows it and the creature has what it takes: true, or false when it is to be used
 * as any other. `cost`: what it takes; `spend(more)`: posts and pays for it, null when that was called off, false when it was
 * disrupted; `pay(actor, options, run)`: counts a Strike that costs nothing.
 */
export function openPair(actor, item, { cost, spend, pay }) {
  const rule = PAIRS[item.slug];
  if (!rule || actor.type !== "character" || !setting("pairedStrikes") || !setting("incomingEnabled") || !setting("incomingShow")) return false;
  const makers = rule.strikes.map(({ who }) => (who ? partnerOf(actor, who) : actor));
  if (makers.some((maker) => !maker?.isOwner)) return false;
  const state = {
    id: foundry.utils.randomID(), actor, item, slug: item.slug, name: item.name, img: item.img, rule, cost, spend, pay, makers, can: canOf(actor),
    picked: last.get(`${actor.uuid}:${item.slug}`) ?? [], targets: aims(rule), before: null, base: null, partnerBase: 0, rolled: 0, paid: false, more: false,
    said: [], damaged: new Set(), untracked: isUntracked(actor), turn: turnNow(), at: Date.now(),
  };
  if (!refill(state)) return false;
  open.set(actor.uuid, state);
  changed();
  return true;
}

export function closePair(state) {
  if (open.get(state.actor.uuid) === state) open.delete(state.actor.uuid);
  changed();
}

/** Those under way: a turn ends them, and outside a fight time does. */
export function pairs(now = Date.now()) {
  for (const [key, state] of open) if (state.turn !== turnNow() || (!state.turn && now - state.at > MAX_AGE)) open.delete(key);
  return [...open.values()];
}

/** Whether an attack is shown on one of these cards here, rather than on one of its own. */
export const isPaired = (message) => {
  const id = after(contextOf(message)?.options, PART)?.split(":")[0];
  return Boolean(id) && pairs().some((state) => state.id === id);
};

/** Whether the turn's own count says how many attacks came before. */
export const countsItself = ({ actor, untracked }) => !untracked && isTracking(actor) && isActing(actor) && Boolean(setting("actionAutoSpend"));
const attacksOf = (actor) => (isTracking(actor) && isActing(actor) ? readRecord(actor).attacks ?? 0 : 0);

/** The attacks made before it: those of the turn, or what the user said. Fixed once the first Strike is rolled. */
export const attacksBefore = (state) => state.base ?? state.before ?? attacksOf(state.actor);

/** The weapons, targets and rolls as they stand: { ways, strikes: [{ n, way, choices, target, map, bonus, result }] }, or null when a weapon is gone. */
export function strikesOf(state) {
  const ways = refill(state);
  if (!ways && !state.rolled) return null;
  const before = attacksBefore(state);
  return state.rule.strikes.map((slot, n) => {
    const way = n < state.rolled ? state.made[n] : ways?.[n];
    if (!way) return { n, way: null, choices: [], target: null, map: 0, result: null };
    const partner = slot.who === "construct" ? (state.rolled ? state.partnerBase : attacksOf(makerOf(state, n))) : 0;
    const map = mapOf(state.rule, n, before, partner);
    const target = state.targets[n];
    const { options, change } = optionsOf(state.rule, n, way, { map, fresh: Boolean(target && target !== state.targets[0]) });
    const held = options.filter((option) => Object.values(makerOf(state, n).rollOptions ?? {}).some((domain) => domain[option]));
    const label = way.strike.variants[Math.min(map, way.strike.variants.length - 1)]?.label;
    const bonus = Number(String(label ?? "").replace("−", "-").match(/[+-]?\d+/)?.[0]);
    // Switched on by hand on the sheet, it is in the number already.
    return { n, way, choices: waysFor(state.rule, n, choices(state, n), { first: ways?.[0], can: state.can }), target, map, options, bonus: Number.isFinite(bonus) ? bonus + (held.length ? 0 : change) : null, result: resultOf(state, n) };
  });
}

/** The latest roll of the `n`th Strike: a reroll takes the first one's place. */
function resultOf(state, n) {
  if (n >= state.rolled) return null;
  const message = game.messages.contents.findLast((one) => [...(contextOf(one)?.options ?? [])].includes(`${PART}${state.id}:${n}`) && contextOf(one).type === "attack-roll");
  if (!message) return { message: null };
  const context = contextOf(message);
  return {
    message, outcome: context.outcome ?? null, total: message.rolls[0]?.total ?? null, dc: context.dc?.value ?? null, flat: flatOf(message),
    rerolled: Boolean(context.isReroll), rerolledWith: after(context.options, REROLLED), said: state.said[n] ?? null, damaged: state.damaged.has(n),
  };
}

/** How a Strike went as far as its card is to tell: `known` whether this user sees results. A failed flat check misses. */
export const outcomeOf = (result, known) => (!result?.message ? null : result.flat?.state === "failed" ? "failure" : known && result.outcome ? result.outcome : result.said);

/** The hits whose damage is still to be rolled, those that go together in one list: [[n, …], …]. */
export function lotsOf(state, strikes, known) {
  if (state.rolled < state.rule.strikes.length || rollsDamageItself() || strikes.some(({ result }) => result?.flat?.state === "open" && isHit(outcomeOf(result, known)))) return [];
  const hits = strikes.filter(({ result }) => isHit(outcomeOf(result, known))).map(({ n, target }) => ({ n, target: target?.id ?? null }));
  return damageLots(state.rule, hits).filter((lot) => lot.some((n) => !state.damaged.has(n)));
}

/* What the user picks */

export function pickWay(state, n, key) {
  const was = refill(state);
  state.picked = [...was.map((way) => way.key)];
  // The other weapon of a pair changes places with it.
  if (state.rule.strikes[1].with && !n) state.picked = state.picked.map((one) => (one === key ? was[0].key : one));
  state.picked[n] = key;
  changed();
}

export function pickTarget(state, n, token) {
  if (state.rule.target === "same") state.targets = state.targets.map((old, at) => (at < state.rolled ? old : token));
  else {
    // The Strikes after it aimed at the same creature go along.
    const old = state.targets[n];
    const follow = state.rule.target === "any";
    state.targets = state.targets.map((one, at) => (at === n || (follow && at > n && one === old) ? token : one));
  }
  changed();
}

export function sayBefore(state, n) {
  state.before = n;
  changed();
}

/** Where players can't see results: what the GM said it did. */
export function sayOutcome(state, n, outcome) {
  state.said[n] = state.said[n] === outcome ? null : outcome;
  changed();
}

/** Double Shot with Triple Shot: whether it is three. */
export const mayAddMore = ({ actor, rule, more, rolled }) => Boolean(!rolled && (more || (rule.more && has(actor, "feat", rule.more.feat))));
export function toggleMore(state) {
  const base = PAIRS[state.slug];
  state.more = !state.more;
  state.rule = state.more ? { ...withMore(base), target: base.more.target } : base;
  state.makers = state.rule.strikes.map(() => state.actor);
  state.targets = state.rule.strikes.map((_, n) => state.targets[n] ?? (state.more ? state.targets[0] : null) ?? null);
  changed();
}

/* Rolling */

/** Graceful Poise: Double Slice with an agile second weapon is one attack. */
const attacksCounted = (state, ways) => (state.slug === "double-slice" && has(state.actor, "effect", "stance-graceful-poise") && ways[1].traits.includes("agile") ? 1 : undefined);

const guards = new Set();
let unguard = null;
/**
 * Runs `use`, a roll with these `options`, with the sheet's own switches for them left out of it: PF2e takes a passed
 * option away again while its switch is off (Double Shot, Bullet Split). Nothing is switched on the sheet.
 */
async function withSwitches(actor, options, use) {
  const about = (rule) => rule.toggleable && options.some((option) => option === rule.option || option.startsWith(`${rule.option}:`));
  const kind = (actor.rules ?? []).find((rule) => rule.key === "RollOption" && about(rule))?.constructor.prototype;
  if (!kind) return use();
  // On the class: the system rolls with a copy of the creature.
  const guard = (rule) => rule.actor?.uuid === actor.uuid && about(rule);
  if (!guards.size) {
    const before = kind.beforeRoll;
    kind.beforeRoll = function beforeRoll(...args) {
      return [...guards].some((one) => one(this)) ? undefined : before.apply(this, args);
    };
    unguard = () => (kind.beforeRoll = before);
  }
  guards.add(guard);
  try {
    return await use();
  } finally {
    guards.delete(guard);
    if (!guards.size) unguard();
  }
}

/** Runs `use` with every target off-guard to this creature, as a feint makes it, sneak attacks included. */
async function withOffGuard(actor, on, use) {
  if (!on) return use();
  const effects = actor.synthetics.ephemeralEffects;
  const give = async () => game.pf2e.ConditionManager.getCondition("off-guard").toObject();
  const domains = ["strike-attack-roll", "strike-damage"];
  for (const domain of domains) (effects[domain] ??= { target: [], origin: [] }).target.push(give);
  try {
    return await use();
  } finally {
    for (const domain of domains) effects[domain].target = effects[domain].target.filter((one) => one !== give);
  }
}

/** Says so when a Strike lacks ammunition, as the system would, but before the actions are spent. */
function runsDry(state) {
  const ways = refill(state) ?? [];
  const at = dryAt(state.rule, ways.map(({ id, strike: { item } }, n) => {
    const { ammo } = item;
    const left = ammo?.isOfType?.("ammo") && ammo.uses?.max > 1 ? ammo.uses.value : ammo?.quantity;
    return { n, uses: item.system.ammo?.builtIn ? 0 : Number(item.system.expend) || 0, stack: ammo?.id ?? id, left: left ?? 0 };
  }));
  if (at === null) return false;
  const { item } = ways[at].strike;
  ui.notifications.warn(game.i18n.format(`PF2E.Strike.Ranged.${item.ammo ? "InsufficientAmmo" : "NoAmmo"}`, { weapon: item.name, actor: state.actor.name }));
  return true;
}

/** Posts and pays for the activity, once. False when it didn't happen. */
async function start(state) {
  if (state.paid) return true;
  if (runsDry(state)) return false;
  const before = attacksBefore(state);
  const partner = state.makers.find((maker) => maker !== state.actor);
  const partnerBase = partner ? attacksOf(partner) : 0;
  const done = await state.spend(state.more ? state.rule.more.cost : 0);
  // Disrupted: it is spent, and nothing comes of it.
  if (done === false) closePair(state);
  if (!done) return false;
  Object.assign(state, { paid: true, base: before, partnerBase, made: [] });
  last.set(`${state.actor.uuid}:${state.slug}`, refill(state)?.map(({ key }) => key) ?? []);
  return true;
}

/** Only posts it and spends its actions: its Strikes are rolled by hand. */
export async function onlySpend(state) {
  closePair(state);
  await inScope(state, () => state.spend(0));
}

const inScope = (state, use) => (state.untracked ? runUntracked(state.actor, use) : use());

/** Rolls the next Strike. False when it wasn't rolled: a window was closed, or it is out of range. */
export const rollNext = (state, event) => inScope(state, async () => {
  if (!(await start(state))) return false;
  const n = state.rolled;
  const { way, target, map, options } = strikesOf(state)?.[n] ?? {};
  if (!way) return false;
  const maker = makerOf(state, n);
  const counts = countsAsAttack(state.rule, n, attacksCounted(state, refill(state)) ?? undefined);
  if (target && !target.destroyed) target.setTarget(true, { releaseOthers: true });
  const all = [...options, `${PART}${state.id}:${n}`, INCLUDED, ...(counts ? [] : [NO_MAP])];
  const fire = () => withSwitches(maker, options, () => way.strike.variants[Math.min(map, way.strike.variants.length - 1)].roll({ event, options: all, ...(target ? { target } : {}), ...(state.rule.oneShot && n ? { consumeAmmo: false } : {}) }));
  // Shown from the moment it is in the chat: before that, its attack would have a card of its own.
  state.made[n] = way;
  const result = await state.pay(maker, { attack: counts, label: way.name, kind: maker === state.actor ? "strike" : null }, () => withFlatCheck(maker, () => withOffGuard(maker, state.rule.offGuard?.includes(n), fire)));
  if (!result) return false;
  state.rolled = n + 1;
  state.at = Date.now();
  changed();
  return true;
});

/** Rolls the damage of the hits in `lot`: as one roll when they are several. */
export async function rollLot(state, lot, event, known) {
  const strikes = strikesOf(state);
  const hits = lot.map((n) => {
    const { way, options, result, target } = strikes[n];
    const maker = makerOf(state, n);
    // As it is now: what the actor had when it was rolled may be prepared anew since.
    const strike = waysOf(maker).find(({ key }) => key === way.key)?.strike ?? way.strike;
    const context = contextOf(result.message);
    const roll = (more = []) => withOffGuard(maker, state.rule.offGuard?.includes(n), () => withSwitches(maker, options, () => strike[outcomeOf(result, known) === "criticalSuccess" ? "critical" : "damage"]({
      event, options: [...options, ...more], altUsage: context.altUsage ?? null, mapIncreases: context.mapIncreases ?? null, checkContext: context, target: result.message.target?.token?.object ?? target ?? null,
    })));
    return { name: way.name, roll };
  });
  const { bonus, once, retype } = state.rule;
  const done = hits.length > 1 ? await rollMerged(hits, { name: state.name, img: state.img, once, retype, bonus: bonus?.hits === hits.length ? bonus.formula : null }) : await hits[0].roll();
  if (done) for (const n of lot) state.damaged.add(n);
  changed();
  return done;
}

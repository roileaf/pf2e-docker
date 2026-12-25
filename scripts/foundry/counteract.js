// Counteracting something already there (Dispel Magic, Clear Mind, Cleanse Affliction…) with the system: what a creature
// has on it, where that came from, what the check is rolled with, and the check. The rules are in domain/counter.js,
// the windows in ui/counteract-window.js.
import { I18N } from "../constants.js";
import { counterScope, rankOfLevel } from "../domain/counter.js";
import { counterText, widenScope } from "../domain/counter-text.js";
import { levelDc } from "../domain/medicine.js";
import { COUNTER_SLUGS, note, verdicts } from "./counter.js";
import { patientsOf, tokenOf } from "./medicine.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Counteract.${key}`, data) : game.i18n.localize(`${I18N}.Counteract.${key}`));
const esc = (text) => foundry.utils.escapeHTML(String(text ?? ""));
const slugOf = (item) => item?.slug ?? item?.system?.slug ?? "";
const AFFLICTIONS = ["curse", "disease", "poison"];
const isAn = (item, ...types) => types.includes(item?.type);
const traitsOf = (item) => [...(item?.system?.traits?.value ?? [])];

/** The item an effect came from, when it can still be found. */
function causeOf(item) {
  const uuid = item.system?.context?.origin?.item;
  return uuid ? fromUuidSync(uuid) : null;
}

/** Whether `item` is a spell's effect. The system's own mark is missing on some made from its compendium. */
const isSpellEffect = (item) => Boolean(item.fromSpell) || slugOf(item).startsWith("spell-effect-") || causeOf(item)?.type === "spell";

/** Its name without the system's "Spell Effect: ". */
const nameOf = (item) => (slugOf(item).startsWith("spell-effect-") ? item.name.replace(/^[^:]+:\s*/, "") : item.name);

/**
 * What put `item` on the creature: the effect that grants a condition, the condition that grants another, or the item
 * itself. `natural`: it comes from the creature's own feats, gear or abilities.
 */
function rootOf(item) {
  const { actor } = item;
  const seen = new Set();
  let at = item;
  while (at && !seen.has(at.id)) {
    seen.add(at.id);
    const id = at.system?.references?.parent?.id ?? at.flags?.pf2e?.grantedBy?.id;
    const parent = id ? actor.items.get(id) ?? actor.conditions?.get?.(id) : null;
    if (!parent) break;
    if (!isAn(parent, "effect", "condition", "affliction")) return { root: at, natural: true };
    at = parent;
  }
  return { root: at, natural: false };
}

/** Whether this user may know of `item`: never what the GM keeps unidentified; else all of it on their own creatures, and what its token shows on others. */
function isKnown(item) {
  const { actor } = item;
  if (game.user.isGM) return true;
  if (item.isIdentified === false || item.system?.unidentified) return false;
  if (actor.isOwner) return true;
  if (item.type === "effect") return item.system.tokenIcon?.show !== false;
  return actor.hasPlayerOwner || !game.settings.get(game.system.id, "metagame_secretCondition");
}

/** An effect's traits with those of what made it: a spell's effect often has none of its own. */
const allTraits = (item) => new Set([...traitsOf(item), ...traitsOf(causeOf(item))]);
// Frightened says nothing of its own about being fear.
const FEAR = ["fear", "emotion", "mental"];

/** What on `actor` falls within `scope` (domain/counter.js): { uuid, name, img }, `uuid` being what ends with it. */
export function counterables(actor, scope) {
  const effects = [...(actor.itemTypes?.effect ?? []), ...(actor.itemTypes?.affliction ?? [])].filter((effect) => !effect.isExpired);
  const conditions = [...(actor.itemTypes?.condition ?? [])].filter((condition) => condition.active !== false);
  const isAffliction = (item) => item.type === "affliction" || traitsOf(item).some((trait) => AFFLICTIONS.includes(trait));
  let found;
  if (scope.kind === "spell") found = effects.filter(isSpellEffect);
  else if (scope.kind === "affliction") found = effects.filter((effect) => traitsOf(effect).some((trait) => scope.traits.includes(trait)));
  else if (scope.kind === "condition") {
    found = conditions.filter((condition) => {
      if (!scope.slugs.includes(slugOf(condition))) return false;
      const { root, natural } = rootOf(condition);
      return !natural && !isAffliction(root);
    });
  } else if (scope.kind === "text" && !scope.any) {
    // Read from a feat's or an item's text: any of what it names.
    const fits = (item) => scope.traits?.some((trait) => allTraits(item).has(trait));
    found = [
      ...effects.filter((effect) => fits(effect) || (scope.spell && isSpellEffect(effect))),
      ...conditions.filter((condition) => {
        const { root, natural } = rootOf(condition);
        if (natural) return false;
        if (scope.slugs?.includes(slugOf(condition))) return true;
        // One that comes with an effect is on the list as that effect.
        return root === condition && (fits(condition) || (slugOf(condition) === "frightened" && FEAR.some((trait) => scope.traits?.includes(trait))));
      }),
    ];
  } else found = [...effects, ...conditions.filter((condition) => rootOf(condition).root === condition && !rootOf(condition).natural)];
  return found.filter(isKnown).map((item) => ({ uuid: rootOf(item).root.uuid, name: nameOf(item), img: item.img }));
}

/** The creatures to pick from: those targeted, then the creature itself and its side, as far as they have something. */
export function counterTargets(actor, scope) {
  return patientsOf({ token: tokenOf(actor), name: actor.name })
    .map(({ token, name, img, targeted }) => ({ id: token.id, name, img, targeted, things: counterables(token.actor, scope) }))
    .filter((who) => who.targeted || who.things.length);
}

/**
 * What the GM starts from for the item at `uuid`: { name, from, rank, dc, worse }. A spell's effect has its spell's
 * rank and its caster's DC; anything else goes by its level, or by who it came from.
 */
export function counterSource(uuid) {
  const item = uuid ? fromUuidSync(uuid) : null;
  if (!item?.actor) return null;
  const origin = item.origin && item.origin !== item.actor ? item.origin : null;
  const spell = causeOf(item);
  const isSpell = isSpellEffect(item);
  const level = isAn(item, "effect", "affliction") ? Number(item.system.level?.value) : NaN;
  const rank = Number.isFinite(level) ? (isSpell ? level : rankOfLevel(level)) : origin ? rankOfLevel(origin.level) : null;
  const caster = origin ?? (isSpell ? item.origin : null);
  const own = spell?.type === "spell" ? spell.spellcasting?.statistic?.dc?.value : null;
  const best = isSpell ? Math.max(0, ...[...(caster?.spellcasting?.regular ?? [])].map((entry) => Number(entry.statistic?.dc?.value) || 0)) : 0;
  return {
    name: nameOf(item),
    from: caster?.name ?? null,
    rank,
    dc: Number(own) || best || (origin ? levelDc(origin.level) : null),
    worse: Boolean(spell?.traits?.has?.("impossible")),
  };
}

/** What a check of the creature's own can be rolled with: { key, label, mod, check? }. `skills`: only these skills. */
export function counterChecks(actor, skills = null) {
  const skill = (slug) => {
    const statistic = actor.skills?.[slug];
    return statistic ? [{ key: slug, label: statistic.label, mod: statistic.mod, check: statistic.check }] : [];
  };
  if (skills) return skills.flatMap(skill).sort((a, b) => b.mod - a.mod);
  const entries = [...(actor.spellcasting?.regular ?? [])].flatMap((entry) => {
    const check = entry.counteraction?.check;
    return check ? [{ key: `entry:${entry.id}`, label: entry.name, mod: check.mod, check }] : [];
  });
  const classDc = Number(actor.classDC?.dc?.value ?? actor.system?.attributes?.classDC?.value);
  const own = Number.isFinite(classDc) && classDc > 0 ? [{ key: "class-dc", label: say("ClassDc"), mod: classDc - 10 }] : [];
  return [...entries, ...own, ...["occultism", "religion", "medicine"].flatMap(skill)];
}

const bestDc = (actor) => Math.max(0, ...[...(actor.spellcasting?.regular ?? [])].map((entry) => Number(entry.statistic?.dc?.value) || 0));

/** The checks a text names (domain/counter-text.js), as counterChecks() gives them, best first. */
function namedChecks(actor, item, names) {
  const all = counterChecks(actor);
  const from = (key, statistic) => (statistic?.check ? [{ key, label: statistic.label, mod: statistic.mod ?? statistic.check.mod, check: statistic.check }] : []);
  return names.flatMap((name) => {
    if (name.startsWith("fixed:")) return [{ key: name, label: item.name, mod: Number(name.slice(6)) }];
    if (name.startsWith("lore:")) return from(name, actor.skills?.[`${name.slice(5)}-lore`]);
    if (name === "class-dc") return all.filter((check) => check.key === name);
    if (name === "spell-dc") return bestDc(actor) ? [{ key: name, label: say("SpellDc"), mod: bestDc(actor) - 10 }] : [];
    if (name === "spell") return all.filter((check) => check.key.startsWith("entry:"));
    if (name === "perception") return from(name, actor.perception);
    if (name === "will" || name === "fortitude") return from(name, actor.saves?.[name]);
    if (name === "attack") {
      const strikes = [...(actor.system?.actions ?? [])].filter((strike) => strike.type === "strike" && strike.ready !== false && Number.isFinite(strike.totalModifier));
      return strikes.map((strike, i) => ({ key: `attack:${i}`, label: strike.label, mod: strike.totalModifier }));
    }
    return counterChecks(actor, [name]);
  }).sort((a, b) => b.mod - a.mod);
}

/** The DCs something may have to counteract, best first: { key, label, dc }. */
export function counterDcs(actor) {
  const classDc = Number(actor.classDC?.dc?.value ?? actor.system?.attributes?.classDC?.value) || 0;
  return [{ key: "spell", label: say("OwnSpellDc"), dc: bestDc(actor) }, { key: "class", label: say("OwnClassDc"), dc: classDc }].filter(({ dc }) => dc > 0).sort((a, b) => b.dc - a.dc);
}

// Feats whose text only adds to what another counteracts.
const WIDER = {
  mercy: ["greater-mercy", "affliction-mercy"],
  "invigorating-elixir": ["improved-invigorating-elixir", "supreme-invigorating-elixir"],
  "merciful-elixir": ["greater-merciful-elixir"],
};
// These have windows of their own.
const OWN_WINDOW = new Set([...COUNTER_SLUGS, "treat-condition"]);

/**
 * What a feat, spell or item says about counteracting, ready for the window: { scope, checks, rank, repeat, opposed }.
 * Null when it makes no such check. Without a rank of its own, an item goes by its level and a feat by the creature's.
 */
export function counterUse(actor, item) {
  const slug = slugOf(item);
  if (OWN_WINDOW.has(slug)) return null;
  const said = counterText(item.system?.description?.value);
  if (!said) return null;
  const physical = Boolean(item.isOfType?.("physical"));
  const own = item.type === "spell" ? item.rank : rankOfLevel(physical || said.rank === "item" ? item.level ?? actor.level : actor.level);
  const base = Number.isInteger(said.rank) && item.type !== "spell" ? said.rank : own;
  let scope = { kind: "text", ...said.scope };
  for (const feat of actor.itemTypes?.feat ?? []) if (WIDER[slug]?.includes(slugOf(feat))) scope = widenScope(scope, feat.system.description.value);
  if (said.casts) scope = counterScope(said.casts, base) ?? { kind: "any" };
  const named = namedChecks(actor, item, said.with);
  return { scope, checks: named.length ? named : counterChecks(actor), rank: base + said.higher, repeat: said.repeat, opposed: said.opposed };
}

/**
 * Something coming at `actor`, `who` by name, has to counteract what protects them: the GM rolls, with its modifier. `incoming`: { name,
 * rank, mod }, `guard`: { by, rank, dc }.
 */
export function rollAgainst(actor, who, incoming, guard, event = null) {
  const { Check, CheckModifier, Modifier } = game.pf2e;
  const check = new CheckModifier("counteract", { modifiers: [new Modifier({ slug: "base", label: incoming.name, modifier: incoming.mod, type: "untyped" })] });
  const line = `<span class="docker-counter-why">${esc(say("LineOn", { by: guard.by, rank: guard.rank, who }))}</span>`;
  const notes = [note(`${verdicts({ name: incoming.name, rank: guard.rank }, incoming.rank, { against: true })}${line}`)];
  // The system wants a creature on one side of it: whoever is being protected, as the roller may be a trap or a spell.
  const target = { actor, token: tokenOf(actor)?.document ?? null, self: false, statistic: null, item: null, modifiers: [] };
  return Check.roll(check, { target, type: "check", title: game.i18n.format(`${I18N}.Counter.CheckLabel`, { name: guard.by }), dc: { value: guard.dc, visibility: "gm" }, domains: ["check", "counteract-check"], options: new Set(["counteract"]), notes }, event);
}

/**
 * Rolls the counteract check. `source`: { by, rank, check } from a statistic, or { by, rank, mod, label } for a number.
 * `target`: { name, rank, dc, worse }; `on`: the creature's name. Null when the roll dialog was closed.
 */
export async function rollCounteract(actor, source, target, { on = "", uuid = null, suppress = false, stage = false, event = null } = {}) {
  const line = say(on ? "LineOn" : "Line", { by: source.by, rank: source.rank, who: on });
  const why = (text) => `<span class="docker-counter-why">${esc(text)}</span>`;
  const notes = [note(`${verdicts(target, source.rank, { suppress, uuid, spell: false })}${why(line)}${stage ? why(say("Stage")) : ""}`)];
  const label = game.i18n.format(`${I18N}.Counter.CheckLabel`, { name: target.name });
  const dc = { value: target.dc, visibility: "gm" };
  if (source.check) return source.check.roll({ dc, label, extraRollOptions: ["counteract"], extraRollNotes: notes, event });
  const { Check, CheckModifier, Modifier } = game.pf2e;
  const check = new CheckModifier("counteract", { modifiers: [new Modifier({ slug: "base", label: source.label, modifier: source.mod, type: "untyped" })] });
  return Check.roll(check, { actor, type: "check", title: label, dc, domains: ["check", "counteract-check"], options: new Set(["counteract"]), notes }, event);
}

// The damage of several hits as one roll in the chat, so resistances and weaknesses count once: Flurry of Blows, Double
// Slice. Each hit's damage is rolled by the system, with everything it adds, and kept out of the chat; then one message is
// posted with all of it.
import { MODULE_ID } from "../constants.js";
import { asType, lotOf, sharedFlavor, sumOf, withoutPrecision } from "../domain/paired.js";
import { contextOf } from "./roll-facts.js";

/** On the message: { name, img, parts: [{ name, total, critical }] }. */
const FLAG = "merged";
export const mergedOf = (message) => message?.flags?.[MODULE_ID]?.[FLAG] ?? null;

const types = () => new Set(Object.keys(CONFIG.PF2E.damageTypes));
const deepClone = (data) => JSON.parse(JSON.stringify(data));

/** What `run` would have posted as damage with the roll option `tag`: [{ message, options }]. */
async function kept(tag, run) {
  const found = [];
  const hook = Hooks.on("preCreateChatMessage", (message, _data, options) => {
    const context = contextOf(message);
    if (context?.type !== "damage-roll" || ![...(context.options ?? [])].includes(tag)) return undefined;
    found.push({ message, options });
    return false;
  });
  try {
    await run();
  } finally {
    Hooks.off("preCreateChatMessage", hook);
  }
  return found;
}

/** An instance of damage from its JSON, its total reckoned anew. */
function instanceFrom(Instance, json, term, flavor) {
  // The system's own kinds of term, or a plain die, which only the core knows.
  const Term = CONFIG.Dice.termTypes[term.class] ?? foundry.dice.terms.RollTerm;
  return Instance.fromTerms([Term.fromData(term)], { ...deepClone(json.options ?? {}), flavor });
}

const amount = (instances) => instances.reduce((sum, { total }) => sum + (total || 0), 0);

/** One damage roll from several. `once`: precision damage from only the roll that has the most; `retype`: all of it of the first one's kind; `bonus`: a formula to add. */
async function merge(rolls, { once = false, retype = false, bonus = null } = {}) {
  const DamageRoll = rolls[0].constructor;
  const Pool = rolls[0].terms[0].constructor;
  const Instance = rolls[0].instances[0].constructor;
  const known = types();
  const kind = lotOf(rolls[0].instances[0].toJSON(), known);
  let lots = rolls.map((roll) => roll.instances.map((instance) => instance.toJSON()));
  if (retype && known.has(kind)) lots = lots.map((lot) => lot.map((json) => asType(json, kind, known)));
  const build = (json) => instanceFrom(Instance, json, json.terms[0], json.options?.flavor);
  if (once) {
    const bare = lots.map((lot) => lot.flatMap((json) => {
      const term = json.options?.flavor?.includes("persistent") ? json.terms[0] : withoutPrecision(json.terms[0]);
      return term ? [{ ...json, terms: [term] }] : [];
    }));
    const extra = lots.map((lot, at) => amount(lot.map(build)) - amount(bare[at].map(build)));
    const most = extra.indexOf(Math.max(...extra));
    lots = lots.map((lot, at) => (at === most ? lot : bare[at]));
  }
  if (bonus) {
    const roll = await new DamageRoll(bonus.replace("{type}", known.has(kind) ? kind : "untyped")).evaluate();
    lots.push(roll.instances.map((instance) => instance.toJSON()));
  }
  const byKind = new Map();
  for (const [at, json] of lots.flat().entries()) {
    const key = lotOf(json, known) ?? `apart-${at}`;
    byKind.set(key, [...(byKind.get(key) ?? []), json]);
  }
  const instances = [...byKind.values()].map((jsons) => instanceFrom(Instance, jsons.find(({ options }) => options?.critRule) ?? jsons[0], jsons.length > 1 ? sumOf(jsons.map(({ terms }) => terms[0])) : jsons[0].terms[0], sharedFlavor(jsons)));
  const best = rolls.reduce((a, b) => ((b.options.degreeOfSuccess ?? 0) > (a.options.degreeOfSuccess ?? 0) ? b : a));
  const options = deepClone(best.options);
  options.bypass = bypassOf(rolls);
  // What each part of the formula comes from, one hit after the other.
  const DEGREES = ["criticalFailure", "failure", "success", "criticalSuccess"];
  const said = options.damage?.damage?.breakdown;
  if (said) said[DEGREES[options.degreeOfSuccess]] = rolls.flatMap((roll) => roll.options.damage?.damage?.breakdown?.[DEGREES[roll.options.degreeOfSuccess]] ?? []);
  return DamageRoll.fromTerms([Pool.fromRolls(instances)], options);
}

/** What any of the hits gets past. */
function bypassOf(rolls) {
  const all = rolls.map((roll) => roll.options.bypass).filter(Boolean);
  const from = (part, list) => all.flatMap((bypass) => bypass[part]?.[list] ?? []);
  return { immunity: { ignore: from("immunity", "ignore"), downgrade: from("immunity", "downgrade"), redirect: from("immunity", "redirect") }, resistance: { ignore: from("resistance", "ignore"), redirect: from("resistance", "redirect") } };
}

/** The head of the first message under the activity's name, everyone's traits, then the notes of each. */
function flavorOf(messages, name) {
  const parts = messages.map(({ flavor }) => {
    const box = document.createElement("template");
    box.innerHTML = flavor;
    return box.content;
  });
  const [first, ...others] = parts;
  const title = first.querySelector("h4 strong");
  if (title) title.textContent = name;
  const tags = first.querySelector(".tags");
  const had = new Set([...(tags?.children ?? [])].map((tag) => tag.textContent.trim()));
  const said = new Set([...first.children].map((el) => el.outerHTML));
  for (const part of others) {
    for (const tag of part.querySelectorAll(".tags > .tag")) {
      if (had.has(tag.textContent.trim())) continue;
      had.add(tag.textContent.trim());
      tags?.append(tag);
    }
    for (const el of [...part.children]) {
      if (el.matches("h4, .tags, hr") || said.has(el.outerHTML)) continue;
      said.add(el.outerHTML);
      first.append(el);
    }
  }
  const box = document.createElement("div");
  box.append(first);
  return box.innerHTML;
}

/**
 * Rolls several hits' damage and posts it as one message. `hits`: [{ name, roll }], `roll(options)` rolling one with these
 * roll options added. Null when one of them wasn't rolled: a window was closed.
 */
export async function rollMerged(hits, { name, img, ...how }) {
  const tag = `docker:merged:${foundry.utils.randomID()}`;
  const found = [];
  for (const hit of hits) {
    const [one] = await kept(tag, () => hit.roll([tag]));
    if (!one) return null;
    found.push(one);
  }
  const messages = found.map(({ message }) => message);
  const rolls = messages.map((message) => message.rolls[0]);
  const roll = await merge(rolls, how);
  const at = Math.max(0, rolls.findIndex(({ options }) => options.degreeOfSuccess === roll.options.degreeOfSuccess));
  const source = messages[at].toObject();
  delete source._id;
  const context = contextOf(source);
  context.options = [...new Set(messages.flatMap((message) => [...(contextOf(message).options ?? [])]))].filter((option) => option !== tag);
  source.flavor = flavorOf([messages[at], ...messages.filter((_, i) => i !== at)], name);
  source.content = String(roll.total);
  source.rolls = [roll, ...messages.flatMap((message) => message.rolls.slice(1))];
  source.flags[MODULE_ID] = { ...source.flags[MODULE_ID], [FLAG]: { name, img, parts: rolls.map((one, i) => ({ name: hits[i].name, total: one.total, critical: one.options.degreeOfSuccess === 3 })) } };
  return messages[at].constructor.create(source, found[at].options.messageMode ? { messageMode: found[at].options.messageMode } : {});
}

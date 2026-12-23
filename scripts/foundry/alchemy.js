// Quick Alchemy, and the investigator's Quick Tincture: the system says what each can make and which vials it uses up;
// this makes it, as the system's own picker does, and keeps on the item how long it stays potent.
import { I18N, MODULE_ID } from "../constants.js";
import { actionGlyph, itemCost } from "../domain/glyphs.js";
import { isExpired, potency } from "../domain/potency.js";
import { setting } from "../settings.js";
import { isActing, isTracking, turnFor } from "./economy-store.js";
import { itemView } from "./gear.js";
import { runUntracked } from "./untracked.js";
import { pay } from "./use.js";

const FLAG = "potent";
const QUICK_ALCHEMY = "quick-alchemy";
const VIALS = "versatile-vials";
const say = (key, data) => globalThis.game?.i18n?.format?.(`${I18N}.Dock.Alchemy.${key}`, data) ?? key;
const has = (item, trait) => (item.system?.traits?.value ?? []).includes(trait);
const owns = (actor, slug) => [...(actor.itemTypes?.feat ?? [])].some((feat) => feat.slug === slug);

/** The actions of this creature that make something on the spot, Quick Alchemy first: it makes what the others do, and it lasts longer. */
export function brewActions(actor) {
  const found = [...(actor?.itemTypes?.action ?? []), ...(actor?.itemTypes?.feat ?? [])].filter((item) => item.crafting && !item.suppressed);
  return found.sort((a, b) => (b.slug === QUICK_ALCHEMY) - (a.slug === QUICK_ALCHEMY));
}

const KINDS = ["bomb", "elixir", "mutagen", "poison", "ammo"];
/** Which group a formula is listed in. A mutagen is an elixir too, but is looked for as a mutagen. */
export function brewKind(item) {
  if (item.type === "weapon" && (item.group === "bomb" || has(item, "bomb"))) return "bomb";
  if (item.type === "ammo") return "ammo";
  return ["mutagen", "elixir", "poison"].find((trait) => has(item, trait)) ?? "other";
}
const kindOrder = (kind) => KINDS.indexOf(kind) + 1 || KINDS.length + 1;

const combatNow = (combat) => (combat?.started ? { id: combat.id, round: combat.round, turn: combat.turn ?? 0, order: combat.turns.map((c) => c.id) } : null);
/** Whether something made on the spot has lost its potency. False for everything else. */
export function hasExpired(item) {
  const kept = item.flags?.[MODULE_ID]?.[FLAG];
  return Boolean(kept) && isExpired(kept, { combat: combatNow(game.combats?.get(kept.combat)), time: game.time?.worldTime ?? 0 });
}
const madeHere = (actor) => [...(actor.inventory?.contents ?? [])].filter((item) => item.flags?.[MODULE_ID]?.[FLAG] && item.quantity > 0);

// What was listed last, for its card on hover (ui/details.js).
const listed = new Map();
export const formulaItem = (uuid) => listed.get(uuid) ?? null;

// Double Brew: the turn in which one item was made, so the second takes no action. By creature; this user's only.
const brewing = new Map();
const turnMark = (actor) => {
  const combat = turnFor(actor)?.combatant?.combat ?? globalThis.game?.combat;
  return combat ? `${combat.id}:${combat.round}:${combat.turn}` : "";
};
const canDouble = (actor) => owns(actor, "double-brew") && isTracking(actor) && setting("actionAutoSpend") && isActing(actor);
const secondDue = (actor) => canDouble(actor) && brewing.get(actor.uuid) === turnMark(actor);
/** Make the next item part of the last Quick Alchemy, or not. */
export function toggleSecond(actor) {
  if (secondDue(actor)) brewing.delete(actor.uuid);
  else brewing.set(actor.uuid, turnMark(actor));
}

const vialRule = (actor) => actor.synthetics?.resources?.versatileVials ?? null;
const makesVials = (action) => action.slug === QUICK_ALCHEMY && action.crafting.resource === VIALS;

/** What the Quick Alchemy view shows, or null for a creature without it. The formulas only when it is `open`: they are fetched. */
export async function alchemyData(actor, { open = false } = {}) {
  const actions = brewActions(actor);
  if (!actions.length) return null;
  if (!open) return { groups: null };
  listed.clear();
  const stock = actor.getResource?.(actions[0].crafting.resource ?? "") ?? null;
  const formulas = [];
  for (const action of actions) {
    const { resource } = action.crafting;
    const left = resource ? actor.getResource(resource)?.value ?? 0 : null;
    for (const { item, batchSize } of await action.crafting.getValidFormulas()) {
      if (listed.has(item.uuid)) continue;
      listed.set(item.uuid, item);
      formulas.push({ uuid: item.uuid, by: action.id, name: item.name, img: item.img, level: item.level ?? 0, kind: brewKind(item), batch: batchSize ?? 1, none: left === 0, glyph: actionGlyph(itemCost(action)) });
    }
  }
  formulas.sort((a, b) => kindOrder(a.kind) - kindOrder(b.kind) || b.level - a.level || a.name.localeCompare(b.name));
  const free = actions.find(makesVials);
  const vial = free && vialRule(actor)?.itemUUID ? await fromUuid(vialRule(actor).itemUUID) : null;
  if (vial) listed.set(vial.uuid, vial);
  const made = madeHere(actor);
  return {
    vials: stock ? { label: stock.label, value: stock.value, max: stock.max } : null,
    level: Math.max(...actions.map((action) => action.crafting.maxItemLevel ?? 0)),
    vial: vial ? { by: free.id, uuid: vial.uuid, img: vial.img, glyph: actionGlyph(itemCost(free)) } : null,
    second: canDouble(actor) ? secondDue(actor) : null,
    groups: [...new Set(formulas.map(({ kind }) => kind))].map((kind) => ({ kind, items: formulas.filter((f) => f.kind === kind) })),
    made: made.map((item) => ({ ...itemView(item, actor), weapon: item.type === "weapon" })),
    expired: made.filter(hasExpired).length,
  };
}

/** An item's data the way the system makes it: temporary, infused, in one hand. */
function madeFrom(actor, item, { quantity, until }) {
  const source = item.toObject();
  delete source._id;
  source.system.quantity = quantity;
  source.system.temporary = true;
  source.system.size = actor.ancestry?.size === "tiny" ? "tiny" : "med";
  source.system.equipped = { carryType: "held", handsHeld: 1 };
  if (has(item, "alchemical") && !has(item, "infused")) source.system.traits.value = [...source.system.traits.value, "infused"].sort();
  const combatant = turnFor(actor)?.combatant ?? null;
  const kept = potency(until, { combat: combatNow(combatant?.combat ?? combatant?.parent), own: combatant?.id, time: game.time?.worldTime ?? 0 });
  source.flags = { ...source.flags, [MODULE_ID]: { ...source.flags?.[MODULE_ID], [FLAG]: kept } };
  return source;
}

/** The end of this turn for a tincture; Enduring Alchemy keeps a tool or an elixir to the end of the next. */
function lasts(actor, action, item) {
  if (action.slug !== QUICK_ALCHEMY) return "end";
  const kept = has(item, "elixir") || (item.system?.traits?.otherTags ?? []).includes("alchemical-tool");
  return kept && owns(actor, "enduring-alchemy") ? "nextEnd" : "start";
}

/** The system's own card for the action, with what was made: to activate it, or to throw it. */
async function announce(actor, action, item) {
  const render = foundry.applications.handlebars.renderTemplate;
  const cost = action.actionCost;
  const traits = (action.system.traits?.value ?? []).map((name) => ({ name, label: CONFIG.PF2E.actionTraits?.[name] ?? name, description: CONFIG.PF2E.traitsDescriptions?.[name] ?? "" }));
  const flavor = await render("systems/pf2e/templates/chat/action/flavor.hbs", { action: { title: action.name, glyph: cost?.type === "action" ? cost.value : actionGlyph(itemCost(action)) }, item: action, traits });
  const content = await render("systems/pf2e/templates/chat/action/collapsed.hbs", {
    actor, data: await action.getChatData(), selfEffect: false,
    craftedItem: item.toAnchor({ attrs: { draggable: "true" } }).outerHTML,
    activate: item.type === "consumable" ? item : null,
    strike: item.type === "weapon" ? actor.system.actions?.find((strike) => strike.item === item) ?? null : null,
  });
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), flavor, content, flags: { pf2e: { origin: action.getOriginData() } } });
}

// One at a time: a second click before the vial is gone from the first would make two from it.
const busy = new Set();

async function brew(actor, action, make) {
  if (busy.has(actor.uuid)) return null;
  busy.add(actor.uuid);
  try {
    const second = secondDue(actor);
    // The card goes out before the action is counted: PF2e Combater counts by the card, and only what it missed is added.
    const use = async () => {
      const item = await make();
      if (!item) return null;
      try {
        await announce(actor, action, item);
      } catch (error) {
        // It is made all the same.
        console.warn(`${MODULE_ID} | ${action.name}`, error);
      }
      return item;
    };
    const item = second ? await runUntracked(actor, use) : await pay(actor, itemCost(action), { label: action.name }, use);
    if (!item) return null;
    if (second) brewing.delete(actor.uuid);
    else if (action.slug === QUICK_ALCHEMY && canDouble(actor)) brewing.set(actor.uuid, turnMark(actor));
    return item;
  } finally {
    busy.delete(actor.uuid);
  }
}

/** Make the formula `uuid` with the action `actionId`, for one vial. Null when nothing was made. */
export async function brewFormula(actor, actionId, uuid) {
  const action = actor?.items.get(actionId);
  const ability = action?.crafting;
  const formula = (await ability?.getValidFormulas())?.find(({ item }) => item.uuid === uuid);
  if (!formula) return null;
  return brew(actor, action, async () => {
    const stock = ability.resource ? actor.getResource(ability.resource) : null;
    if (ability.resource && !(stock?.value > 0)) {
      ui.notifications.warn(say("NoVials", { name: formula.item.name }));
      return null;
    }
    const [item] = await actor.createEmbeddedDocuments("Item", [madeFrom(actor, formula.item, { quantity: formula.batchSize ?? 1, until: lasts(actor, action, formula.item) })]);
    if (item && stock) await actor.updateResource(ability.resource, stock.value - 1);
    return item ?? null;
  });
}

/** A Quick Vial: a versatile vial that costs none, for a bomb or the research field, until the end of the turn. */
export async function brewVial(actor, actionId) {
  const action = actor?.items.get(actionId);
  const rule = actor && vialRule(actor);
  if (!action?.crafting || !makesVials(action) || !rule?.itemUUID) return null;
  const vial = await fromUuid(rule.itemUUID);
  if (!vial) return null;
  return brew(actor, action, async () => {
    const source = madeFrom(actor, vial, { quantity: 1, until: "end" });
    source.name = say("QuickVial");
    // The system counts the vials left by where the item comes from: this one isn't among them.
    source._stats = { ...source._stats, compendiumSource: null, duplicateSource: null };
    const level = Number(rule.resolveValue?.(rule.level));
    if (level > 0) source.system.level = { ...source.system.level, value: level };
    const [item] = await actor.createEmbeddedDocuments("Item", [source]);
    return item ?? null;
  });
}

/** Take away what was made on the spot and is no longer potent. Nothing else is touched. */
export async function clearExpired(actor) {
  const ids = madeHere(actor).filter(hasExpired).map((item) => item.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
}

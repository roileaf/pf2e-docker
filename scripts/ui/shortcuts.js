// What can become a shortcut on the dock's bar besides weapons, spells and rolls: conditions, the sheet's checkboxes,
// effects, and whatever Foundry lets you drag from a sheet, the sidebar or a compendium.
import { I18N, VALUED_CONDITIONS } from "../constants.js";
import { spellSlotFor } from "../domain/bar.js";
import { isOwnTurn, spellEntries, toggleList } from "../foundry/actor-data.js";
import { readBlasts } from "../foundry/blasts.js";
import { momentOf } from "../foundry/moment.js";
import { changeCondition, setRollToggle } from "../foundry/use.js";
import { systemFile } from "../foundry/system.js";
import { rememberStrike, slotFromElement } from "./hotbar.js";

const warn = (key, data = {}) => {
  ui.notifications.warn(game.i18n.format(`${I18N}.Warn.${key}`, data));
  return null;
};
const sourceOf = (item) => item.sourceId ?? item._stats?.compendiumSource ?? null;
const documentSlot = (doc, uuid = doc.uuid) => ({ doc: uuid, label: doc.name, img: doc.img ?? doc.thumb ?? null });

export const conditionShortcut = (slug, label, img = systemFile(`icons/conditions/${slug}.webp`)) => ({ action: "conditionSlot", dataset: { slug }, label, img, icon: null, glyph: "" });
export const toggleShortcut = ({ domain, option, itemId }, label, sub = "") => ({ action: "toggle", dataset: { domain, option, item: itemId ?? "", sub }, label, img: null, icon: null, glyph: "" });

/** An effect is kept by where it came from: the one on the creature is gone once it ends. */
function effectShortcut(effect) {
  const source = sourceOf(effect);
  return source ? documentSlot(effect, source) : warn("ShortcutNoSource", { name: effect.name });
}

/** The shortcut for a control of the dock; null, saying why, when it can't be one. */
export function shortcutFrom(actor, element) {
  const { action, id, slug } = element.dataset;
  if (action === "effect") {
    const effect = actor.items.get(id);
    return effect ? effectShortcut(effect) : null;
  }
  if (action === "condition") {
    const img = element.querySelector("img");
    return conditionShortcut(slug, img?.getAttribute("alt") || game.i18n.localize(CONFIG.PF2E?.conditionTypes?.[slug] ?? slug), img?.getAttribute("src") ?? undefined);
  }
  return rememberStrike(actor, slotFromElement(element));
}

// Things with a right moment: End turn must not end someone else's.
const MOMENTS = {
  endTurn: (actor) => isOwnTurn(actor),
  recovery: (actor) => momentOf(actor) === "dying",
  restNight: (actor) => momentOf(actor) === "explore",
  rollInit: (actor) => momentOf(actor) === "init",
};
export const isItsMoment = (actor, slot) => MOMENTS[slot.action]?.(actor) ?? true;

/* ---------- dropped from outside the dock ---------- */

function strikeShortcut(actor, index) {
  const strike = actor.system?.actions?.[index];
  return strike ? rememberStrike(actor, { action: "strikeAny", dataset: { index: String(index) }, label: strike.label, img: strike.item?.img ?? null, icon: null, glyph: "1" }) : null;
}

/** One of the creature's own things, doing what it does in the dock. */
async function ownShortcut(actor, item) {
  const slot = (action) => ({ action, dataset: { id: item.id }, label: item.name, img: item.img, icon: null, glyph: "" });
  const strike = [...(actor.system?.actions ?? [])].findIndex((s) => s.item?.id === item.id);
  if (strike >= 0) return strikeShortcut(actor, strike);
  if (item.type === "spell") return spellSlotFor(await spellEntries(actor), item.id) ?? slot("itemAction");
  if (item.type === "consumable") return slot("consumable");
  return slot(item.system?.equipped ? "carry" : "itemAction");
}

async function itemShortcut(actor, item) {
  if (item.type === "condition") return conditionShortcut(item.slug ?? item.system?.slug, item.name, item.img);
  if (item.type === "effect") return item.actor ? effectShortcut(item) : documentSlot(item);
  const own = item.actor ? actor.items.get(item.id) : actor.items.find((i) => sourceOf(i) === item.uuid);
  return own ? ownShortcut(actor, own) : documentSlot(item);
}

/** The shortcut in a drop's text; null, saying why, when there is none in it. */
export async function droppedSlot(actor, text) {
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // not something from Foundry
  }
  if (data?.type === "Action" || (data?.itemType === "melee" && Number.isInteger(data.index))) {
    // Its place in the list means something for this creature only.
    if (data.actorUUID && !data.actorUUID.endsWith(`Actor.${actor.id}`)) return warn("ShortcutOther");
    if (data.elementTrait) {
      const blast = readBlasts(actor).find((b) => b.element === data.elementTrait);
      return { action: "blastAny", dataset: { element: data.elementTrait, melee: "" }, label: blast?.label ?? data.elementTrait, img: blast?.img ?? null, icon: null, glyph: "1" };
    }
    const strike = strikeShortcut(actor, data.index);
    if (strike) return strike;
  }
  const doc = data?.uuid ? await fromUuid(data.uuid) : null;
  if (!doc || doc.documentName === "Folder") return warn("NoShortcut");
  if (data.type === "RollOption") {
    const item = actor.items.get(doc.id);
    return item ? toggleShortcut({ domain: data.domain, option: data.option, itemId: item.id }, data.label) : warn("ShortcutOther");
  }
  if (doc.documentName === "Macro") return { macro: doc.uuid, label: doc.name, img: doc.img };
  return doc.documentName === "Item" ? itemShortcut(actor, doc) : documentSlot(doc);
}

/* ---------- using them ---------- */

/** The effect on the creature that a shortcut stands for. */
export const effectFrom = (actor, uuid) => actor?.items?.find?.((item) => item.type === "effect" && sourceOf(item) === uuid) ?? null;

async function flipEffect(actor, doc, uuid) {
  if (!actor?.isOwner) return false;
  const on = effectFrom(actor, uuid);
  if (on) {
    await on.delete();
    return true;
  }
  const source = doc.toObject();
  delete source._id;
  source._stats = { ...source._stats, compendiumSource: uuid };
  await actor.createEmbeddedDocuments("Item", [source]);
  return true;
}

const RUNS = {
  RollTable: (doc) => doc.draw(),
  Scene: (doc) => doc.view(),
  Playlist: (doc) => (doc.playing ? doc.stopAll() : doc.playAll()),
  PlaylistSound: (doc) => (doc.playing ? doc.parent.stopSound(doc) : doc.parent.playSound(doc)),
  JournalEntryPage: (doc) => doc.parent.sheet.render(true, { pageId: doc.id }),
};

/** A click on something from outside the dock: effects go on and off, the rest does what it is for, or opens. */
export async function runDocument(actor, slot) {
  const doc = await fromUuid(slot.doc);
  if (!doc) {
    warn("SlotGone", { name: slot.label });
    return false;
  }
  if (doc.documentName === "Item" && doc.type === "effect") return flipEffect(actor, doc, slot.doc);
  await (RUNS[doc.documentName] ?? (() => doc.sheet?.render(true)))(doc);
  return true;
}

/** A condition's shortcut: a click adds it or raises it, and takes off one without a value; `lower` takes one away. */
export async function stepCondition(actor, slug, lower = false) {
  const single = !VALUED_CONDITIONS.includes(slug) && slug !== "persistent-damage";
  const on = single && Boolean(actor.conditions?.bySlug?.(slug)?.length);
  await changeCondition(actor, slug, !lower && !on);
}

/** Flips a checkbox of the sheet, or picks one of its choices; picking the one that is on turns it off. */
export async function flipToggle(actor, { domain, option, item, sub }) {
  const now = toggleList(actor).find((x) => x.domain === domain && x.option === option && x.itemId === item);
  if (!now) return void warn("SlotGone", { name: option });
  const chosen = now.suboptions.find((s) => s.selected)?.value;
  return setRollToggle(actor, { domain, option, itemId: item, value: sub ? !(now.checked && chosen === sub) : !now.checked, suboption: sub || null });
}

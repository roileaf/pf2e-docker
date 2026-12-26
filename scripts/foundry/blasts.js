// A kineticist's Elemental Blasts, read and rolled through the system's own class. They are attacks like strikes, but
// the system keeps them apart from them.
import { actionGlyph } from "../domain/glyphs.js";
import { bonusOf } from "./actor-data.js";
import { pay } from "./use.js";

const SLUG = "elemental-blast";
const loc = (key) => globalThis.game?.i18n?.localize?.(key) ?? key;

function blastOf(actor) {
  const Blast = globalThis.game?.pf2e?.ElementalBlast;
  if (!Blast || actor?.type !== "character" || !actor.itemTypes?.action?.some((item) => item.slug === SLUG)) return null;
  try {
    return new Blast(actor);
  } catch (error) {
    console.warn("pf2e-docker | Elemental Blast unavailable", error);
    return null;
  }
}

/** The sheet's choice between one and two actions, as { value, label, selected } with what setting it needs. */
function costsOf(actor) {
  const toggle = Object.values(actor.synthetics?.toggles?.[SLUG] ?? {}).find((x) => x?.suboptions?.length === 2 && x.suboptions.every((s) => ["1", "2"].includes(String(s.value))));
  return (toggle?.suboptions ?? []).map((s) => ({ value: String(s.value), selected: Boolean(s.selected), domain: toggle.domain, option: toggle.option, item: toggle.itemId ?? "" }));
}

const variantsOf = (maps) => [maps?.map0, maps?.map1, maps?.map2].filter(Boolean).map((label, index) => ({ index, label: bonusOf(label), title: label }));

/** Each gate's element. The system lists them only while the kinetic aura is up, so without it they are read from the gates. */
function gatesOf(actor) {
  const rules = [...(actor.items?.values?.() ?? [])].flatMap((item) => item.system?.rules ?? []);
  const found = rules.filter((rule) => /kineticist\.elementalBlast\.\w+$/.test(rule.path ?? "") && rule.value?.element).map((rule) => rule.value);
  return [...new Map(found.map((value) => [value.element, value])).values()].map((value) => ({ ...value, range: null, damageTypes: [], maps: null }));
}

/** The blasts of each gate, without their damage. Empty for anyone but a kineticist who has chosen an element. */
export function readBlasts(actor) {
  const blast = blastOf(actor);
  if (!blast) return [];
  const aura = Boolean(actor.rollOptions?.all?.["self:effect:kinetic-aura"]);
  const channel = actor.itemTypes.action.find((item) => item.slug === "channel-elements");
  const costs = costsOf(actor);
  const listed = [...blast.configs].filter((config) => config.ready);
  return (listed.length || aura ? listed : gatesOf(actor)).map((config) => ({
    element: config.element,
    label: loc(config.label),
    img: config.img,
    ready: aura,
    channel: channel ? { id: channel.id, label: channel.name } : null,
    cost: Number(blast.actionCost) || 1,
    glyph: actionGlyph(Number(blast.actionCost) || 1),
    costs,
    range: config.range?.label ?? "",
    reach: config.range ? { max: config.range.max, increment: config.range.increment ?? null } : null,
    types: config.damageTypes.map(({ value, label, icon, selected }) => ({ value, label, icon, selected: Boolean(selected) })),
    ways: [
      { ranged: true, label: loc("PF2E.NPCAttackRanged"), variants: variantsOf(config.maps?.ranged) },
      { ranged: false, label: loc("PF2E.NPCAttackMelee"), variants: variantsOf(config.maps?.melee) },
    ],
  }));
}

/** The blasts with the damage each way of using them does. */
export async function blastList(actor) {
  const blasts = readBlasts(actor);
  if (!blasts.length) return blasts;
  const source = blastOf(actor);
  const formula = async (b, way, outcome) => {
    try {
      const text = await source.damage({ element: b.element, damageType: typeOf(b), melee: !way.ranged, outcome, getFormula: true });
      return typeof text === "string" ? text.replace(/<[^>]*>/g, "") : null;
    } catch {
      return null;
    }
  };
  for (const b of blasts) {
    for (const way of b.ways) way.formulas = { damage: await formula(b, way, "success"), critical: await formula(b, way, "criticalSuccess") };
  }
  return blasts;
}

const typeOf = (b) => (b.types.find((x) => x.selected) ?? b.types[0])?.value;

/** Attack with a blast. `melee`: "1" from near, "" from afar. */
export async function rollBlast(actor, { element, melee }, mapIncreases, event) {
  const b = readBlasts(actor).find((x) => x.element === element);
  if (!b?.ready) return;
  return pay(actor, { type: "action", value: b.cost }, { attack: true, label: b.label }, () => blastOf(actor).attack({ element, damageType: typeOf(b), melee: Boolean(melee), mapIncreases, event }));
}

export async function blastDamage(actor, { element, melee }, critical, event) {
  const b = readBlasts(actor).find((x) => x.element === element);
  if (b) await blastOf(actor).damage({ element, damageType: typeOf(b), melee: Boolean(melee), outcome: critical ? "criticalSuccess" : "success", event });
}

export async function setBlastType(actor, element, damageType) {
  await blastOf(actor)?.setDamageType({ element, damageType });
}

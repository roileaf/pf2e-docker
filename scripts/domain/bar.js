// The dock's bar: what it starts with, what each slot says right now, and what the panel beside it offers.
// Pure: everything comes from dockData().

import { readyingIndex } from "./weapon.js";

const SIZE = 10;
// Only for items the system doesn't mark as healing, such as Healer's Gel.
const HEALING = /heal|elixir of life/i;
const REACTIVE = /^(reactive-strike|attack-of-opportunity)$/;
const MAP = [0, -5, -10];
const READY_FIRST = { draw: "DrawFirst", "pick-up": "PickUpFirst", retrieve: "TakeOutFirst", grip: "BothHandsFirst", reload: "ReloadFirst" };

const signed = (n) => (n >= 0 ? `+${n}` : `−${-n}`);
const number = (label) => Number(String(label ?? "").replace("−", "-").match(/[+-]?\d+/)?.[0]);
const fill = (text, values) => Object.entries(values).reduce((out, [k, v]) => out.replace(`{${k}}`, v), text);

/** The d20 roll that succeeds, as "8+". A natural 20 nearly always does and a natural 1 rarely does. */
export const needed = (mod, dc) => `${Math.min(20, Math.max(2, dc - mod))}+`;

/** The target's AC for an attack: flanking lowers it in melee only. */
export const acAgainst = (target, ranged) => (ranged ? target?.rangedAc ?? target?.ac : target?.ac);

/** How good the odds are of rolling it: "good" (half the time or better), "fair", or "poor" (one in five or worse). */
export function oddsOf(need) {
  const roll = parseInt(need, 10);
  return roll <= 11 ? "good" : roll <= 16 ? "fair" : "poor";
}

/** A creature's own actions. Elemental Blast has rows of its own among the strikes. */
export const ownActions = (data) => (data.actions ?? []).filter((a) => !(data.blasts?.length && a.slug === "elemental-blast"));

const spellsOf = (data) => (data.spells ?? []).flatMap((entry) => entry.groups.flatMap((group) => group.spells.map((spell) => ({ entry, group, spell }))));

const spellSlot = ({ entry, group, spell }) => ({
  action: "spell",
  dataset: { entry: entry.id, id: spell.id, rank: String(spell.rank ?? ""), group: String(group.id), slot: String(spell.slot), prepared: spell.prepared ? "1" : "", expended: "" },
  label: spell.name, img: spell.img, icon: null, glyph: spell.cost ? spell.glyph : "",
});

/** The slot for one of a creature's spells, from spellEntries(). */
export function spellSlotFor(spells, id) {
  const found = spellsOf({ spells }).find(({ spell }) => spell.id === id);
  return found ? spellSlot(found) : null;
}

/** One attack cantrip, then the two strongest spells. Whether they are spent makes no difference: the bar must not shuffle. */
function startingSpells(data) {
  // Rituals take an hour or more.
  const all = spellsOf(data).filter(({ entry }) => !entry.ritual);
  const seen = new Set();
  const once = (list) => list.filter(({ spell }) => !seen.has(spell.id) && seen.add(spell.id));
  const cantrips = all.filter(({ group }) => group.id === "cantrips");
  const ranked = all.filter(({ group }) => Number(group.id) > 0).sort((a, b) => Number(b.group.id) - Number(a.group.id));
  return [...once([...cantrips.filter(({ spell }) => spell.attack || spell.save), ...cantrips]).slice(0, 1), ...once(ranked).slice(0, 2)].map(spellSlot);
}

/**
 * The bar of a creature nobody has arranged yet: elemental blasts, weapons, its own actions, spells, a skill action and a
 * healing potion. Reactions and Raise a Shield have places of their own, and nobody needs a button to Stride or Step. The last slot stays empty.
 */
export function defaultBar(data) {
  const strikes = [...(data.strikes ?? [])].sort((a, b) => Number(a.slug === "fist") - Number(b.slug === "fist"));
  const spells = startingSpells(data);
  const skillAction = (skill, slug) => {
    const found = (data.skills ?? []).find((s) => s.slug === skill && s.trained !== false && (data.isNpc || s.rank > 0));
    const action = found?.actions?.find((a) => a.slug === slug);
    return action ? [{ action: "basicAction", dataset: { slug, statistic: skill }, label: action.name, img: action.img ?? null, icon: null, glyph: action.glyph }] : [];
  };
  const seek = (data.perceptionActions ?? []).filter((a) => a.slug === "seek").map((a) => ({ action: "basicAction", dataset: { slug: "seek", statistic: "perception" }, label: a.name, img: a.img ?? null, icon: null, glyph: a.glyph }));
  const blasts = (data.blasts ?? []).slice(0, 2);
  const own = ownActions(data).filter((a) => a.glyph && !["R", "F"].includes(a.glyph));
  const carried = data.inventory ?? [];
  const healing = [carried.find((i) => i.heals) ?? carried.find((i) => HEALING.test(i.name))].filter(Boolean);
  const filled = [
    ...blasts.map((b) => ({ action: "blastAny", dataset: { element: b.element, melee: "" }, label: b.label, img: b.img, icon: null, glyph: b.glyph })),
    ...strikes.slice(0, data.isNpc ? 3 : Math.max(1, 2 - blasts.length)).map((s) => ({ action: "strikeAny", dataset: { index: String(s.index) }, label: s.label, img: s.img, icon: null, glyph: "1" })),
    ...own.slice(0, spells.length ? 2 : 3).map((a) => ({ action: "itemAction", dataset: { id: a.id }, label: a.name, img: a.img, icon: null, glyph: a.glyph })),
    ...spells,
    ...skillAction("intimidation", "demoralize"),
    ...healing.map((i) => ({ action: "consumable", dataset: { id: i.id }, label: i.name, img: i.img, icon: null, glyph: i.glyph })),
    ...(spells.length ? [] : skillAction("athletics", "trip")),
    ...seek,
  ].slice(0, SIZE - 1);
  return Array.from({ length: SIZE }, (_, i) => filled[i] ?? null);
}

/** Whether a bar button is the next step of the planned turn. The plan only has names. */
export function isNextStep(label, plan) {
  const next = (plan ?? []).find((step) => step.status !== "done");
  const step = String(next?.label ?? "").toLowerCase();
  const name = String(label ?? "").toLowerCase();
  return Boolean(name) && (step === name || step.startsWith(`${name} `));
}

/** Whether a fight is on for this creature: no time for what takes minutes. Rolling initiative still counts as before it. */
export const inFight = (data) => ["turn", "wait", "dying"].includes(data.moment);

/** Exploring, with the exploring bar on show: the combat or downtime bar brings reactions and no Exploration tab. */
export const exploreShown = (data) => !inFight(data) && (data.barView ?? "explore") === "explore";

const attacks = (data) => Math.min(2, data.economy?.attacks ?? 0);

/** Which of a strike's attacks comes next after `made` this turn; the last one repeats. */
export const nextAttack = (variants, made = 0) => Math.max(0, Math.min((variants?.length ?? 0) - 1, made));

/** The kind of attack a click makes: thrown, ranged or melee. */
const kindOf = (way) => (way.thrown ? "thrown" : way.ranged ? "ranged" : "melee");

/** A strike's slot: the weapon (or one way to use it) and its next attack, which is what a click rolls. */
function strikeFace(strike, alt, data, tr) {
  if (!strike) return null;
  const usage = alt === undefined ? null : strike.altUsages?.[Number(alt)];
  const face = { label: usage?.label ? `${strike.label} (${usage.label})` : strike.label, img: strike.img, kind: kindOf(usage ?? strike), count: strike.count ?? "" };
  // Made with Quick Alchemy and no longer potent: said, not stopped.
  if (strike.expired) return { ...face, dim: true, text: tr("Alchemy.Expired") };
  if (strike.ready === false) {
    const first = strike.auxiliary?.[readyingIndex(strike.auxiliary, strike.hands)];
    // `pays`: the click does this first, so its cost is shown with it.
    return { ...face, dim: true, pays: Boolean(first), glyph: first?.glyph, text: tr(`Slot.${READY_FIRST[first?.annotation] ?? "Gone"}`) };
  }
  const way = usage ?? strike;
  // Starfinder's Area Fire: the targets save against its DC; there is no roll to hit.
  if (way.area) return { ...face, glyph: String(way.area.cost), mod: way.variants?.[0]?.label ?? "", value: NaN, need: "" };
  return { ...face, ...attackFace(way, data, nextAttack(way.variants, data.economy?.attacks)) };
}

/** An elemental blast's slot, from near or afar. */
function blastFace({ element, melee }, data, tr) {
  const blast = data.blasts?.find((b) => b.element === element);
  const way = blast?.ways.find((w) => w.ranged === !melee);
  if (!way) return null;
  const face = { label: blast.label, img: blast.img, kind: way.ranged ? "ranged" : "melee", way: way.label };
  if (!blast.ready) return { ...face, dim: true, text: tr("Slot.ChannelFirst") };
  const far = way.reach ? `, ${way.reach} ${tr("Range.Unit")}` : "";
  return { ...face, way: way.label + far, does: way.formulas?.damage ?? "", glyph: blast.glyph, ...attackFace(way, data, nextAttack(way.variants, data.economy?.attacks)) };
}

/**
 * All attacks of a strike, for its slot's menu: each with its multiple attack penalty, its bonus, the roll that hits when the AC is known, and
 * the next one marked when attacks are counted (`attacks`).
 */
export function attackChoices(variants, { ac = null, attacks: made = null } = {}, tr = (key) => key) {
  const next = made === null ? -1 : nextAttack(variants, made);
  const first = number(variants[0]?.label);
  return variants.map((v, i) => {
    const mod = number(v.label);
    const bonus = Number.isFinite(mod) ? `: ${signed(mod)}` : "";
    // What this weapon really loses, so an agile one says 4 and 8.
    const lost = Number.isFinite(first - mod) ? first - mod : -MAP[Math.min(i, 2)];
    const need = bonus && Number.isFinite(ac) ? ` · ${needed(mod, ac)}` : "";
    return { value: String(i), label: `${lost > 0 ? `${tr("Map")} −${lost}` : tr("MapNone")}${bonus}${need}`, cls: i === next ? "docker-menu-next" : "" };
  });
}

/** The bonus of one attack and the roll that hits with it. */
function attackFace(strike, data, variant) {
  const label = strike.variants?.[variant]?.label ?? strike.variants?.at(-1)?.label ?? "";
  const mod = number(label);
  const ac = acAgainst(data.target, strike.ranged);
  return { mod: label, value: mod, need: Number.isFinite(mod) && Number.isFinite(ac) ? needed(mod, ac) : "" };
}

/** A system action's bonus and the roll needed. `lost`: a multiple attack penalty to use instead of the turn's next one. */
export function actionFace({ slug, statistic, lost }, data, tr = (key) => key) {
  const skill = statistic === "perception" ? { mod: data.perception, actions: data.perceptionActions } : (data.skills ?? []).find((s) => s.slug === statistic);
  // A skill a feat lets the action use (Demoralize with Performance) doesn't list it: then the skill that does.
  const entry = skill?.actions?.find((a) => a.slug === slug)
    ?? [data.perceptionActions ?? [], ...(data.skills ?? []).map((s) => s.actions ?? [])].flat().find((a) => a.slug === slug)
    ?? (data.basicActions ?? []).find((a) => a.slug === slug) ?? {};
  const face = { label: entry.name, img: entry.img };
  // An action to get ready on the turn, a reaction after.
  if (slug === "aid") face.glyph = entry.glyph;
  if (slug === "stride") return { ...face, text: `${data.speed} ${tr("Range.Unit")}` };
  if (slug === "step") return { ...face, text: `5 ${tr("Range.Unit")}` };
  if (!Number.isFinite(skill?.mod)) return face;
  const mod = skill.mod + (lost ?? (entry.attack ? MAP[attacks(data)] : 0));
  const dc = data.target?.dcs?.[entry.dc];
  return { ...face, mod: signed(mod), value: mod, need: Number.isFinite(dc) ? needed(mod, dc) : "" };
}

/** A spell's line: "Reflex 22" for a save ("Ref 22" on the bar, as `brief`), the attack bonus for a spell attack, nothing for the rest. */
export function spellFace(spell, group, data, tr = (key) => key) {
  const face = { label: spell.name, img: spell.img };
  if (spell.expended) return { ...face, dim: true, text: tr("Slot.Spent") };
  if (group?.uses && group.uses.value <= 0) return { ...face, dim: true, text: tr(group.uses.kind === "focus" ? "Slot.NoFocus" : "Slot.NoSlots") };
  const saved = (name) => `${name} ${spell.dc ?? ""}`.trim();
  if (spell.save) return { ...face, text: saved(spell.saveLabel ?? spell.save), brief: saved(tr(`Slot.Save.${spell.save}`)), good: data.target?.lowSave === spell.save };
  if (!spell.attack || !Number.isFinite(spell.mod)) return spell.uses ? { ...face, text: fill(tr("Slot.Left"), { n: spell.uses.value }) } : face;
  const mod = spell.mod + MAP[attacks(data)];
  const ac = acAgainst(data.target, spell.ranged);
  return { ...face, mod: signed(mod), value: mod, need: Number.isFinite(ac) ? needed(mod, ac) : "" };
}

/** "Back in 2 rounds". */
const backIn = ({ left }, tr) => fill(tr(left === 1 ? "Slot.BackOne" : "Slot.Back"), { n: left });

const itsMoment = (now, tr) => (now ? {} : { dim: true, text: tr("Slot.NotNow") });

function liveFace(slot, data, tr) {
  const now = slot.now;
  switch (slot.action) {
    case "strikeAny": return strikeFace(data.strikes?.find((s) => s.index === Number(now.index)), now.alt, data, tr);
    case "blastAny": return blastFace(now, data, tr);
    case "itemAction": {
      const a = data.actions?.find((x) => x.id === now.id);
      // A feat or feature that isn't an action: a click shows it in the chat.
      if (!a) return {};
      const face = { label: a.name, img: a.img };
      // On its way back: the rounds instead of the cost. It can still be clicked.
      if (a.recharge) return { ...face, dim: true, wait: a.recharge.left, text: backIn(a.recharge, tr) };
      // Uses left in the corner; the line below keeps the cost.
      if (a.frequency?.max) return a.frequency.value > 0 ? { ...face, count: String(a.frequency.value) } : { ...face, dim: true, text: tr("Slot.Used") };
      return face;
    }
    case "basicAction": return actionFace(now, data, tr);
    case "spell": {
      const inEntry = spellsOf(data).filter(({ entry, spell }) => entry.id === now.entry && spell.id === now.id);
      const found = inEntry.find(({ group, spell }) => String(group.id) === String(now.group) && spell.slot === Number(now.slot)) ?? inEntry[0];
      return found ? spellFace(found.spell, found.group, data, tr) : null;
    }
    case "consumable": {
      const i = data.inventory?.find((x) => x.id === now.id);
      if (i?.expired) return { label: i.name, img: i.img, dim: true, text: tr("Alchemy.Expired") };
      return i ? { label: i.name, img: i.img, glyph: i.glyph, text: fill(tr("Slot.Left"), { n: i.uses?.value ?? i.quantity }) } : null;
    }
    case "skill": { const s = data.skills?.find((x) => x.slug === now.slug); return s ? { label: s.label, mod: signed(s.mod) } : null; }
    case "save": { const s = data.saves?.find((x) => x.slug === now.slug); return s ? { label: s.label, mod: signed(s.mod) } : null; }
    case "perception": return { mod: signed(data.perception) };
    case "exploration": { const e = data.exploration?.find((x) => x.id === now.id); return e ? { label: e.name, img: e.img, active: e.active } : null; }
    case "shieldRaise": return { active: Boolean(data.shieldRaised) };
    case "carry":
    case "invest": {
      const i = data.gear?.groups.flatMap((g) => g.items).find((x) => x.id === now.id);
      return i ? { label: i.name, img: i.img, active: slot.action === "invest" && Boolean(i.invested) } : null;
    }
    case "conditionSlot": { const c = data.conditions?.find((x) => x.slug === now.slug); return c ? { active: true, text: c.value ? String(c.value) : "" } : {}; }
    case "toggle": {
      const x = data.toggles?.find((y) => y.domain === now.domain && y.option === now.option && y.itemId === now.item);
      return x ? { active: x.checked && (!now.sub || x.suboptions.some((s) => s.selected && s.value === now.sub)) } : null;
    }
    case "togglesMenu": return data.toggles?.length ? {} : null;
    case "endTurn": return itsMoment(data.endTurn, tr);
    case "turnMenu": return itsMoment(data.turnMenu, tr);
    case "recovery": return itsMoment(data.moment === "dying", tr);
    case "restNight": return itsMoment((data.moment ?? "explore") === "explore", tr);
    case "rollInit": return itsMoment(data.moment === "init", tr);
    case "autoFill": return itsMoment(data.planTools?.autoFill, tr);
    case "nextPlan": return itsMoment(data.planTools?.next, tr);
    case "clearPlan": return itsMoment(data.planTools?.clear, tr);
    // RP Frame: joining works whenever it is on; the rest during a scene, as the queue allows.
    case "rpJoin": return itsMoment(data.rp, tr);
    case "rpUrgent":
    case "rpHold": return itsMoment(data.rp?.active && data.rp.me !== "speaking", tr);
    case "rpFinish":
    case "rpDelay": return itsMoment(data.rp?.me === "speaking", tr);
    case "targetCard": return data.target ? {} : { dim: true, text: tr("Slot.NoTarget") };
    case "targetRecall": return data.target?.recall && !data.target.recall.blocked ? {} : { dim: true, text: data.target?.recall?.blocked || tr("Slot.NoTarget") };
    default: return {};
  }
}

/** On your own turn, why this can't be paid for: what the slot says and, when it needs more words, the hover. Null when it can. */
function shortOf(glyph, data, tr) {
  if (data.moment !== "turn" || !data.economy) return null;
  const cost = Number(glyph);
  const left = data.economy.budget - data.economy.spent;
  if (!cost || cost <= left) return null;
  return left > 0 ? { short: true, text: fill(tr("Slot.Left"), { n: left }), why: fill(tr("Slot.NeedsActions"), { cost, n: left }) } : { text: tr("Slot.NoActions") };
}

/**
 * What a slot shows: { label, img, icon, glyph, mod, value, need, text, good, dim, active }. `slot.now` is the
 * slot's dataset brought up to date, or null when what it stands for isn't there.
 */
export function slotFace(slot, data, tr = (key) => key) {
  const base = { label: slot.label, img: slot.img ?? null, icon: slot.icon ?? null, glyph: slot.glyph ?? "", mod: "", need: "", text: "", good: false, dim: false, active: false };
  if (slot.macro) return base;
  if (slot.doc) return { ...base, active: Boolean(slot.now?.on) };
  const live = slot.now ? liveFace(slot, data, tr) : null;
  if (!live) return { ...base, dim: true, text: tr("Slot.Gone") };
  const face = { ...base, ...Object.fromEntries(Object.entries(live).filter(([, v]) => v !== undefined && v !== null)) };
  const short = face.dim ? null : shortOf(face.glyph, data, tr);
  return short ? { ...face, mod: "", need: "", good: false, dim: true, ...short } : face;
}

function reactions(data, tr) {
  const used = Boolean(data.economy?.reactionUsed);
  const weapon = data.strikes?.find((s) => s.ready !== false && s.slug !== "fist" && !s.area) ?? data.strikes?.find((s) => !s.area);
  return (data.actions ?? []).filter((a) => a.glyph === "R").map((a) => {
    const entry = { action: "itemAction", dataset: { id: a.id }, label: a.name, img: a.img, icon: null, glyph: "R", mod: "", need: "", text: "", good: false, dim: false, active: false };
    if (used) return { ...entry, dim: true, text: tr(data.economy.reactionBlocked ? "Slot.ReactionBlocked" : "Slot.ReactionUsed") };
    if (a.slug === "shield-block" && !data.shieldRaised) return { ...entry, dim: true, text: tr("Slot.NotRaised") };
    if (a.recharge) return { ...entry, dim: true, text: backIn(a.recharge, tr) };
    if (a.frequency?.max) return a.frequency.value > 0 ? { ...entry, text: fill(tr("Slot.Left"), { n: a.frequency.value }) } : { ...entry, dim: true, text: tr("Slot.Used") };
    if (!REACTIVE.test(a.slug ?? "") || !weapon) return entry;
    // Off your turn there is no multiple attack penalty.
    return weapon.ready === false ? entry : { ...entry, ...attackFace(weapon, data, 0) };
  });
}

/** The panel beside the bar: reactions in a fight, activities while exploring, then initiative or recovery. */
export function railOf(data, tr = (key) => key) {
  const plain = (action, label, icon, dataset = {}, extra = {}) => ({ action, dataset, label, img: null, icon, glyph: "", mod: "", need: "", text: "", good: false, dim: false, active: false, ...extra });
  if (data.moment === "dying") return { kind: "dying", title: tr("Dying"), entries: [plain("recovery", tr("Recovery"), "heart-pulse")] };
  if (data.moment === "init") {
    const choices = data.initiative ?? [];
    // The sheet's own choice when it isn't Perception, then Perception and Stealth; the rest behind "Other skill".
    const wanted = [...new Set([choices.find((c) => c.current)?.value, "perception", "stealth"].filter(Boolean))];
    const found = wanted.map((slug) => choices.find((c) => c.value === slug)).filter(Boolean);
    // A creature with none of those still gets its best one.
    const shown = found.length ? found : choices.slice(0, 1);
    return {
      kind: "init", title: tr("Rail.Initiative"),
      entries: [
        ...shown.map((c) => plain("rollInit", c.name ?? c.label, "dice-d20", { slug: c.value }, { bonus: c.name && Number.isFinite(c.mod) ? `${c.mod >= 0 ? "+" : ""}${c.mod}` : "" })),
        ...(choices.length > shown.length ? [plain("rollInit", tr("Rail.OtherSkill"), "ellipsis", { slug: "" })] : []),
      ],
    };
  }
  if (data.moment === "explore" && exploreShown(data) && data.exploration?.length) {
    return {
      kind: "explore", title: tr("Rail.Exploring"),
      entries: [...data.exploration].sort((a, b) => Number(b.active) - Number(a.active)).map((e) => plain("exploration", e.name, null, { id: e.id }, { img: e.img, active: e.active })),
    };
  }
  return { kind: "reactions", title: tr("Rail.Reactions"), entries: reactions(data, tr) };
}

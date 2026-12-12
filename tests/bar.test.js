// The bar: what it starts with, what each slot says, and what the panel beside it offers.
import test from "node:test";
import assert from "node:assert/strict";
import { attackChoices, defaultBar, isNextStep, needed, oddsOf, railOf, slotFace } from "../scripts/domain/bar.js";

const tr = (key) => key;
const strike = (index, label, extra = {}) => ({ index, label, img: `${index}.webp`, slug: label.toLowerCase(), ready: true, agile: false, variants: [{ index: 0, label: "+16" }, { index: 1, label: "+11" }, { index: 2, label: "+6" }], ...extra });
const spell = (id, name, extra = {}) => ({ id, name, img: "s.webp", slot: 0, rank: 1, glyph: "2", cost: { type: "action", value: 2 }, expended: false, prepared: false, ...extra });

const data = (extra = {}) => ({
  isNpc: false, moment: "turn", speed: 25, perception: 10, shieldRaised: false, shield: null,
  strikes: [strike(0, "Fist", { slug: "fist" }), strike(1, "Sword"), strike(2, "Javelin", { ready: false, auxiliary: [{ index: 0, annotation: "draw", hands: 1, glyph: "1" }] })],
  actions: [{ id: "sc", slug: "sudden-charge", name: "Sudden Charge", img: "a.webp", glyph: "2" }, { id: "rs", slug: "reactive-strike", name: "Reactive Strike", img: "r.webp", glyph: "R" }, { id: "sb", slug: "shield-block", name: "Shield Block", img: "b.webp", glyph: "R" }],
  basicActions: [{ slug: "stride", name: "Stride", glyph: "1" }, { slug: "step", name: "Step", glyph: "1" }],
  skills: [{ slug: "intimidation", label: "Intimidation", mod: 12, rank: 2, trained: true, actions: [{ slug: "demoralize", name: "Demoralize", glyph: "1", dc: "will" }] }, { slug: "athletics", label: "Athletics", mod: 14, rank: 1, trained: true, actions: [{ slug: "trip", name: "Trip", glyph: "1", attack: true, dc: "reflex" }] }],
  perceptionActions: [], saves: [], spells: [], exploration: [], inventory: [{ id: "hp", name: "Healing Potion", img: "p.webp", glyph: "1", quantity: 2, uses: null }, { id: "oil", name: "Oil", img: "o.webp", glyph: "1", quantity: 1, uses: null }],
  economy: { budget: 3, spent: 0, reactionUsed: false, attacks: 0 }, target: null, ...extra,
});
const face = (slot, d = data()) => slotFace({ now: slot.dataset, ...slot }, d, tr);

test("a new bar holds weapons, own actions, skill actions and a healing potion, and leaves room", () => {
  const bar = defaultBar(data());
  assert.equal(bar.length, 10);
  assert.equal(bar[9], null, "the last slot is yours");
  const names = bar.filter(Boolean).map((s) => s.label);
  assert.deepEqual(names.slice(0, 3), ["Sword", "Javelin", "Sudden Charge"], "bare fists come after real weapons");
  for (const name of ["Demoralize", "Healing Potion"]) assert.ok(names.includes(name), name);
  assert.ok(!names.some((n) => ["Reactive Strike", "Shield Block", "Oil"].includes(n)), "reactions live in the side panel");
  assert.ok(!names.some((n) => ["Stride", "Step"].includes(n)), "everyone knows how to move");
});

test("a new bar doesn't shuffle when a weapon is sheathed or a spell is spent", () => {
  const entry = (expended) => [{ id: "e", name: "Arcane", groups: [{ id: "cantrips", spells: [spell("ig", "Ignition", { attack: true })] }, { id: "3", spells: [spell("fb", "Fireball", { save: "reflex", dc: 22, expended })] }] }];
  const names = (d) => defaultBar(d).map((s) => s?.label ?? null);
  const before = names(data({ spells: entry(false) }));
  const sheathed = data({ spells: entry(true) });
  sheathed.strikes[1].ready = false;
  assert.deepEqual(names(sheathed), before);
  assert.ok(before.includes("Ignition") && before.includes("Fireball"));
});

test("a strike slot shows the attack a click rolls: the next one this turn", () => {
  const slot = { action: "strikeAny", dataset: { index: "1" }, label: "Sword +16", glyph: "1" };
  const after = (attacks, extra = {}) => {
    const f = face(slot, data({ target: { name: "Ogre", ac: 24 }, economy: { budget: 3, spent: attacks, attacks }, ...extra }));
    return [f.label, f.glyph, f.mod, f.need];
  };
  assert.deepEqual(after(0), ["Sword", "1", "+16", "8+"]);
  assert.deepEqual(after(1), ["Sword", "1", "+11", "13+"]);
  assert.deepEqual(after(2), ["Sword", "1", "+6", "18+"]);
  assert.deepEqual(after(5, { economy: { budget: 9, spent: 5, attacks: 5 } }), ["Sword", "1", "+6", "18+"], "the sixth attack is like the third");
  assert.deepEqual(after(0, { economy: null, target: null }), ["Sword", "1", "+16", ""], "nobody counts, and no AC to work with");
  const thrown = data();
  thrown.strikes[1].altUsages = [{ index: 0, label: "Thrown", variants: [{ index: 0, label: "+14" }] }];
  const f = face({ ...slot, dataset: { index: "1", alt: "0" } }, thrown);
  assert.deepEqual([f.label, f.mod], ["Sword (Thrown)", "+14"]);
});

test("the odds of the roll needed: half or better, a long shot, or nearly hopeless", () => {
  assert.deepEqual(["2+", "8+", "11+"].map(oddsOf), ["good", "good", "good"]);
  assert.deepEqual(["12+", "16+"].map(oddsOf), ["fair", "fair"]);
  assert.deepEqual(["17+", "20+"].map(oddsOf), ["poor", "poor"]);
  assert.equal(oddsOf(18), "poor", "also from a plain number");
});

test("using it offers each attack with its bonus, the roll needed when the AC is known, and marks the next one", () => {
  const variants = [{ label: "+16" }, { label: "+11 (MAP -5)" }, { label: "+6 (MAP -10)" }];
  const plain = attackChoices(variants, {}, tr);
  assert.deepEqual(plain.map((c) => [c.value, c.label]), [["0", "MapNone: +16"], ["1", "Map −5: +11"], ["2", "Map −10: +6"]]);
  assert.deepEqual(attackChoices([{ label: "+14" }, { label: "+10" }, { label: "+6" }], {}, tr).map((c) => c.label), ["MapNone: +14", "Map −4: +10", "Map −8: +6"], "an agile weapon's own penalty");
  assert.ok(plain.every((c) => !c.cls), "nothing to mark when nobody counts attacks");
  const second = attackChoices(variants, { ac: 24, attacks: 1 }, tr);
  assert.deepEqual(second.map((c) => c.label), ["MapNone: +16 · 8+", "Map −5: +11 · 13+", "Map −10: +6 · 18+"]);
  assert.deepEqual(second.map((c) => Boolean(c.cls)), [false, true, false]);
  assert.equal(attackChoices(variants, { attacks: 5 }, tr).findIndex((c) => c.cls), 2, "the fourth attack is like the third");
  assert.equal(needed(50, 10), "2+");
  assert.equal(needed(-5, 40), "20+");
});

test("a sheathed weapon says to draw it", () => {
  const f = face({ action: "strikeAny", dataset: { index: "2" }, label: "Javelin", glyph: "1" });
  assert.equal(f.dim, true);
  assert.equal(f.text, "Slot.DrawFirst");
});

test("skill actions roll against the right DC, with the attack penalty where it applies", () => {
  const d = data({ economy: { budget: 3, spent: 1, attacks: 1 }, target: { name: "Ogre", ac: 24, dcs: { will: 25, reflex: 22 } } });
  const demoralize = face({ action: "basicAction", dataset: { slug: "demoralize", statistic: "intimidation" }, label: "Demoralize", glyph: "1" }, d);
  assert.deepEqual([demoralize.mod, demoralize.need], ["+12", "13+"]);
  const trip = face({ action: "basicAction", dataset: { slug: "trip", statistic: "athletics" }, label: "Trip", glyph: "1" }, d);
  assert.deepEqual([trip.mod, trip.need], ["+9", "13+"]);
  assert.equal(face({ action: "basicAction", dataset: { slug: "stride" }, label: "Stride", glyph: "1" }, d).text, "25 Range.Unit");
});

test("spells say the save and DC, green when it's the target's weakest; spent ones say so", () => {
  const groups = [{ id: "3", uses: null, spells: [spell("fb", "Fireball", { save: "reflex", saveLabel: "Reflex", dc: 22, prepared: true })] }, { id: "4", uses: { value: 0, max: 2 }, spells: [spell("fly", "Fly")] }];
  const d = data({ spells: [{ id: "e", name: "Arcane", groups }], target: { name: "Ogre", lowSave: "reflex" } });
  const slot = { action: "spell", dataset: { entry: "e", id: "fb", group: "3", slot: "0" }, label: "Fireball", glyph: "2" };
  assert.deepEqual([face(slot, d).text, face(slot, d).good], ["Reflex 22", true]);
  groups[0].spells[0].expended = true;
  assert.deepEqual([face(slot, d).dim, face(slot, d).text], [true, "Slot.Spent"]);
  assert.equal(face({ action: "spell", dataset: { entry: "e", id: "fly", group: "4", slot: "0" }, label: "Fly" }, d).text, "Slot.NoSlots");
});

test("what costs more than is left fades with the reason, only on your turn", () => {
  const slot = { action: "itemAction", dataset: { id: "sc" }, label: "Sudden Charge", glyph: "2" };
  const spent = (n, moment = "turn") => data({ moment, economy: { budget: 3, spent: n, attacks: 0 } });
  assert.equal(face(slot, spent(1)).dim, false);
  assert.equal(face(slot, spent(2)).text, "Slot.NeedsActions");
  assert.equal(face(slot, spent(3)).text, "Slot.NoActions");
  assert.equal(face(slot, spent(3, "wait")).dim, false);
});

test("what isn't there now fades but keeps its place and name", () => {
  const f = slotFace({ action: "consumable", dataset: { id: "gone" }, now: null, label: "Elixir", img: "e.webp", glyph: "1" }, data(), tr);
  assert.deepEqual([f.label, f.dim, f.text], ["Elixir", true, "Slot.Gone"]);
  assert.equal(face({ action: "consumable", dataset: { id: "hp" }, label: "Healing Potion" }).text, "Slot.Left");
});

test("gold goes to the next planned step's slot only", () => {
  const plan = [{ label: "Stride", status: "done" }, { label: "Sword", status: "pending" }, { label: "Demoralize", status: "pending" }];
  assert.equal(isNextStep("Sword", plan), true);
  assert.equal(isNextStep("Stride", plan), false);
  assert.equal(isNextStep("Demoralize", plan), false);
  assert.equal(isNextStep("Sword", []), false);
  assert.equal(isNextStep("Sword", [{ label: "Swordmaster's Flourish", status: "pending" }]), false, "whole words");
});

test("a reaction beside the bar says how often it can still be used", () => {
  const entry = (value) => railOf(data({ actions: [{ id: "x", slug: "ferocity", name: "Ferocity", glyph: "R", frequency: { value, max: 1 } }] }), tr).entries[0];
  assert.deepEqual([entry(1).text, entry(1).dim], ["Slot.Left", false]);
  assert.deepEqual([entry(0).text, entry(0).dim], ["Slot.Used", true]);
});

test("the side panel follows the moment", () => {
  const fight = railOf(data({ target: { name: "Ogre", ac: 24 } }), tr);
  assert.equal(fight.title, "Rail.Reactions");
  assert.deepEqual(fight.entries.map((e) => e.label), ["Reactive Strike", "Shield Block"]);
  assert.deepEqual([fight.entries[0].mod, fight.entries[0].need], ["+16", "8+"], "with the weapon in hand, at no penalty");
  assert.deepEqual([fight.entries[1].dim, fight.entries[1].text], [true, "Slot.NotRaised"]);
  assert.equal(railOf(data({ shieldRaised: true }), tr).entries[1].dim, false);
  assert.ok(railOf(data({ economy: { budget: 3, spent: 0, reactionUsed: true } }), tr).entries.every((e) => e.dim));

  const exploring = railOf(data({ moment: "explore", exploration: [{ id: "a", name: "Scout", active: false }, { id: "b", name: "Defend", active: true }] }), tr);
  assert.deepEqual(exploring.entries.map((e) => [e.label, e.active]), [["Defend", true], ["Scout", false]]);

  const init = railOf(data({ moment: "init", initiative: [{ value: "perception", label: "Perception +10" }, { value: "stealth", label: "Stealth +8" }, { value: "nature", label: "Nature +3" }, { value: "arcana", label: "Arcana +1" }] }), tr);
  assert.deepEqual(init.entries.map((e) => [e.action, e.dataset.slug]), [["rollInit", "perception"], ["rollInit", "stealth"], ["rollInit", ""]], "Perception, Stealth, then any other");
  // Sorted by bonus, as the menu has them: higher skills don't push Perception and Stealth out.
  const high = railOf(data({ moment: "init", initiative: [{ value: "crafting", name: "Crafting", mod: 13 }, { value: "deception", name: "Deception", mod: 12 }, { value: "perception", name: "Perception", mod: 9 }, { value: "stealth", name: "Stealth", mod: 7 }] }), tr);
  assert.deepEqual(high.entries.map((e) => e.dataset.slug), ["perception", "stealth", ""]);
  // A sheet that rolls initiative with something else keeps it first.
  const own = railOf(data({ moment: "init", initiative: [{ value: "crafting", name: "Crafting", mod: 13, current: true }, { value: "perception", name: "Perception", mod: 9 }, { value: "stealth", name: "Stealth", mod: 7 }, { value: "nature", name: "Nature", mod: 2 }] }), tr);
  assert.deepEqual(own.entries.map((e) => e.dataset.slug), ["crafting", "perception", "stealth", ""]);
  assert.deepEqual(railOf(data({ moment: "init", initiative: [{ value: "perception", name: "Perception", mod: 5 }] }), tr).entries.map((e) => e.dataset.slug), ["perception"], "nothing else to pick: no Other");
  assert.equal(railOf(data({ moment: "dying" }), tr).entries[0].action, "recovery");
});

test("looking at the combat or downtime bar outside a fight: reactions beside it, and no Exploration tab", async () => {
  const { exploreShown } = await import("../scripts/domain/bar.js");
  const scouting = { moment: "explore", exploration: [{ id: "a", name: "Scout", active: true }] };
  assert.equal(railOf(data(scouting), tr).kind, "explore");
  assert.equal(railOf(data({ ...scouting, barView: "explore" }), tr).kind, "explore");
  assert.equal(railOf(data({ ...scouting, barView: "combat" }), tr).kind, "reactions");
  assert.equal(railOf(data({ ...scouting, barView: "downtime" }), tr).kind, "reactions");
  assert.equal(exploreShown({ moment: "explore" }), true);
  assert.equal(exploreShown({ moment: "explore", barView: "combat" }), false);
  assert.equal(exploreShown({ moment: "explore", barView: "downtime" }), false);
  assert.equal(exploreShown({ moment: "turn", barView: "explore" }), false, "never in a fight");
});

test("the roll needed counts flanking for melee, not for bows, throws and ranged spells", () => {
  const target = { name: "Ogre", ac: 24, rangedAc: 26 };
  const d = data({ target });
  d.strikes[0] = strike(0, "Bow", { ranged: true });
  d.strikes[1].altUsages = [{ index: 0, label: "Thrown", ranged: true, variants: [{ index: 0, label: "+16" }] }];
  const need = (dataset) => face({ action: "strikeAny", dataset, label: "x", glyph: "1" }, d).need;
  assert.deepEqual([need({ index: "0" }), need({ index: "1" }), need({ index: "1", alt: "0" })], ["10+", "8+", "10+"]);
  d.spells = [{ id: "e", name: "Arcane", groups: [{ id: "cantrips", spells: [spell("ig", "Ignition", { attack: true, mod: 16, ranged: true }), spell("sg", "Grasp", { attack: true, mod: 16, ranged: false, slot: 1 })] }] }];
  const cast = (id, slot) => face({ action: "spell", dataset: { entry: "e", id, group: "cantrips", slot }, label: id }, d).need;
  assert.deepEqual([cast("ig", "0"), cast("sg", "1")], ["10+", "8+"]);
});

test("a weapon that isn't ready says what the click does first", () => {
  const text = (auxiliary, hands = 1) => {
    const d = data();
    d.strikes[1] = strike(1, "Sword", { ready: false, hands, auxiliary });
    const f = face({ action: "strikeAny", dataset: { index: "1" }, label: "Sword", glyph: "1" }, d);
    assert.equal(f.dim, true);
    return f.text;
  };
  const aux = (annotation, hands) => ({ index: 0, annotation, hands });
  assert.equal(text([aux("draw", 1)]), "Slot.DrawFirst");
  assert.equal(text([aux("pick-up", 1)]), "Slot.PickUpFirst");
  assert.equal(text([aux("retrieve", 1)]), "Slot.TakeOutFirst");
  assert.equal(text([aux("sheathe", 0), aux("grip", 2)], 2), "Slot.BothHandsFirst");
  assert.equal(text([]), "Slot.Gone", "nothing a click could do");
});

test("a scroll's slot shows what casting it costs, also one placed before", () => {
  const d = data({ inventory: [{ id: "sc", name: "Scroll", img: "s.webp", glyph: "2", quantity: 1, uses: null }] });
  assert.equal(face({ action: "consumable", dataset: { id: "sc" }, label: "Scroll", glyph: "1" }, d).glyph, "2");
});

const { slotsHtml: drawSlots } = await import("../scripts/ui/dock-view.js");
const macro = (label, img) => ({ action: "macro", macro: true, dataset: {}, label, img });
const namedSlots = (html) => html.split("<a ").slice(1).filter((a) => a.includes("docker-hb-named")).map((a) => /aria-label="([^"]*)"/.exec(a)[1]);

test("the bar shows pictures; names on every slot and pictures alone are settings", () => {
  const bar = (extra) => drawSlots({ hotbar: [macro("A", "a.webp")], moment: "turn", ...extra }, (k) => k);
  assert.match(bar({}), /class="docker-slots docker-compact /);
  assert.match(bar({ slotNames: true }), /class="docker-slots docker-names /);
  assert.match(bar({ slotNames: true, iconsOnly: true }), /class="docker-slots docker-compact docker-icons /, "the same small dock");
  assert.doesNotMatch(bar({ iconsOnly: true }), /docker-hb-named/, "no names over the pictures");
});

test("pictures alone tell the roll on hover", () => {
  const hotbar = [{ action: "skill", dataset: { slug: "stealth" }, label: "Stealth" }];
  const html = (iconsOnly) => drawSlots({ hotbar, iconsOnly, moment: "turn", skills: [{ slug: "stealth", label: "Stealth", mod: 9, rank: 1 }] }, (k) => k);
  assert.match(html(true), /data-tooltip="Stealth&lt;br&gt;\+9"/);
  assert.match(html(false), /data-tooltip="Stealth"/);
});

test("a slot too small for its reason says it on hover", () => {
  const hotbar = [{ action: "basicAction", dataset: { slug: "stride" }, now: { slug: "stride" }, label: "Stride", glyph: "1" }, { action: "skill", dataset: { slug: "gone" }, label: "Lore" }];
  const html = drawSlots({ hotbar, moment: "turn", economy: { budget: 3, spent: 3 }, basicActions: [{ slug: "stride", name: "Stride", glyph: "1" }], skills: [] }, (k) => k);
  const [, stride, lore] = html.split("<a ");
  assert.match(stride, /docker-spent-out[\s\S]*data-hint="Slot\.NoActions"/, "on every slot alike, so the picture just greys");
  assert.match(lore, /data-tooltip="Lore&lt;br&gt;Slot\.Gone"/);
  assert.doesNotMatch(lore, /docker-spent-out/);
});

test("a slot keeps its name when its picture doesn't tell it apart", () => {
  const hotbar = [macro("Own", "own.webp"), macro("Sword", "sword.webp"), macro("Sword damage", "sword.webp"), macro("No picture", null), macro("Stock", "systems/pf2e/icons/default-icons/feat.svg"), null];
  assert.deepEqual(namedSlots(drawSlots({ hotbar, moment: "turn" }, (k) => k)), ["Sword", "Sword damage", "No picture", "Stock"]);
});

test("an action with an icon of its own needs no name, a roll does", () => {
  const data = {
    moment: "explore", strikes: [], actions: [], saves: [{ slug: "will", label: "Will", mod: 3 }], skills: [{ slug: "stealth", label: "Stealth", mod: 5, actions: [] }],
    basicActions: [{ slug: "stride", name: "Stride", glyph: "1" }],
    hotbar: [{ action: "basicAction", dataset: { slug: "stride" }, label: "Stride" }, { action: "skill", dataset: { slug: "stealth" }, label: "Stealth" }, { action: "save", dataset: { slug: "will" }, label: "Will" }],
  };
  assert.deepEqual(namedSlots(drawSlots(data, (k) => k)), ["Stealth", "Will"]);
});

test("a spell with uses says how many are left: on the bar where there is room, in the Spells tab always", async () => {
  const { dockHtml } = await import("../scripts/ui/dock-view.js");
  const spells = (extra) => [{ id: "e", name: "Innate", groups: [{ id: "1", label: "1st", uses: null, spells: [{ id: "f", name: "Fear", slot: 0, rank: 1, uses: { value: 1, max: 3 }, ...extra }] }] }];
  const slot = { action: "spell", dataset: { entry: "e", id: "f", group: "1", slot: "0" }, now: { entry: "e", id: "f", group: "1", slot: "0" }, label: "Fear" };
  const words = (key) => (key === "Slot.Left" ? "{n} left" : key);
  const on = (extra) => slotFace(slot, { spells: spells(extra), moment: "explore" }, words).text;
  assert.equal(on({}), "1 left");
  assert.equal(on({ save: "will", saveLabel: "Will", dc: 20 }), "Will 20");
  const tab = (extra) => dockHtml({ name: "A", hp: {}, saves: [], conditions: [], strikes: [], actions: [], skills: [], inventory: [], spells: spells(extra) }, { tab: "spells" }, words).split("docker-drawer")[1];
  assert.match(tab({ save: "will", saveLabel: "Will", dc: 20 }), /Will 20[\s\S]*docker-uses[^>]*>1\/3</);
  assert.match(tab({}), /docker-uses[^>]*>1\/3</);
  assert.doesNotMatch(tab({}), /1 left/, "once is enough");
});

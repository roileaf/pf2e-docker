import test from "node:test";
import assert from "node:assert/strict";
import { conditionList, conditionValue, effectList, skillActionMap, spellEntries, strikeList, values } from "../scripts/foundry/actor-data.js";

test("values() reads collections, arrays, and plain objects keyed by id", () => {
  assert.deepEqual(values({ contents: [1, 2] }), [1, 2]);
  assert.deepEqual(values([3]), [3]);
  assert.deepEqual(values({ 0: "a", 1: "b" }), ["a", "b"]);
  assert.deepEqual(values(null), []);
  assert.deepEqual(values("text"), []);
});

test("a modular weapon's options, an object keyed by value, don't break the dock", () => {
  const modular = {
    label: "Adjust Modular", annotation: "modular", actions: 1,
    options: { 0: { value: "0", label: "Piercing", selected: true }, 1: { value: "1", label: "Slashing and Versatile B", selected: false } },
  };
  const [strike] = strikeList({ system: { actions: [{ type: "strike", slug: "bayonet", label: "Bayonet", item: { id: "b1" }, variants: [{ label: "+7" }], auxiliaryActions: [modular] }] } });
  assert.deepEqual(strike.auxiliary[0].options, [{ value: "0", label: "Piercing" }, { value: "1", label: "Slashing and Versatile B" }]);
});

test("system actions are grouped by the skills they roll, saves left out", () => {
  const map = skillActionMap([
    { slug: "climb", name: "Climb", cost: 1, statistic: "athletics", traits: [] },
    { slug: "escape", name: "Escape", cost: 1, statistic: ["unarmed", "acrobatics", "athletics"], traits: [] },
    { slug: "grab-an-edge", name: "Grab an Edge", cost: "reaction", statistic: ["reflex", "acrobatics"], traits: [] },
    { slug: "earn-income", name: "Earn Income", statistic: ["crafting"], traits: ["downtime"] },
    { slug: "interact", name: "Interact", cost: 1, traits: [] },
  ]);
  assert.deepEqual(map.athletics.map((a) => a.slug), ["climb", "escape"]);
  assert.deepEqual(map.acrobatics.map((a) => a.slug), ["escape", "grab-an-edge"]);
  assert.equal(map.acrobatics[1].glyph, "R");
  assert.equal(map.crafting[0].kind, "downtime");
  assert.equal(map.reflex, undefined);
  assert.equal(map.unarmed, undefined);
});

const grant = { key: "GrantItem", uuid: "Compendium.pf2e.conditionitems.Item.x" };
const timer = (id, extra = {}) => ({ id, name: "Stunned (3 rounds)", img: "s.webp", system: { tokenIcon: { show: false }, duration: { unit: "rounds", value: 3 }, rules: [grant], ...extra }, remainingDuration: { expired: false, remaining: 18 } });
const stunned = (granter) => ({ id: "c", slug: "stunned", name: "Stunned 1", value: 1, img: "s.webp", flags: { pf2e: granter ? { grantedBy: { id: granter } } : {} } });
const afflicted = (conditions, effect) => ({ conditions: { active: conditions }, itemTypes: { effect } });

test("a condition without a value counts as there: quickened gives its action", () => {
  const actor = { conditions: { active: [{ id: "q", slug: "quickened", name: "Quickened", value: null }] } };
  assert.equal(conditionValue(actor, "quickened"), 1);
  assert.equal(conditionValue(actor, "slowed"), 0);
});

test("a condition for a set time is one icon with its time, not two", () => {
  const actor = afflicted([stunned("t")], [timer("t")]);
  assert.equal(conditionList(actor)[0].remaining, 18);
  assert.deepEqual(effectList(actor), []);
});

test("an effect that does more than time a condition keeps its own icon", () => {
  for (const extra of [{ tokenIcon: { show: true } }, { rules: [grant, { key: "FlatModifier" }] }]) {
    const actor = afflicted([stunned("t")], [timer("t", extra)]);
    assert.equal(effectList(actor).length, 1);
    assert.equal(conditionList(actor)[0].remaining, null);
  }
  assert.equal(effectList(afflicted([], [timer("t")])).length, 1, "its condition is gone: nothing else shows it");
  assert.equal(effectList(afflicted([stunned()], [timer("t")])).length, 1, "another one's condition");
});

test("innate spells keep their uses, and those without a limit are never spent", async () => {
  const spell = (id, atWill = false) => ({ id, name: id, atWill, system: { time: { value: "2" } } });
  // As the system gives them: an innate spell without uses counts as expended, cantrips too.
  const active = [
    { spell: spell("fear"), uses: { value: 1, max: 3 }, expended: false },
    { spell: spell("light", true), uses: undefined, expended: true },
    { spell: spell("fly"), uses: { value: 0, max: 1 }, expended: true },
  ];
  const entry = { id: "i", name: "Innate", getSheetData: async () => ({ groups: [{ id: 1, label: "1st", active }] }) };
  const [{ groups: [{ spells }] }] = await spellEntries({ spellcasting: { regular: [entry] } });
  assert.deepEqual(spells.map((s) => [s.id, s.uses, s.expended]), [["fear", { value: 1, max: 3 }, false], ["light", null, false], ["fly", { value: 0, max: 1 }, true]]);
});

test("each spellcasting entry says how it casts, with its DC and attack", async () => {
  const entry = (extra) => ({ id: "w", name: "Arcane Prepared Spells", getSheetData: async () => ({ groups: [{ id: 1, label: "1st", active: [{ spell: { id: "f", name: "Fear", system: { time: { value: "2" } } } }] }] }), ...extra });
  const [prepared, flexible, ritual] = await Promise.all([
    spellEntries({ spellcasting: { regular: [entry({ system: { prepared: { value: "prepared" } }, statistic: { dc: { value: 21 }, check: { mod: 11 } } })] } }),
    spellEntries({ spellcasting: { regular: [entry({ isFlexible: true, system: { prepared: { value: "prepared" } } })] } }),
    spellEntries({ spellcasting: { regular: [], ritual: entry({ id: "rituals", statistic: null }) } }),
  ]);
  assert.deepEqual([prepared[0].kind, prepared[0].dc, prepared[0].mod], ["prepared", 21, 11]);
  assert.equal(flexible[0].kind, "flexible");
  assert.deepEqual([ritual[0].dc, ritual[0].mod], [null, null]);
});

test("rituals come after the other spells, and stay off the bar", async () => {
  const { defaultBar } = await import("../scripts/domain/bar.js");
  const ritual = { id: "r", name: "Commune", atWill: true, isRitual: true, system: { time: { value: "1 day" }, ritual: {} } };
  const entry = { id: "rituals", name: "Rituals", isRitual: true, statistic: null, getSheetData: async () => ({ groups: [{ id: 6, label: "6th", active: [{ spell: ritual, expended: false }] }] }) };
  const [spells] = await spellEntries({ spellcasting: { regular: [], ritual: entry } });
  assert.deepEqual([spells.ritual, spells.groups[0].spells[0].glyph, spells.groups[0].spells[0].cost], [true, "1 day", null]);
  assert.ok(defaultBar({ spells: [spells] }).every((slot) => slot?.action !== "spell"));
});

test("a mythic character has mythic points where others have hero points", async () => {
  const { storyPoints } = await import("../scripts/foundry/actor-data.js");
  const resources = (hero, mythic) => ({ system: { resources: { heroPoints: hero, mythicPoints: mythic } } });
  assert.deepEqual(storyPoints(resources({ value: 1, max: 3 }, { value: 0, max: 0 })), { key: "heroPoints", value: 1, max: 3 });
  assert.deepEqual(storyPoints(resources({ value: 0, max: 0 }, { value: 2, max: 3 })), { key: "mythicPoints", value: 2, max: 3 });
  assert.equal(storyPoints(resources({ value: 0, max: 0 })), null);
  assert.equal(storyPoints({ system: {} }), null);
});

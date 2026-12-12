// Starfinder's Area Fire and Auto-Fire: a weapon fired at an area, with a DC the targets save against instead of an
// attack roll, and two actions (one for a grenade).
import test from "node:test";
import assert from "node:assert/strict";

globalThis.game ??= { i18n: { localize: (key) => ({ "PF2E.Actions.AreaFire.Title": "Area Fire", "PF2E.Actions.AutoFire.Title": "Auto-Fire", "PF2E.NPCAttackRanged": "Ranged" })[key] ?? key, format: (key) => key } };
const { strikeList } = await import("../scripts/foundry/actor-data.js");

const item = (over = {}) => ({ img: "gun.webp", isRanged: true, baseType: "flamethrower", system: { usage: { hands: 2 } }, ...over });
const normal = (it) => ({ type: "strike", label: "Flame Pistol", totalModifier: 9, item: it, variants: [{ label: "+9" }, { label: "+4 (MAP -5)" }], damage() {} });
const area = (kind, it, dc = 20) => ({ type: kind, slug: "flamethrower", label: "Flamethrower", attackRollType: kind === "auto-fire" ? "PF2E.Actions.AutoFire.Title" : "PF2E.Actions.AreaFire.Title", item: it, statistic: { dc: { value: dc } }, glyph: "D", traits: [{ name: "attack", label: "Attack" }], variants: [{ label: `${kind === "auto-fire" ? "Auto-Fire" : "Area Fire"} (DC ${dc})` }], altUsages: [] });

test("an area weapon is on the dock, with its DC and its two actions", () => {
  const gun = item();
  const entry = { ...area("area-fire", gun), altUsages: [normal(gun)] };
  const [strike] = strikeList({ system: { actions: [entry] } });
  assert.ok(strike, "not left out for not being a plain strike");
  assert.deepEqual(strike.area, { kind: "area-fire", label: "Area Fire", cost: 2, dc: 20 });
  assert.deepEqual(strike.variants.map((v) => v.label), ["DC 20"]);
  assert.equal(strike.variants[0].title, "Area Fire (DC 20)");
  assert.equal(strike.hasDamage, false, "its damage comes with the area's chat card");
  assert.equal(strike.altUsages[0].label, "Ranged", "the same weapon as a plain Strike");
  assert.equal(strike.altUsages[0].area, null);
});

test("a grenade is thrown at an area for one action", () => {
  const grenade = item({ baseType: "grenade" });
  const [strike] = strikeList({ system: { actions: [area("area-fire", grenade, 18)] } });
  assert.equal(strike.area.cost, 1);
});

test("an automatic weapon offers Auto-Fire beside its Strike", () => {
  const gun = item({ baseType: "rotolaser" });
  const [strike] = strikeList({ system: { actions: [{ ...normal(gun), altUsages: [area("auto-fire", gun, 21)] }] } });
  assert.equal(strike.area, null);
  const [alt] = strike.altUsages;
  assert.equal(alt.label, "Auto-Fire");
  assert.deepEqual(alt.area, { kind: "auto-fire", label: "Auto-Fire", cost: 2, dc: 21 });
  assert.deepEqual(alt.variants.map((v) => v.label), ["DC 21"]);
  assert.equal(alt.hasDamage, false);
});

const areaStrike = () => ({ index: 0, label: "Flamethrower", img: "f.webp", ready: true, slug: "flamethrower", traits: [], variants: [{ index: 0, label: "DC 20", title: "Area Fire (DC 20)" }], hasDamage: false, area: { kind: "area-fire", label: "Area Fire", cost: 2, dc: 20 }, altUsages: [], auxiliary: [] });

test("a bar slot for Area Fire shows the DC and two actions, not a roll to hit", async () => {
  const { slotFace } = await import("../scripts/domain/bar.js");
  const data = { strikes: [areaStrike()], target: { ac: 18 }, economy: { budget: 3, spent: 0, attacks: 0 }, moment: "turn" };
  const face = slotFace({ action: "strikeAny", now: { index: 0 }, label: "Flamethrower" }, data, (key) => key);
  assert.equal(face.mod, "DC 20");
  assert.equal(face.need, "");
  assert.equal(face.glyph, "2");
});

test("Find offers Area Fire once, at its DC and cost", async () => {
  const { buildCommands } = await import("../scripts/ui/search.js");
  const [command] = buildCommands({ strikes: [areaStrike()], economy: { attacks: 1 } }, (key) => key);
  assert.deepEqual(command.choices.map((c) => [c.label, c.glyph, c.dataset.variant]), [["Area Fire DC 20", "2", 0]]);
});

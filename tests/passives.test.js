// Abilities that are always on (auras, senses, Lightning Retaliation…) are listed under the actions, auras first.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.game ??= { i18n: { localize: (key) => key } };
const { passiveList } = await import("../scripts/foundry/actor-data.js");

const ability = (id, name, { cost = null, traits = [], rules = [] } = {}) => ({ id, name, img: `${id}.webp`, slug: id, system: { actionType: { value: cost ? "action" : "passive" }, actions: { value: cost }, traits: { value: traits }, rules } });

test("passives: no cost, auras first with their radius, then by name", () => {
  const actor = { type: "npc", itemTypes: { action: [
    ability("breath", "Breath Weapon", { cost: 2 }),
    ability("retaliate", "Lightning Retaliation"),
    ability("dark", "Darkvision"),
    ability("fear", "Frightful Presence", { traits: ["aura", "fear"], rules: [{ key: "Aura", radius: 90 }] }),
  ], feat: [] } };
  assert.deepEqual(passiveList(actor).map((p) => [p.name, p.aura, p.radius]), [
    ["Frightful Presence", true, 90],
    ["Darkvision", false, null],
    ["Lightning Retaliation", false, null],
  ]);
  assert.deepEqual(passiveList({ ...actor, type: "familiar" }), [], "a familiar's are among its abilities already");
  const pc = { type: "character", itemTypes: { action: [ability("notice", "Avoid Notice", { traits: ["exploration"] }), ability("craft", "Craft", { traits: ["downtime"] }), ability("dark", "Darkvision")], feat: [] } };
  assert.deepEqual(passiveList(pc), [], "a character's are its feats; its cost-free actions are activities");
  assert.deepEqual(passiveList({ type: "npc", itemTypes: pc.itemTypes }).map((p) => p.name), ["Darkvision"], "exploration and downtime activities aren't always on");
});

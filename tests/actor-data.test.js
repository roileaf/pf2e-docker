import test from "node:test";
import assert from "node:assert/strict";
import { conditionList, conditionValue, effectList, skillActionMap } from "../scripts/foundry/actor-data.js";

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

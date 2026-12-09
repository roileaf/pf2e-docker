import test from "node:test";
import assert from "node:assert/strict";
import { skillActionMap } from "../scripts/foundry/actor-data.js";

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

// The encounter's threat, from the system's own XP rules.
import test from "node:test";
import assert from "node:assert/strict";
import { encounterRating } from "../scripts/foundry/gm.js";

const hero = (level) => ({ type: "character", hasPlayerOwner: true, alliance: "party", level });
const fightOf = (...actors) => ({ combatants: { size: actors.length, contents: actors.map((actor) => ({ actor })) } });

function setup() {
  const calls = [];
  globalThis.game = { pf2e: { settings: { variants: { pwol: { enabled: true } } }, gm: { calculateXP: (...args) => { calls.push(args); return { rating: "low", totalXP: 60 }; } } } };
  return calls;
}

test("hazards are counted as hazards, and bystanders not at all", () => {
  const calls = setup();
  const trap = { type: "hazard", level: 4, isComplex: true, alliance: null };
  const result = encounterRating(fightOf(hero(3), hero(4), { type: "npc", level: 5, alliance: "opposition" }, trap, { type: "npc", level: 9, alliance: null }));
  assert.deepEqual(result, { rating: "low", xp: 60, partyLevel: 4 });
  // The system reads each hazard's level and whether it is complex.
  assert.deepEqual(calls[0], [4, 2, [5], [trap], { pwol: true }]);
});

test("nobody to fight, nothing to rate", () => {
  setup();
  assert.equal(encounterRating(fightOf(hero(3), { type: "npc", level: 9, alliance: null })), null);
});

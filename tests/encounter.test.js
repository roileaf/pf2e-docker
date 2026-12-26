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
  assert.deepEqual(result, { rating: "low", xp: 60, partyLevel: 4, size: 2 });
  // The system reads each hazard's level and whether it is complex.
  assert.deepEqual(calls[0], [4, 2, [5], [trap], { pwol: true }]);
});

// PF2e puts a character no player owns on the other side until someone says otherwise.
const unowned = (level, set) => ({ type: "character", hasPlayerOwner: false, alliance: set === undefined ? "opposition" : set, _source: { system: { details: set === undefined ? {} : { alliance: set } } }, level });
const kobolds = [3, 4].map((level) => ({ type: "npc", level, alliance: "opposition" }));

test("a character no player owns is in the party, not a foe", () => {
  const calls = setup();
  const result = encounterRating(fightOf(hero(5), ...[5, 5, 5, 5].map((level) => unowned(level)), ...kobolds));
  assert.equal(result.size, 5);
  assert.deepEqual(calls[0].slice(0, 3), [5, 5, [3, 4]]);
});

test("a character the GM set against the party is a foe, a neutral one neither", () => {
  const calls = setup();
  const turned = { ...hero(6), alliance: "opposition", _source: { system: { details: { alliance: "opposition" } } } };
  const result = encounterRating(fightOf(hero(5), unowned(7, "opposition"), turned, unowned(9, null), ...kobolds));
  assert.equal(result.size, 1);
  assert.deepEqual(calls[0].slice(0, 3), [5, 1, [7, 6, 3, 4]]);
});

test("nobody to fight, nothing to rate", () => {
  setup();
  assert.equal(encounterRating(fightOf(hero(3), { type: "npc", level: 9, alliance: null })), null);
});

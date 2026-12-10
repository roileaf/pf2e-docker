// A secret party check must not show dice: no chat card per roll, and no thrown or typed-in dice.
import test from "node:test";
import assert from "node:assert/strict";
import { rollPartyCheck } from "../scripts/foundry/gm.js";

test("secret party checks roll blind, without cards, and whisper one result to the GMs", async () => {
  const asked = [];
  const cards = [];
  const member = { name: "Ed", perception: { label: "Perception", roll: async (options) => { asked.push(options); return { total: 17, dice: [{ total: 9 }], degreeOfSuccess: 2 }; } } };
  const users = [{ id: "gm", isGM: true }, { id: "p1", isGM: false }];
  globalThis.game = { i18n: { localize: (key) => key, format: (key) => key }, users };
  globalThis.ChatMessage = { create: async (data) => cards.push(data) };
  const results = await rollPartyCheck([member], "perception", { dc: 15 });
  assert.equal(asked[0].messageMode, "blind");
  assert.equal(asked[0].createMessage, false);
  assert.deepEqual(asked[0].dc, { value: 15 });
  assert.deepEqual(results, [{ name: "Ed", total: 17, die: 9, degree: 2 }]);
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0].whisper, ["gm"]);
  assert.equal(cards[0].rolls, undefined);
});

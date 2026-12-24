import assert from "node:assert/strict";
import test from "node:test";
import { allTaken, covers, defeated, freeOf, nextTick, shownEntries, splitCoins, sumCoins, tickState } from "../scripts/domain/loot.js";

const pile = (entries, extra = {}) => ({ entries, coins: {}, ...extra });

test("coins split evenly, what can't be split is left over", () => {
  assert.deepEqual(splitCoins({ gp: 14, sp: 6, cp: 5 }, 4), { each: { gp: 3, sp: 6, cp: 6 }, rest: { cp: 1 } });
  assert.deepEqual(splitCoins({ pp: 1 }, 4), { each: { gp: 2, sp: 5 }, rest: {} });
  assert.deepEqual(splitCoins({ cp: 3 }, 4), { each: {}, rest: { cp: 3 } });
  assert.deepEqual(splitCoins({ credits: 101, upb: 9 }, 4), { each: { credits: 25, upb: 2 }, rest: { credits: 1, upb: 1 } });
  assert.deepEqual(splitCoins({ pp: 2 }, 0), { each: {}, rest: { pp: 2 } });
});

test("no copper is made or lost in a split", () => {
  const worth = (c) => (c.gp ?? 0) * 100 + (c.sp ?? 0) * 10 + (c.cp ?? 0);
  for (let coppers = 0; coppers < 700; coppers += 13) for (let n = 1; n < 8; n += 1) {
    const { each, rest } = splitCoins({ cp: coppers }, n);
    assert.equal(worth(each) * n + worth(rest), coppers);
  }
});

test("purses add up, and pay by changing coins", () => {
  assert.deepEqual(sumCoins([{ gp: 2, cp: 1 }, { gp: 1 }, null]), { gp: 3, cp: 1 });
  assert.equal(covers({ gp: 1 }, { sp: 9 }), true);
  assert.equal(covers({ sp: 9 }, { gp: 1 }), false);
  assert.equal(covers({ gp: 50 }, { credits: 1 }), false);
});

test("the tick for several follows what is still there to hand out", () => {
  const taken = { actor: "a", on: false, to: { name: "Seoni" } };
  const p = pile([{ actor: "a", on: true }, { actor: "b", on: false }, taken, { actor: "b", on: true, gone: true }]);
  assert.equal(tickState(freeOf(p)), "some");
  assert.equal(nextTick(freeOf(p)), true);
  assert.equal(tickState(freeOf(p, "a")), "all");
  assert.equal(nextTick(freeOf(p, "a")), false);
  assert.equal(tickState(freeOf(p, "b")), "none");
  assert.equal(tickState([]), null);
});

test("a pile is over once everything shown and the coins have gone", () => {
  assert.equal(shownEntries(pile([{ on: false }, { on: true }])).length, 1);
  assert.equal(allTaken(pile([{ on: false }, { on: true, to: {} }])), true);
  assert.equal(allTaken(pile([{ on: true }])), false);
  assert.equal(allTaken(pile([], { coins: { gp: 1 } })), false);
  assert.equal(allTaken(pile([], { coins: { gp: 1 }, coinsTo: { kind: "split" } })), true);
});

test("only opponents that went down are looted, each once", () => {
  const actor = (uuid, extra = {}) => ({ uuid, type: "npc", hasPlayerOwner: false, isDead: false, ...extra });
  const linked = actor("boss", { isDead: true });
  const list = defeated([{ actor: linked }, { actor: linked }, { actor: actor("ran") }, { actor: actor("marked"), defeated: true }, { actor: actor("pet", { isDead: true, hasPlayerOwner: true }) }, { actor: actor("pc", { type: "character", isDead: true }) }, { actor: null, defeated: true }]);
  assert.deepEqual(list.map(({ uuid }) => uuid), ["boss", "marked"]);
});

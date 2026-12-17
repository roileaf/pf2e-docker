import test from "node:test";
import assert from "node:assert/strict";
import { HERO_DECK_JOURNAL, deckEntries, giveWrites, holders, newCards, searchCards, splitHeroText, swapCards } from "../scripts/domain/hero-cards.js";

const page = (id) => `${HERO_DECK_JOURNAL}.JournalEntryPage.${id}`;

test("a deck's table results become cards, once each, named from the link when it has a label", () => {
  const entries = deckEntries([
    { _id: "r1", description: `@UUID[${page("a")}]{Run and Shoot}`, drawn: true },
    { _id: "r2", description: `@UUID[${page("b")}]` },
    { _id: "r3", documentUuid: page("c"), description: "Last Stand" },
    { _id: "r4", description: `@UUID[${page("a")}]{Run and Shoot}` },
    { _id: "r5", description: "no card here" },
  ]);
  assert.deepEqual(entries, [
    { uuid: page("a"), label: "Run and Shoot", resultId: "r1", drawn: true },
    { uuid: page("b"), label: "", resultId: "r2", drawn: false },
    { uuid: page("c"), label: "Last Stand", resultId: "r3", drawn: false },
  ]);
});

test("a page of the system's deck splits into its trigger and its effect; other decks are all effect", () => {
  assert.deepEqual(splitHeroText("<p>Play when you Stride.</p><hr><p>You Strike.</p>", page("a")), { trigger: "Play when you Stride.", effect: "<p>You Strike.</p>" });
  assert.deepEqual(splitHeroText("<p>Only one paragraph.</p>", page("a")), { trigger: "", effect: "<p>Only one paragraph.</p>" });
  assert.deepEqual(splitHeroText("<p>A.</p><p>B.</p>", "JournalEntry.mine.JournalEntryPage.x"), { trigger: "", effect: "<p>A.</p><p>B.</p>" });
});

test("Give adds each picked card to those who don't hold it, and leaves out who gets nothing", () => {
  const hands = { a: [{ name: "X", uuid: "x" }], b: [] };
  const writes = giveWrites(hands, ["a", "b"], [{ name: "X", uuid: "x", resultId: "r" }, { name: "Y", uuid: "y" }]);
  assert.deepEqual(writes, [
    { id: "a", added: [{ name: "Y", uuid: "y" }], hand: [{ name: "X", uuid: "x" }, { name: "Y", uuid: "y" }] },
    { id: "b", added: [{ name: "X", uuid: "x", resultId: "r" }, { name: "Y", uuid: "y" }], hand: [{ name: "X", uuid: "x" }, { name: "Y", uuid: "y" }] },
  ]);
  assert.deepEqual(giveWrites(hands, ["a"], [{ name: "X", uuid: "x" }]), []);
  assert.deepEqual(holders(hands, ["a", "b"]), { x: ["a"] });
});

test("a trade swaps one card each way, or nothing if one is gone", () => {
  const mine = [{ name: "A", uuid: "a" }, { name: "B", uuid: "b" }];
  const theirs = [{ name: "C", uuid: "c" }];
  assert.deepEqual(swapCards(mine, theirs, "a", "c"), { mine: [{ name: "B", uuid: "b" }, { name: "C", uuid: "c" }], theirs: [{ name: "A", uuid: "a" }] });
  assert.equal(swapCards(mine, theirs, "a", "z"), null);
});

test("new cards are the ones a hand didn't have before, repeats counted", () => {
  const before = [{ uuid: "a" }, { uuid: "b" }];
  assert.deepEqual(newCards(before, [{ uuid: "b" }, { uuid: "c" }]), [{ uuid: "c" }]);
  assert.deepEqual(newCards([{ uuid: "a" }], [{ uuid: "a" }, { uuid: "a" }]), [{ uuid: "a" }]);
  assert.deepEqual(newCards(before, [{ uuid: "a" }]), []);
});

test("the deck can be searched by name, trigger or text", () => {
  const cards = [{ name: "Run and Shoot", trigger: "<p>Play when you <b>Stride</b>.</p>", effect: "ranged Strike" }, { name: "Last Stand", trigger: "", effect: "<p>You stay at 1 HP</p>" }];
  assert.equal(searchCards(cards, "").length, 2);
  assert.deepEqual(searchCards(cards, "stride").map((c) => c.name), ["Run and Shoot"]);
  assert.deepEqual(searchCards(cards, "1 hp").map((c) => c.name), ["Last Stand"]);
  assert.deepEqual(searchCards(cards, "shoot stand"), []);
});

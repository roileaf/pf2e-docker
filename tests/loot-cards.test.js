import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const localize = (key) => key.split(".").reduce((at, part) => at?.[part], lang) ?? key;
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
globalThis.CONFIG ??= {};
globalThis.game = { ...globalThis.game, i18n: { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, name) => data[name]) } };
const { gmLoot, playerLoot } = await import("../scripts/ui/loot.js");

const entry = (key, extra = {}) => ({ key, actor: "a", item: key, name: key, type: "weapon", quantity: 1, on: true, to: null, source: { name: key }, ...extra });
const pile = (entries, extra = {}) => ({ id: "p", at: 1, shown: true, sources: [{ actor: "a", name: "Goblin" }], entries, coins: {}, coinsTo: null, ...extra });

test("an unidentified item's real name is for the GM alone", () => {
  const p = pile([entry("Unusual Liquid", { source: { name: "Healing Potion" } })]);
  assert.match(gmLoot(p, { open: true }), /really Healing Potion/);
  assert.doesNotMatch(playerLoot(p, { taker: "Seoni" }), /Healing Potion/);
});

test("players see only what is ticked", () => {
  const html = playerLoot(pile([entry("Sword"), entry("Secret letter", { on: false })]), { taker: "Seoni" });
  assert.match(html, /Sword/);
  assert.doesNotMatch(html, /Secret letter/);
  assert.match(html, /1 left to take/);
});

test("the GM's ticks: all of it, one creature's, and a dash for some", () => {
  const all = (html) => html.match(/<input type="checkbox" data-in="tickAll" data-from=""[^>]*>/)[0];
  assert.match(all(gmLoot(pile([entry("a"), entry("b")]), { open: true })), / checked/);
  assert.match(all(gmLoot(pile([entry("a"), entry("b", { on: false })]), { open: true })), / data-some/);
  assert.match(all(gmLoot(pile([entry("a", { to: { name: "Seoni" } })]), { open: true })), / disabled/);
  assert.match(gmLoot(pile([entry("a")]), { open: true }), /data-in="tickAll" data-from="a"/);
});

test("taken: who has it, with Undo for the GM only", () => {
  const p = pile([entry("Sword", { to: { name: "Valeros" } })]);
  assert.match(gmLoot(p, { open: true }), /Valeros<\/b><button[^>]*data-in="undo"/);
  assert.match(playerLoot(p, { taker: "Seoni" }), /Valeros/);
  assert.doesNotMatch(playerLoot(p, { taker: "Seoni" }), /data-in="(undo|take|stash)"/);
});

test("the coins say what each gets, and can't be split between nobody", () => {
  const p = pile([], { coins: { gp: 14, sp: 6, cp: 5 } });
  assert.match(playerLoot(p, { taker: "Seoni", heroes: 4 }), /3 gp, 6 sp, 6 cp each for 4, 1 cp to the stash/);
  assert.doesNotMatch(playerLoot(p, { taker: "Seoni", heroes: 0 }), /data-in="split"/);
});

test("without a character of their own a player can still fill the stash", () => {
  const html = playerLoot(pile([entry("Sword")]), { taker: null });
  assert.doesNotMatch(html, /data-in="take"/);
  assert.match(html, /data-in="stash"/);
});

test("names are text, not markup", () => {
  assert.doesNotMatch(gmLoot(pile([entry("<img onerror=x>")]), { open: true }) + playerLoot(pile([entry("<img onerror=x>")])), /<img onerror/);
});

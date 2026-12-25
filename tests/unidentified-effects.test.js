// An effect the GM keeps unidentified: players aren't told of it anywhere, not even on their own character.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
const as = (isGM) => { globalThis.game = { system: { id: "pf2e" }, user: { isGM }, settings: { get: () => null }, i18n: { localize: (key) => key, format: (key) => key } }; };
as(false);
const { cardEffects, conditionList, effectList } = await import("../scripts/foundry/actor-data.js");
const { counterables } = await import("../scripts/foundry/counteract.js");
const { endingNow } = await import("../scripts/ui/ribbon.js");

const effect = (id, name, unidentified, extra = {}) => ({
  id, uuid: id, name, slug: "", img: `${id}.webp`, type: "effect", isExpired: false, isIdentified: !unidentified, fromSpell: true, remainingDuration: { expired: false, remaining: 6 },
  system: { unidentified, duration: { unit: "rounds" }, tokenIcon: { show: true }, rules: [], traits: { value: ["curse"] }, ...extra },
});
/** The player's own character, with an effect they know of and one they don't. */
function character(...more) {
  const effects = [effect("bless", "Bless", false), effect("hex", "Secret Hex", true), ...more];
  const actor = { isOwner: true, hasPlayerOwner: true, items: new Map(effects.map((e) => [e.id, e])), itemTypes: { effect: effects, affliction: [], condition: [] }, conditions: { active: [] } };
  for (const e of effects) e.actor = actor;
  return actor;
}

test("only the GM's lists have it: the dock, the cards, the hourglass, what can be counteracted", () => {
  const lists = {
    dock: (actor) => effectList(actor).map(({ label }) => label),
    cards: (actor) => cardEffects(actor, { known: true }).map(({ label }) => label),
    hourglass: (actor) => endingNow(effectList(actor)),
    counteract: (actor) => counterables(actor, { kind: "any" }).map(({ name }) => name),
    spells: (actor) => counterables(actor, { kind: "spell" }).map(({ name }) => name),
    curses: (actor) => counterables(actor, { kind: "affliction", traits: ["curse"] }).map(({ name }) => name),
  };
  for (const [where, list] of Object.entries(lists)) {
    as(false);
    assert.deepEqual(list(character()), ["Bless"], where);
    as(true);
    assert.deepEqual(list(character()), ["Bless", "Secret Hex"], `${where}, for the GM`);
  }
});

test("a condition it gives shows, but not how long it lasts", () => {
  const timer = effect("t", "Stunned for a while", true, { tokenIcon: { show: false }, rules: [{ key: "GrantItem" }] });
  const actor = character(timer);
  actor.conditions.active = [{ id: "c", slug: "stunned", name: "Stunned", value: null, img: "s.webp", flags: { pf2e: { grantedBy: { id: "t" } } } }];
  as(false);
  assert.equal(conditionList(actor)[0].remaining, null);
  as(true);
  assert.equal(conditionList(actor)[0].remaining, 6);
});

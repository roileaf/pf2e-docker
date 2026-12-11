// A kineticist's Elemental Blasts: read from the system's own class, rolled like strikes.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { blastDamage, blastList, rollBlast, setBlastType } = await import("../scripts/foundry/blasts.js");
const { readRecord } = await import("../scripts/foundry/economy-store.js");
const { attackChoices, defaultBar, slotFace } = await import("../scripts/domain/bar.js");
const { dockHtml } = await import("../scripts/ui/dock-view.js");
const { buildCommands } = await import("../scripts/ui/search.js");
const { slotFromElement } = await import("../scripts/ui/hotbar.js");

const maps = (a, b, c) => ({ map0: a, map1: `${b} (MAP -5)`, map2: `${c} (MAP -10)` });

function setup({ aura = true, ready = true, cost = 2 } = {}) {
  const calls = [];
  const item = { id: "eb", slug: "elemental-blast" };
  const channel = { id: "ce", slug: "channel-elements", name: "Channel Elements" };
  const flags = {};
  const actor = {
    id: "hero", uuid: "Actor.hero", type: "character", isOwner: true, conditions: { active: [] }, system: { actions: [] },
    items: new Map([["eb", item], ["ce", channel]]), itemTypes: { action: [item, channel] },
    rollOptions: { all: { "self:effect:kinetic-aura": aura } },
    synthetics: { toggles: { "elemental-blast": { cost: { domain: "elemental-blast", option: "action-cost", itemId: "eb", checked: true, suboptions: [{ value: "1", label: "1" }, { value: "2", label: "2", selected: true }] } } } },
  };
  class ElementalBlast {
    actionCost = cost;
    configs = ready ? [{
      element: "fire", label: "Fire Blast", img: "fire.webp", ready: true, item, range: { label: "60 ft." },
      damageTypes: [{ value: "cold", label: "Cold", icon: "snowflake", selected: false }, { value: "fire", label: "Fire", icon: "fire", selected: true }],
      maps: { melee: maps("+12", "+7", "+2"), ranged: maps("+11", "+6", "+1") },
    }] : [{ element: "fire", label: "Elemental Blast", ready: false, item, damageTypes: [], maps: { melee: {}, ranged: {} }, range: {} }];
    async attack(options) { calls.push(["attack", options]); return calls.closed ? null : {}; }
    async damage(options) { if (options.getFormula) return `${options.outcome === "success" ? "" : "2*"}2d6 ${options.damageType}`; calls.push(["damage", options]); return {}; }
    async setDamageType(options) { calls.push(["type", options]); }
  }
  const combatant = { id: "c", actorId: "hero", actor, isOwner: true, getFlag: (_s, key) => flags[key], setFlag: async (_s, key, value) => { flags[key] = value; } };
  const combat = { started: true, round: 1, turn: 0, turns: [combatant], combatants: [combatant], combatant };
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { warn: () => {} } };
  globalThis.game = { combat, i18n: { format: (key) => key, localize: (key) => key }, pf2e: { ElementalBlast } };
  return { actor, calls };
}

test("a blast has its attacks from near and far, its damage types and its cost", async () => {
  const { actor } = setup();
  const [blast, ...rest] = await blastList(actor);
  assert.equal(rest.length, 0);
  assert.deepEqual([blast.element, blast.label, blast.ready, blast.glyph], ["fire", "Fire Blast", true, "2"]);
  assert.deepEqual(blast.ways.map((w) => [w.ranged, w.variants.map((v) => v.label), w.formulas.damage]), [[true, ["+11", "+6", "+1"], "2d6 fire"], [false, ["+12", "+7", "+2"], "2d6 fire"]]);
  assert.deepEqual(blast.types.filter((x) => x.selected).map((x) => x.value), ["fire"]);
  assert.deepEqual(blast.costs.map((c) => [c.value, c.selected]), [["1", false], ["2", true]]);
});

test("without the kinetic aura a blast says to channel first; others have no blasts", async () => {
  const [blast] = await blastList(setup({ aura: false }).actor);
  assert.deepEqual([blast.ready, blast.channel.id], [false, "ce"]);
  assert.deepEqual(await blastList(setup({ ready: false }).actor), [], "no element chosen yet");
  assert.deepEqual(await blastList({ type: "npc", itemTypes: {} }), []);
});

test("a blast costs its actions, counts as one attack, and rolls the next one", async () => {
  const { actor, calls } = setup();
  await rollBlast(actor, { element: "fire", melee: "" }, 1);
  assert.deepEqual(calls[0], ["attack", { element: "fire", damageType: "fire", melee: false, mapIncreases: 1, event: undefined }]);
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [2, 1]);
  calls.closed = true;
  await rollBlast(actor, { element: "fire", melee: "1" }, 0);
  assert.equal(calls[1][1].melee, true);
  assert.deepEqual([readRecord(actor).spent, readRecord(actor).attacks], [2, 1], "a closed window costs nothing");
  await blastDamage(actor, { element: "fire", melee: "" }, true);
  assert.equal(calls[2][1].outcome, "criticalSuccess");
  await setBlastType(actor, "fire", "cold");
  assert.deepEqual(calls[3], ["type", { element: "fire", damageType: "cold" }]);
});

const bare = (extra) => ({ name: "K", hp: {}, saves: [], conditions: [], strikes: [], actions: [], skills: [], spells: [], inventory: [], ...extra });

test("blasts stand with the strikes, and the plain Elemental Blast action steps aside", async () => {
  const blasts = await blastList(setup().actor);
  const data = bare({ blasts, actions: [{ id: "eb", slug: "elemental-blast", name: "Elemental Blast", glyph: "1" }, { id: "x", name: "Other", glyph: "1" }], economy: { budget: 3, spent: 0, attacks: 1 } });
  const closed = dockHtml(data, { tab: "strikes" });
  assert.match(closed, /docker-next" data-action="blast" data-element="fire" data-melee="" data-variant="1"/);
  assert.match(closed, /data-action="blastDamage"[^>]*>2d6 fire</);
  assert.doesNotMatch(closed, /blastType/);
  const open = dockHtml(data, { tab: "strikes", openStrike: "blast:fire" });
  assert.match(open, /data-action="blast" data-element="fire" data-melee="1"/);
  assert.match(open, /data-action="blastType"[^>]*data-value="cold"/);
  assert.match(open, /class="docker-on" data-action="blastCost"[^>]*data-value="2"/);
  const tab = dockHtml(data, { tab: "actions" });
  assert.match(tab, /Other/);
  assert.doesNotMatch(tab, /Elemental Blast/);
  const [idle] = await blastList(setup({ aura: false }).actor);
  assert.match(dockHtml(bare({ blasts: [idle] }), { tab: "strikes" }), /docker-go" data-action="itemAction" data-id="ce"/);
});

test("the bar starts with the blast, and a click there rolls its next attack", async () => {
  const blasts = await blastList(setup().actor);
  const data = bare({ blasts, strikes: [{ index: 0, label: "Fist", slug: "fist", variants: [] }], economy: { budget: 3, spent: 0, attacks: 1 }, moment: "turn", target: { ac: 20 } });
  const [first, second] = defaultBar(data);
  assert.deepEqual([first.action, first.dataset, second.action], ["blastAny", { element: "fire", melee: "" }, "strikeAny"]);
  const face = slotFace({ ...first, now: first.dataset }, data);
  assert.deepEqual([face.mod, face.need, face.glyph], ["+6", "14+", "2"]);
  assert.equal(slotFace({ ...first, now: first.dataset }, { ...data, blasts: [{ ...blasts[0], ready: false }] }).text, "Slot.ChannelFirst");
  assert.equal(slotFace({ ...first, now: first.dataset }, { ...data, blasts: [] }).text, "Slot.Gone");
  assert.equal(attackChoices(blasts[0].ways[0].variants, { attacks: 1 })[1].cls, "docker-menu-next");
});

test("blasts are found by the search and dragged to the bar", async () => {
  const blasts = await blastList(setup().actor);
  assert.ok(buildCommands(bare({ blasts })).flatMap((c) => c.choices ?? []).some((c) => c.action === "blast" && c.dataset.element === "fire" && c.dataset.melee === "1" && c.dataset.variant === 0));
  const row = { querySelector: (q) => (q === "img" ? { getAttribute: () => "fire.webp" } : { textContent: "Fire Blast" }) };
  const slot = slotFromElement({ dataset: { action: "blast", element: "fire", melee: "1", variant: "2" }, closest: () => row, querySelector: () => null });
  assert.deepEqual([slot.action, slot.dataset, slot.label, slot.img], ["blastAny", { element: "fire", melee: "1" }, "Fire Blast", "fire.webp"]);
});

test("the system lists no elements without the aura, so they come from the gates", async () => {
  const { actor } = setup({ aura: false, ready: false });
  const gate = (element, label) => ({ system: { rules: [
    { key: "RollOption", option: "x" },
    { key: "ActiveEffectLike", path: `flags.system.kineticist.elementalBlast.${element}`, value: { element, label, img: `${element}.webp`, range: 60, damageTypes: [element] } },
  ] } });
  actor.items.set("g1", gate("fire", "Fire Blast")).set("g2", gate("air", "Air Blast"));
  const blasts = await blastList(actor);
  assert.deepEqual(blasts.map((b) => [b.element, b.label, b.img, b.ready, b.channel.id]), [["fire", "Fire Blast", "fire.webp", false, "ce"], ["air", "Air Blast", "air.webp", false, "ce"]]);
  const data = bare({ blasts, economy: { budget: 3, spent: 0, attacks: 0 } });
  assert.deepEqual(defaultBar(data).slice(0, 2).map((s) => s.dataset.element), ["fire", "air"], "the bar doesn't move when the aura comes up");
  assert.match(dockHtml(data, { tab: "strikes" }), /data-action="itemAction" data-id="ce"/);
});

// The conditions a save's result gives, read from the text of real spells and abilities, and giving them with a click.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { saveEffects } from "../scripts/domain/save-effects.js";
const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const localize = (key) => { const text = key.split(".").reduce((at, part) => at?.[part], lang); return typeof text === "string" ? text : key; };
const names = ["Frightened", "Fleeing", "Slowed", "Prone", "Grabbed", "Restrained", "Stunned", "Off-Guard", "Dazzled", "Blinded", "Clumsy", "Enfeebled", "Fascinated", "Sickened", "Hidden", "Stupefied"];
const known = names.map((name) => ({ slug: name.toLowerCase(), name, id: `id${name}`, img: `${name}.webp` }));
const words = { "critical success": "criticalSuccess", success: "success", failure: "failure", "critical failure": "criticalFailure" };
const c = (name, value) => `@UUID[Compendium.pf2e.conditionitems.Item.id${name}]{${name}${value ? ` ${value}` : ""}}`;
const list = (parts) => Object.entries(parts).map(([degree, text]) => `<p><strong>${degree}</strong> ${text}</p>`).join("\n");
const read = (parts, options = { own: true }) => Object.fromEntries(Object.entries(saveEffects(typeof parts === "string" ? parts : list(parts), { known, words, ...options }))
  .map(([degree, found]) => [degree, found.map(({ slug, value, lasts }) => `${slug}${value ?? ""}${lasts ? ` ${lasts.value} ${lasts.unit} ${lasts.expiry}` : ""}`)]));

test("each result gives its own conditions, with the time the text gives them", () => {
  assert.deepEqual(read({
    "Critical Success": "The target is unaffected.", Success: `The target is ${c("Frightened", 1)}.`, Failure: `The target is ${c("Frightened", 2)}.`,
    "Critical Failure": `The target is ${c("Frightened", 3)} and ${c("Fleeing")} for 1 round.`,
  }), { criticalFailure: ["frightened3", "fleeing 1 rounds turn-start"], failure: ["frightened2"], success: ["frightened1"], criticalSuccess: [] });
  assert.deepEqual(read({ Failure: `The target is dazzled and ${c("Enfeebled", 1)} for 1 minute or until they Escape.` }).failure, ["dazzled 1 minutes turn-start", "enfeebled1 1 minutes turn-start"]);
  assert.deepEqual(read({ Failure: `The target is ${c("Off-Guard")} until the end of your next turn.` }).failure, ["off-guard 1 rounds turn-end"]);
  assert.deepEqual(read({ Failure: "The creature lands prone.", Success: c("Sickened", 1) }), { failure: ["prone"], success: ["sickened1"] });
});

test("a result like another one takes over its conditions", () => {
  assert.deepEqual(read({ Failure: `The target is ${c("Slowed", 1)} for 1 round.`, "Critical Failure": `As failure, but ${c("Slowed", 2)} and ${c("Prone")}.` }).criticalFailure, ["slowed2", "prone"]);
  assert.deepEqual(read({ Failure: `The target is ${c("Blinded")} for 1 round.`, "Critical Failure": "As failure, but the duration is 1 minute." }).criticalFailure, ["blinded 1 minutes turn-start"]);
  // What differs isn't clear: better none than a wrong one.
  assert.deepEqual(read({ Failure: `The target is ${c("Slowed", 1)} for 1 round.`, "Critical Failure": "As failure, but the value of the condition is 2." }).criticalFailure, []);
});

test("a condition the text only mentions isn't given", () => {
  const none = (text) => assert.deepEqual(read({ Failure: text }).failure, [], text);
  none(`If the target is ${c("Prone")}, it takes double damage.`);
  none(`The target can't be ${c("Frightened")}.`);
  none(`The target is your choice of ${c("Clumsy", 1)}, ${c("Enfeebled", 1)} or ${c("Stupefied", 1)}.`);
  none(`You are ${c("Stunned", 1)}.`);
  none(`The target is ${c("Hidden")}.`);
  none(`The creature is ${c("Off-Guard")} against the triggering attack.`);
  // Constrict: no list of results at all.
  assert.deepEqual(read(`<p>@Damage[1d6[bludgeoning],1d6[acid]], @Check[fortitude|dc:21|basic]</p><p>Any number of creatures ${c("Grabbed")} or ${c("Restrained")} by it.</p>`), {});
});

test("a list about an attack or a check isn't about the save it leads to", () => {
  const strike = `<p>Make a Strike.</p>${list({ Success: `The target must attempt a @Check[reflex|dc:20] save or be hurt.`, "Critical Success": `The target is ${c("Prone")}.` })}`;
  assert.deepEqual(read(strike, { own: false }), {});
  assert.deepEqual(read(`<p>Each creature attempts a @Check[will|dc:20] save.</p>${list({ Failure: `The creature is ${c("Frightened", 1)}.` })}`, { own: false }).failure, ["frightened1"]);
});

const settings = { incomingEnabled: true };
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
CONFIG.PF2E = { ...CONFIG.PF2E, saves: { fortitude: "Fortitude", will: "Will" }, conditionTypes: { fleeing: "Fleeing" } };
const byName = Object.fromEntries(known.map((k) => [k.slug, { ...k, sourceId: k.id, system: { value: {} } }]));
globalThis.game = {
  ...globalThis.game, system: { id: "pf2e" }, combat: null, user: { id: "gm", isGM: true }, messages: new Map([["m1", {}]]), settings: { get: (_id, key) => settings[key] },
  pf2e: { ConditionManager: { conditions: new Map(Object.entries(byName)), getCondition: (slug) => byName[slug] } },
  i18n: { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, name) => data[name]) },
};
const { conditionsFor, giveCondition, takeBackConditions } = await import("../scripts/foundry/save-results.js");
const { gmCard, playerCard } = await import("../scripts/ui/incoming.js");
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

/** A creature that keeps conditions and effects as the system does. */
function creature({ frightened = 0, immune = [] } = {}) {
  const make = (slug, value) => ({ slug, isLocked: false, system: { value: { value } } });
  const actor = {
    isOwner: true, flags: {}, itemTypes: { condition: frightened ? [make("frightened", frightened)] : [], effect: [] },
    isImmuneTo: (slug) => immune.includes(slug),
    async setFlag(scope, key, value) { (this.flags[scope] ??= {})[key] = value; },
    async increaseCondition(slug, { value } = {}) { const at = this.itemTypes.condition.find((x) => x.slug === slug); if (at) at.system.value.value += value ?? 1; else this.itemTypes.condition.push(make(slug, value ?? null)); },
    async decreaseCondition(at, { forceRemove } = {}) { at.system.value.value -= 1; if (forceRemove || at.system.value.value <= 0) this.itemTypes.condition = this.itemTypes.condition.filter((x) => x !== at); },
    async createEmbeddedDocuments(_type, [data]) { const slug = data.flags["pf2e-docker"].slug; this.itemTypes.effect.push({ ...data, id: slug }); this.itemTypes.condition.push({ ...make(slug, null), isLocked: true }); },
    async deleteEmbeddedDocuments(_type, ids) { this.itemTypes.effect = this.itemTypes.effect.filter(({ id }) => !ids.includes(id)); this.itemTypes.condition = this.itemTypes.condition.filter((x) => !(x.isLocked && ids.includes(x.slug))); },
  };
  return actor;
}
const fear = list({ Failure: `The target is ${c("Frightened", 2)}.`, "Critical Failure": `The target is ${c("Frightened", 3)} and ${c("Fleeing")} for 1 round.` });
let n = 0;
const setup = (actor, outcome) => ({ card: { id: "m1", name: "Fear", message: { item: { system: { description: { value: fear }, defense: { save: {} } } } }, saves: [{ type: "will", dc: 21, basic: false }], damage: null, damaging: false }, row: { actor: `Actor.${++n}`, token: { actor, name: "Ogre" }, save: { type: "will", total: 4, outcome }, taken: false } });
const states = (card, row) => conditionsFor(card, row).map(({ slug, value, state }) => `${slug}${value ?? ""} ${state}`);

test("giving a result's conditions and taking them back leaves the creature as it was", async () => {
  const actor = creature({ frightened: 1 });
  const { card, row } = setup(actor, "criticalFailure");
  assert.deepEqual(states(card, row), ["frightened3 open", "fleeing open"]);
  for (const entry of conditionsFor(card, row)) await giveCondition(card, row, entry, "1 round");
  assert.deepEqual(states(card, row), ["frightened3 given", "fleeing given"]);
  assert.equal(actor.itemTypes.condition.find((x) => x.slug === "frightened").system.value.value, 3);
  assert.deepEqual(actor.itemTypes.effect.map(({ system }) => [system.duration.value, system.duration.unit]), [[1, "rounds"]]);
  await takeBackConditions(card, row);
  assert.deepEqual(actor.itemTypes.condition.map((x) => [x.slug, x.system.value.value]), [["frightened", 1]]);
  assert.deepEqual(actor.itemTypes.effect, []);
  assert.deepEqual(states(card, row), ["frightened3 open", "fleeing open"]);
});

test("one it already has at least as badly isn't offered, nor again once it wears off; an immune one isn't either", async () => {
  const actor = creature({ frightened: 3 });
  const { card, row } = setup(actor, "failure");
  assert.deepEqual(states(card, row), ["frightened2 has"]);
  actor.itemTypes.condition = [];
  assert.deepEqual(states(card, row), ["frightened2 has"]);
  const golem = setup(creature({ immune: ["frightened"] }), "failure");
  assert.deepEqual(states(golem.card, golem.row), ["frightened2 immune"]);
});

test("the GM's card gives each creature its own buttons, and one for all", () => {
  const condition = (state) => ({ slug: "frightened", name: "Frightened", img: "f.webp", value: 2, lasts: null, state });
  const card = { id: "m1", name: "Fear", saves: [{ type: "will", dc: 21, basic: true }], damaging: true, damage: { message: {} }, rows: ["a", "b"].map((actor) => ({ actor, save: { type: "will", total: 9, outcome: "failure" }, taken: false })) };
  const view = (state, extra = {}) => ({ caster: "Kyra", names: { a: "Ogre", b: "Val" }, npcs: new Set(["a"]), waitingFor: [], total: 7, about: Object.fromEntries(["a", "b"].map((actor) => [actor, { img: "", conditions: [condition(state)], amounts: [{ share: 1, total: 7 }], took: null, undoable: state === "given" }])), ...extra });
  const open = gmCard(card, view("open"));
  assert.equal(open.match(/data-in="takeRow"/g).length, 2);
  assert.equal(open.match(/data-in="give" data-row="[ab]" data-slug="frightened"/g).length, 2);
  assert.match(open, /data-in="everyone"/);
  assert.match(open, /data-in="hurt"/);
  assert.match(text(open), /7 damage .*Ogre 9 failure Take 7 Frightened 2/);
  const done = gmCard({ ...card, rows: card.rows.map((row) => ({ ...row, taken: true })) }, view("given"));
  assert.doesNotMatch(done, /data-in="(?:takeRow|give|everyone|hurt)"/);
  assert.equal(done.match(/data-in="undoResult"/g).length, 2);
  const waiting = gmCard({ ...card, damage: null }, view("has", { roller: { formula: "1d6 acid" } }));
  assert.match(text(waiting), /Roll damage 1d6 acid/);
});

test("a player's card offers their conditions beside the reroll, and no Keep it", () => {
  const card = { id: "m1", name: "Fear", saves: [{ type: "will", dc: 21, basic: false }], damaging: false, damage: null };
  const row = { actor: "a", save: { type: "will", total: 4, outcome: "criticalFailure" }, taken: false };
  const html = playerCard(card, row, { known: true, dc: true, mods: ["+5"], amounts: [], rerolls: [{ resource: "hero-points", left: 1 }], name: "Val", caster: "Kyra", conditions: [{ slug: "fleeing", name: "Fleeing", img: "", value: null, lasts: { value: 1, unit: "rounds" }, state: "open" }] });
  assert.match(text(html), /4 critical failure Hero Point reroll Fleeing · 1 round$/);
});

test("a rerolled save is marked, with what it was rerolled with", () => {
  const card = { id: "m1", name: "Fear", saves: [{ type: "will", dc: 21, basic: false }], damaging: false, damage: null };
  const html = (save) => playerCard(card, { actor: "a", save: { type: "will", total: 15, outcome: "failure", ...save }, taken: false }, { known: true, dc: true, mods: [], amounts: [], rerolls: [], name: "Val", caster: "" });
  assert.match(html({ rerolled: true, rerolledWith: "hero-points" }), /fa-hand-sparkles docker-in-rerolled"[^>]*Rerolled with a Hero Point/);
  assert.match(html({ rerolled: true, rerolledWith: null }), /fa-dice docker-in-rerolled"[^>]*aria-label="Rerolled"/);
  assert.doesNotMatch(html({}), /docker-in-rerolled/);
});

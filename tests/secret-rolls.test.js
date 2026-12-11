// The rolls the GM keeps secret: which ones, how they reach the system, and the window to pick them in.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { isSecretRoll } = await import("../scripts/domain/secret-rolls.js");
const { lockSecretMode, recallIsSecret } = await import("../scripts/foundry/secret-rolls.js");
const { rollPerception, rollSave, rollSkill, useBasicAction } = await import("../scripts/foundry/use.js");
const { secretGroups, secretRollsHtml } = await import("../scripts/ui/secret-rolls.js");
const { registerSettings } = await import("../scripts/settings.js");

const ACTIONS = new Map([
  ["hide", { slug: "hide", name: "Hide", cost: 1, statistic: "stealth", traits: ["secret"] }],
  ["trip", { slug: "trip", name: "Trip", cost: 1, statistic: "athletics", traits: ["attack"] }],
  ["decipher", { slug: "decipher", name: "Decipher", statistic: ["arcana", "society"], traits: [] }],
]);

/** A world whose GM ticked `secretRolls`; `rolled` collects the event each roll was given. */
function setup(secretRolls = [], { isGM = false, showSecret = false } = {}) {
  const rolled = [];
  const stat = (extra = {}) => ({ roll: async ({ event }) => { rolled.push(event); return {}; }, ...extra });
  for (const action of ACTIONS.values()) action.use = async ({ event }) => { rolled.push(event); return [{}]; };
  globalThis.game = {
    user: { isGM },
    combat: null,
    i18n: { localize: (key) => key, format: (key) => key },
    settings: { get: (_module, key) => (key === "secretRolls" ? secretRolls : false) },
    pf2e: { actions: ACTIONS, settings: { metagame: { secretChecks: showSecret } } },
  };
  const actor = { id: "a", system: {}, perception: stat(), saves: { will: stat(), reflex: stat() }, skills: { stealth: stat(), arcana: stat(), "ale-lore": stat({ lore: true }) } };
  return { actor, rolled };
}

const click = { ctrlKey: false, metaKey: false, shiftKey: true };
const blind = { ctrlKey: true, metaKey: false, shiftKey: true };

test("a skill covers its actions, an action only itself, and Lore every lore", () => {
  assert.equal(isSecretRoll(["stealth"], { statistic: "stealth" }), true);
  assert.equal(isSecretRoll(["stealth"], { statistic: "stealth", action: "hide" }), true);
  assert.equal(isSecretRoll(["action:hide"], { statistic: "stealth", action: "hide" }), true);
  assert.equal(isSecretRoll(["action:hide"], { statistic: "stealth" }), false);
  assert.equal(isSecretRoll(["lore"], { statistic: "ale-lore", lore: true }), true);
  for (const saved of [undefined, null, true, {}, []]) assert.equal(isSecretRoll(saved, { statistic: "stealth" }), false);
});

test("a ticked roll goes out the way a Ctrl-click does, so PF2e makes it secret", async () => {
  const { actor, rolled } = setup(["perception", "will", "stealth", "lore"]);
  await rollPerception(actor, click);
  await rollSave(actor, "will", click);
  await rollSkill(actor, "stealth", click);
  await rollSkill(actor, "ale-lore", click);
  assert.deepEqual(rolled, [blind, blind, blind, blind], "Shift still skips or opens the roll window");
  rolled.length = 0;
  await rollSave(actor, "reflex", click);
  await rollSkill(actor, "arcana", click);
  assert.deepEqual(rolled.map((event) => event === click), [true, true], "the others as they were clicked");
});

test("a roll with no click behind it is secret too", async () => {
  const { actor, rolled } = setup(["perception"]);
  await rollPerception(actor, undefined);
  assert.deepEqual(rolled, [{ ...blind, shiftKey: false }]);
});

test("actions: by their own tick, or by the skill they are rolled with", async () => {
  const { actor, rolled } = setup(["action:trip", "society"]);
  await useBasicAction(actor, "trip", click);
  await useBasicAction(actor, "decipher", click, "society");
  await useBasicAction(actor, "decipher", click, "arcana");
  await useBasicAction(actor, "hide", click);
  assert.deepEqual(rolled, [blind, blind, click, click]);
});

test("the roll window can't make a ticked roll public again, unless it is the GM's", async () => {
  const open = (messageMode) => {
    const select = { disabled: false };
    lockSecretMode({ context: { messageMode } }, [{ querySelector: () => select }]);
    return select.disabled;
  };
  const during = async (secretRolls, options, mode) => {
    const { actor } = setup(secretRolls, options);
    let locked;
    actor.perception.roll = async () => { locked = open(mode); };
    await rollPerception(actor, click);
    return locked;
  };
  assert.equal(await during(["perception"], {}, "blind"), true);
  assert.equal(await during(["perception"], { isGM: true }, "gm"), false);
  assert.equal(await during([], {}, "blind"), false, "the player's own choice");
  assert.equal(open("blind"), false, "once the roll is over");
  const { actor } = setup(["perception"]);
  actor.perception.roll = async () => { throw new Error("no"); };
  await assert.rejects(rollPerception(actor, click));
  assert.equal(open("blind"), false, "and after one that failed");
});

test("Recall Knowledge is secret, unless PF2e shows secret checks and the GM didn't tick it", () => {
  const secret = (ticked, showSecret) => { setup(ticked, { showSecret }); return recallIsSecret(); };
  assert.equal(secret([], false), true);
  assert.equal(secret([], true), false);
  assert.equal(secret(["action:recall-knowledge"], true), true);
});

const tr = (key) => key;
const names = { saves: { will: "Will" }, perception: "Perception", recall: "Recall <b>", skills: { stealth: "Stealth", arcana: "Arcana" } };
const map = { stealth: [{ slug: "hide", name: "Hide", secret: true }, { slug: "sneak", name: "Sneak", secret: false }] };

test("the window: what is ticked, what its skill covers, and what is secret by rule", () => {
  const html = secretRollsHtml(secretGroups({ names, actions: map, picked: ["will", "action:sneak"], showSecret: false }, tr), tr);
  const box = (value) => html.match(new RegExp(`<input type="checkbox" value="${value}"[^>]*>`))?.[0];
  assert.match(box("will"), / checked/);
  assert.doesNotMatch(box("perception"), / checked/);
  assert.match(box("action:sneak"), / checked/);
  assert.match(box("action:hide"), / checked disabled data-rule/, "PF2e already rolls it in secret");
  assert.match(box("action:recall-knowledge"), / checked disabled data-rule/);
  assert.match(html, /Recall &lt;b/);
  assert.ok(box("lore"));
  assert.ok(html.indexOf("Arcana") < html.indexOf("Stealth"), "skills by name");
});

test("when PF2e shows secret checks, the GM can still tick those", () => {
  const html = secretRollsHtml(secretGroups({ names, actions: map, picked: [], showSecret: true }, tr), tr);
  assert.doesNotMatch(html, / disabled/);
  assert.doesNotMatch(html, / checked/);
});

test("only the GM sets them, for everyone", () => {
  const registered = {};
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; } } };
  registerSettings();
  const { scope, config, default: first } = registered.secretRolls;
  assert.deepEqual([scope, config, first], ["world", false, []]);
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.match(read("../scripts/main.js"), /registerSecretRolls\(\)/);
  assert.match(read("../scripts/ui/secret-rolls.js"), /registerMenu\([\s\S]*restricted: true/);
  const lang = JSON.parse(read("../lang/en.json")).PF2E_DOCKER;
  for (const key of ["Name", "Hint", "Edit", "Title", "Note", "ByRule", "BySkill", "General", "Skills", "Lore", "Save"]) assert.equal(typeof lang.SecretRolls[key], "string", key);
});

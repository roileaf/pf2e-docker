// What the dock shows from PF2e Combater beyond the action count: verdicts, the planned turn, Delay / Ready, intel.
import test from "node:test";
import assert from "node:assert/strict";
import { combaterControls, combaterEditsIntel, editCombaterIntel, combaterIntel, combaterPlan, combaterPlanTools, combaterTactic, combaterVerdicts } from "../scripts/foundry/combater.js";
import { statusRow } from "../scripts/ui/dock-view.js";
import { verdictIndex, verdictText } from "../scripts/ui/verdicts.js";

// The overlay base class needs Foundry's ApplicationV2 to exist.
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { cardHtml } = await import("../scripts/ui/creature-card.js");
const tr = (key) => key;
// The folded dock is only its top row, End turn included.
const topRow = (data) => statusRow({ moment: "turn", name: "Kael", hp: { value: 5, max: 10, ratio: 0.5, tone: "good" }, ...data }, { folded: true }, tr);
const thrown = { kind: "strike", itemId: "dagger1", slug: "dagger", altUsage: "thrown", state: "yes", reasons: ["Target is in range."], target: { id: "t", name: "Ogre" }, averageDamage: 2.5, rangePenalty: 2 };

test("verdicts are found by the button's own key and explain themselves", () => {
  const index = verdictIndex([thrown, { kind: "item", itemId: "fear", state: "no", reasons: ["No target in range."], target: null }, { kind: "action", slug: "trip", state: "no", reasons: ["No free hand."], target: null }]);
  assert.deepEqual([...index.keys()], ["strike:dagger1:dagger:thrown", "item:fear", "action:trip"]);
  const text = verdictText(thrown, tr);
  assert.match(text, /Ogre/);
  assert.match(text, /−2/);
  assert.match(text, /Target is in range\./);
  assert.equal(verdictText(index.get("item:fear"), tr), "No target in range.");
  assert.equal(verdictText(undefined, tr), "");
});

test("planned turn: any step runs, a done one undoes, details say what a step still needs", () => {
  const plan = [
    { instanceId: "a", label: "Stride", cost: 1, target: "", status: "done" },
    { instanceId: "b", label: "<Fear>", cost: 2, target: "Ogre", status: "pending" },
    { instanceId: "c", label: "Step", cost: 1, target: "", status: "pending" },
  ];
  const chips = (planDetails) => topRow({ hotbar: null, endTurn: true, plan, turnMenu: true, planDetails }).match(/<button[^>]*docker-plan-step[\s\S]*?<\/button>/g);
  const plain = chips(null);
  assert.equal(plain.length, 3);
  assert.match(plain[0], /docker-done[\s\S]*Plan\.Undo[\s\S]*fa-rotate-left/);
  assert.match(plain[1], /docker-next[\s\S]*&lt;Fear&gt;/);
  assert.ok(plain.every((chip) => !chip.includes("disabled")));
  const step = { click: "execute-draft-step", icon: "fa-play", tooltip: "", map: "", needsChoice: false, blocked: false, tools: [] };
  const detailed = chips({ steps: {
    a: { ...step, tooltip: "from before it ran" },
    b: { ...step, map: "−5" },
    c: { ...step, click: "choose-destination", icon: "fa-location-crosshairs", needsChoice: true, tooltip: "Choose where" },
  } });
  assert.doesNotMatch(detailed[0], /from before it ran/);
  assert.match(detailed[1], /−5/);
  assert.match(detailed[2], /docker-needs[\s\S]*Choose where[\s\S]*fa-location-crosshairs/);
  const html = topRow({ hotbar: null, endTurn: true, plan, turnMenu: true });
  assert.match(html, /data-action="turnMenu"/);
  assert.doesNotMatch(topRow({ hotbar: null, endTurn: true }), /turnMenu|docker-plan/);
});

test("Auto-fill is offered on its own turn; next and clear only beside a plan", () => {
  const empty = topRow({ hotbar: null, endTurn: true, plan: [], planTools: { autoFill: true, next: false, clear: false } });
  assert.match(empty, /data-action="autoFill"[\s\S]*Plan\.AutoFill/);
  assert.doesNotMatch(empty, /nextPlan|clearPlan/);
  const plan = [{ instanceId: "a", label: "Stride", cost: 1, target: "", status: "pending" }];
  const full = topRow({ hotbar: null, endTurn: true, plan, planTools: { autoFill: true, next: true, clear: true } });
  assert.ok(full.indexOf("autoFill") < full.indexOf("docker-plan-step") && full.indexOf("docker-plan-step") < full.indexOf("nextPlan"));
  assert.match(full, /data-action="clearPlan"/);
  assert.match(topRow({ hotbar: null, plan, planTools: { next: true }, planDetails: { steps: {}, cycle: { position: 2, total: 5 } } }), /2\/5/);
  assert.match(topRow({ hotbar: null, plan: [], planTools: { undoClear: true } }), /data-action="undoClear"/);
  // A GM may keep Auto-fill from players; clearing their own plan still works.
  assert.doesNotMatch(topRow({ hotbar: null, plan, planTools: { autoFill: false, next: false, clear: true } }), /autoFill|nextPlan/);
});

test("the creature's tactic is beside Auto-fill, with or without a plan", () => {
  const tactic = { label: "<Boss>", tooltip: "Auto: Boss / Aggressive" };
  const empty = topRow({ hotbar: null, plan: [], planTools: { autoFill: true }, tactic });
  assert.match(empty, /data-action="autoFill"[\s\S]*?<\/button><button type="button" class="docker-plan-tool docker-tactic" data-action="tactic"[^>]*Auto: Boss \/ Aggressive[\s\S]*fa-chess-knight[\s\S]*&lt;Boss&gt;/);
  assert.match(empty, /docker-tactic"[^>]*aria-label="Plan\.Tactic: &lt;Boss&gt;"/, "beside a long plan only its icon shows");
  const plan = [{ instanceId: "a", label: "Stride", cost: 1, target: "", status: "pending" }];
  const full = topRow({ hotbar: null, plan, planTools: { autoFill: true }, tactic });
  assert.ok(full.indexOf("docker-tactic") < full.indexOf("docker-plan-step"));
  assert.doesNotMatch(topRow({ hotbar: null, plan, planTools: { autoFill: false, clear: true }, tactic }), /docker-tactic/, "only for who may Auto-fill");
  assert.doesNotMatch(topRow({ hotbar: null, plan: [], planTools: { autoFill: true }, tactic: null }), /docker-tactic/);
  const off = new Set();
  globalThis.game = { modules: { get: () => ({ active: true, api: { turn: { tactic: () => tactic } } }) }, settings: { get: (_m, key) => !off.has(key) } };
  assert.equal(combaterTactic({ id: "c1" }), tactic);
  off.add("autoFillShow");
  assert.equal(combaterTactic({ id: "c1" }), null, "goes with Auto-fill's switch");
});

test("the creature card shows what the character knows, the useful facts first", () => {
  const card = cardHtml({ name: "Ogre", level: null, health: null, conditions: [], distance: null, player: true, intel: [{ id: "languages", label: "Languages", values: ["Jotun"] }, { id: "saves", label: "Saves", values: ["Will low"] }, { id: "weaknesses", label: "Weaknesses", values: ["Fire <5>"] }] }, tr);
  assert.ok(card.indexOf("Weaknesses") < card.indexOf("Saves"));
  assert.match(card, /Fire &lt;5&gt;/);
  assert.doesNotMatch(card, /Jotun/);
});

test("the GM's brain button opens Combater's Intel editor, where Combater has one for the creature", async () => {
  const ogre = { type: "npc" };
  const opened = [];
  const module = { active: true, api: { turn: { canEditIntel: (actor) => actor.type === "npc", editIntel: async (actor) => { opened.push(actor); return true; } } } };
  globalThis.game = { modules: { get: () => module } };
  assert.equal(combaterEditsIntel(ogre), true);
  assert.equal(combaterEditsIntel({ type: "character" }), false);
  assert.equal(combaterEditsIntel(null), false);
  assert.equal(await editCombaterIntel(ogre), true);
  assert.deepEqual(opened, [ogre]);
  module.api.turn = {};
  assert.equal(combaterEditsIntel(ogre), false, "an older Combater");
  assert.equal(await editCombaterIntel(ogre), false);
});

test("each part has its own switch, and an older Combater is fine", () => {
  const off = new Set();
  const turn = { verdicts: () => [thrown], plan: () => [{ instanceId: "a" }], controls: () => ({ delay: {}, ready: {} }), intel: () => ({ facts: [] }), planTools: () => ({ autoFill: true }) };
  const module = { active: true, api: { turn } };
  const combatant = { id: "c1" };
  globalThis.game = { modules: { get: () => module }, combat: { combatant }, settings: { get: (_m, key) => !off.has(key) } };
  const all = () => [combaterVerdicts(combatant), combaterPlan(combatant), combaterControls(combatant), combaterIntel({}), combaterPlanTools(combatant)].map((x) => Boolean(Array.isArray(x) ? x.length : x));
  assert.deepEqual(all(), [true, true, true, true, true]);
  for (const [i, key] of ["verdictsEnabled", "planStripShow", "turnMenuEnabled", "targetIntelShow", "autoFillEnabled"].entries()) {
    off.clear();
    off.add(key);
    assert.deepEqual(all(), [0, 1, 2, 3, 4].map((n) => n !== i));
  }
  off.clear();
  assert.equal(combaterVerdicts({ id: "other" }), null, "only on its own turn");
  module.api.turn = {};
  assert.deepEqual(all(), [false, false, false, false, false]);
});

test("rituals take no verdict: Combater judges spells of a spellcasting entry", async () => {
  const { decorateVerdicts, verdictIndex } = await import("../scripts/ui/verdicts.js");
  const button = (entry) => ({ dataset: { detail: "item:r", entry }, classList: { add: (c) => classes.push(c), remove: () => {} } });
  const classes = [];
  const [ritual, spell] = [button("rituals"), button("e1")];
  const root = { querySelectorAll: (q) => (q.includes("docker-card") ? [ritual, spell] : []) };
  decorateVerdicts(root, {}, verdictIndex([{ kind: "item", itemId: "r", state: "no", reasons: ["No entry"] }]), (k) => k);
  assert.equal(ritual.dataset.verdict, undefined);
  assert.equal(spell.dataset.verdict, "No entry");
  assert.deepEqual(classes, ["docker-v-no"]);
});

test("ahead of its turn the plan is tagged for the next turn, nothing is lit and no step says it runs", () => {
  const plan = [{ instanceId: "a", label: "Stride", cost: 1, target: "", status: "pending" }, { instanceId: "b", label: "Strike", cost: 1, target: "", status: "pending" }];
  const html = topRow({ moment: "wait", hotbar: null, plan, planTools: { autoFill: true, next: true, clear: true, ownTurn: false }, planAhead: { total: 3 } });
  assert.match(html, /docker-plan-ahead[^>]*>[\s\S]*Plan\.Ahead/);
  assert.ok(html.indexOf("docker-plan-ahead") < html.indexOf("autoFill"), "the tag comes first");
  assert.doesNotMatch(html, /docker-next/);
  assert.doesNotMatch(html, /Plan\.Run/);
  assert.match(html, /Plan\.AheadHint/);
  assert.match(topRow({ moment: "wait", hotbar: null, plan: [], planTools: { autoFill: true, ownTurn: false }, planAhead: { total: 2 } }), /docker-plan-ahead/, "also before anything is planned");
  assert.doesNotMatch(topRow({ hotbar: null, plan, planTools: { autoFill: true, ownTurn: true } }), /docker-plan-ahead/);
});

test("while delaying, the dock says so and Jump in stands where End turn was", () => {
  const waiting = { label: "Delaying", hint: "Jump in at the end of any creature's turn.", rejoin: { label: "Jump in", hint: "Take your delayed turn when Ogre's turn ends." } };
  for (const folded of [true, false]) {
    const html = statusRow({ moment: "wait", name: "Kael", hp: { value: 5, max: 10, ratio: 0.5, tone: "good" }, conditions: [], acting: "Ogre", waiting }, { folded }, tr);
    assert.match(html, /<b class="docker-moment">Delaying<\/b>/);
    assert.match(html, /data-action="jumpIn"[^>]*>Jump in<\/button>/);
  }
  const already = statusRow({ moment: "wait", name: "Kael", hp: { value: 5, max: 10, ratio: 0.5, tone: "good" }, conditions: [], waiting: { ...waiting, rejoin: null } }, { folded: false }, tr);
  assert.doesNotMatch(already, /jumpIn/, "it already comes back after this turn");
});

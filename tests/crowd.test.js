// Several creatures selected: the dock shows them together, and its buttons act on all of them.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const off = new Set();
globalThis.game = { i18n: { localize: (key) => key, format: (key) => key }, user: { isGM: true }, settings: { get: (_m, key) => !off.has(key) } };
const { commonConditions, crowdNames, crowdNumbers, sharedConditions, stepOf } = await import("../scripts/domain/crowd.js");
const { crowdAdjust, crowdCondition, crowdHide, crowdTokens } = await import("../scripts/foundry/crowd.js");
const { crowdActions, crowdDockHtml } = await import("../scripts/ui/crowd.js");

const frightened = (value) => ({ slug: "frightened", label: "Frightened", img: "f.webp", value, valued: true });
const prone = { slug: "prone", label: "Prone", img: "p.webp", value: null, valued: false };
const bleeding = { slug: "persistent-damage", label: "Persistent Damage", img: "b.webp", value: null, valued: false };

test("shared conditions: how many have each, from which value to which, the most common first", () => {
  const shared = sharedConditions([[prone, frightened(1)], [frightened(2)], [frightened(1), bleeding, bleeding]]);
  assert.deepEqual(shared.map(({ slug, count, low, high, all }) => [slug, count, low, high, all]), [
    ["frightened", 3, 1, 2, true], ["persistent-damage", 1, null, null, false], ["prone", 1, null, null, false],
  ]);
  assert.deepEqual(commonConditions(shared), [{ slug: "frightened", value: null }], "values differ: none to show");
  assert.deepEqual(commonConditions(sharedConditions([[frightened(2)], [frightened(2)]])), [{ slug: "frightened", value: 2 }]);
});

const steps = ["normal", "elite", "weak"];
const step = (value, back) => steps[(steps.indexOf(value) + (back ? 2 : 1)) % 3];

test("side and strength step through for all; while they differ the first click makes them the same", () => {
  assert.deepEqual(stepOf(["weak", "normal", "elite", "normal"], step), { now: "normal", counts: [["normal", 2], ["weak", 1], ["elite", 1]], mixed: true, next: "normal", back: "normal" });
  assert.deepEqual(stepOf(["normal", "normal"], step), { now: "normal", counts: [["normal", 2]], mixed: false, next: "elite", back: "weak" });
});

test("namesakes get a number that doesn't change with the selection", () => {
  const scene = [{ id: "a", name: "Goblin" }, { id: "b", name: "Goblin" }, { id: "c", name: "Goblin" }, { id: "x", name: "Ogre" }];
  assert.deepEqual([...crowdNumbers([scene[1], scene[2], scene[3]], scene)], [["b", 2], ["c", 3]]);
  assert.deepEqual([...crowdNumbers([scene[1], scene[2]], scene, new Map([["b", 1], ["c", 2]]))], [["b", 1], ["c", 2]], "the encounter's own numbers");
  assert.deepEqual([...crowdNumbers([scene[1], scene[2]], scene, new Map([["b", 3]]))], [["b", 2], ["c", 3]], "never a mix of both");
  assert.equal(crowdNames(["Goblin", "Ogre", "Goblin"]), "Goblin ×2, Ogre");
});

const token = (id, { type = "npc", isOwner = true, has = [], hidden = false } = {}) => {
  const calls = [];
  const actor = { type, isOwner, hasCondition: (slug) => has.includes(slug), increaseCondition: async (slug) => calls.push(`+${slug}`), decreaseCondition: async (slug) => calls.push(`-${slug}`), applyAdjustment: async (value) => calls.push(value) };
  return { id, name: id, actor, calls, document: { hidden } };
};

test("a crowd is two or more creatures this user owns, once each, and only with its setting on", () => {
  const [a, b, foreign, loot] = [token("a"), token("b"), token("c", { isOwner: false }), token("d", { type: "loot" })];
  const twin = { ...a, id: "a2" };
  const select = (...controlled) => { globalThis.canvas = { tokens: { controlled, placeables: [a, b, foreign, loot, twin] } }; };
  select(b, a, foreign, loot, twin);
  assert.deepEqual(crowdTokens().map((t) => t.id), ["a", "b"], "in the scene's order");
  assert.deepEqual(canvas.tokens.controlled.map((t) => t.id), ["b", "a", "c", "d", "a2"], "Foundry's own list is left as it was");
  select(a, foreign);
  assert.deepEqual(crowdTokens(), []);
  select(a, twin);
  assert.deepEqual(crowdTokens(), [], "one creature with two tokens");
  select(a, b);
  off.add("dockGroupView");
  assert.deepEqual(crowdTokens(), []);
  off.clear();
});

test("conditions go up for all or for those who have it, and down only where they are", async () => {
  const crowd = () => [token("a", { has: ["frightened"] }), token("b")];
  let tokens = crowd();
  await crowdCondition(tokens, "frightened", true);
  assert.deepEqual(tokens.map((t) => t.calls), [["+frightened"], ["+frightened"]]);
  tokens = crowd();
  await crowdCondition(tokens, "frightened", true, { having: true });
  assert.deepEqual(tokens.map((t) => t.calls), [["+frightened"], []]);
  tokens = crowd();
  await crowdCondition(tokens, "frightened", false);
  assert.deepEqual(tokens.map((t) => t.calls), [["-frightened"], []]);
});

test("weak and elite skip characters, and hiding a mixed crowd hides them all", async () => {
  const tokens = [token("a"), token("pc", { type: "character" })];
  await crowdAdjust(tokens, "elite");
  await crowdAdjust(tokens, "normal");
  assert.deepEqual(tokens.map((t) => t.calls), [["elite", null], []]);
  const updates = [];
  globalThis.canvas = { scene: { updateEmbeddedDocuments: async (type, list) => updates.push([type, ...list.map((u) => u.hidden)]) } };
  await crowdHide([token("a"), token("b", { hidden: true })]);
  await crowdHide([token("a", { hidden: true }), token("b", { hidden: true })]);
  assert.deepEqual(updates, [["Token", true, true], ["Token", false, false]]);
});

const crowd = (extra = {}) => ({
  gm: true, names: "Goblin ×2", damage: true, initiative: 2, allHidden: false, allDead: false, conditions: [],
  members: [1, 2].map((n) => ({ id: `t${n}`, name: "Goblin <1>", number: n, img: "g.webp", health: { value: n, max: 6, temp: 0, ratio: n / 6, tone: "bad", reveal: true }, adjustment: n === 2 ? "elite" : "normal", hidden: false, dead: n === 1 })),
  side: { now: "opposition", counts: [["opposition", 2]], mixed: false, next: "neutral", back: "party" },
  adjust: stepOf(["normal", "elite"], step),
  ...extra,
});
const tr = (key) => (key === "Crowd.Selected" ? "{count} selected" : key);

test("the crowd's dock: a face each, buttons for all, and conditions as the dock's own tiles", () => {
  const html = crowdDockHtml({ crowd: crowd() }, { crowdDc: "18" }, tr);
  assert.match(html, /2 selected/);
  assert.equal(html.match(/data-action="crowdShow"/g).length, 2);
  assert.equal(html.match(/docker-crowd-badge/g).length, 1, "only elite or weak is marked");
  assert.equal(html.match(/docker-crowd-dead/g).length, 1);
  assert.doesNotMatch(html, /<1>/, "names stay text");
  assert.match(html, /<\/span><b>2<\/b><\/small>/, "the number stays when the name is cut short");
  assert.match(html, /docker-side-opposition" data-action="crowdSide" data-next="neutral" data-back="party"/);
  assert.match(html, /docker-adjust-normal" data-action="crowdAdjust" data-next="normal"[^>]*>.*?<small>1\/2<\/small>/, "mixed: how many, and the click evens them out");
  assert.match(html, /docker-crowd-dc"[^>]*value="18"/);
  assert.doesNotMatch(html, /data-action="crowdCondition"/);
  const hurt = crowdDockHtml({ crowd: crowd({ conditions: sharedConditions([[frightened(1)], [frightened(2)]]) }) }, {}, tr);
  assert.match(hurt, /<a class="docker-cond" data-action="crowdCondition" data-slug="frightened" data-detail="condition:frightened"[^>]*>.*?<b class="docker-cond-val">1–2<\/b><\/a>/);
  assert.doesNotMatch(hurt, /docker-crowd-some/, "everyone has it: no count");
  assert.match(crowdDockHtml({ crowd: crowd({ conditions: sharedConditions([[prone], []]) }) }, {}, tr), /<b class="docker-crowd-some">1\/2<\/b>/);
  assert.match(html, /docker-cond-add" data-action="crowdConditions"/);
  assert.match(html, /data-action="crowdHide" aria-pressed="false"[^>]*><i class="fa-solid fa-eye">/, "the eye shows how it is now, as on a card");
  assert.match(crowdDockHtml({ crowd: crowd({ allHidden: true }) }, {}, tr), /data-action="crowdHide" aria-pressed="true"[^>]*><i class="fa-solid fa-eye-slash">/);
  for (const action of new Set([...html.matchAll(/data-action="(crowd\w+)"/g)].map((m) => m[1]))) assert.equal(typeof crowdActions[action], "function", action);
});

test("Damage and Heal are two buttons in the popup's colours, and Enter does what the button said", async () => {
  const html = crowdDockHtml({ crowd: crowd() }, {}, tr);
  assert.match(html, /data-action="crowdDamage" data-hp="damage"/);
  assert.match(html, /data-action="crowdHeal" data-hp="heal"/);
  assert.doesNotMatch(crowdDockHtml({ crowd: crowd({ damage: false }) }, {}, tr), /data-hp=/);
  const { hpButtons, parseHp } = await import("../scripts/ui/hp-popover.js");
  const offered = (kind) => [...hpButtons(kind).matchAll(/data-hp="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual([offered("damage"), offered("heal"), offered()], [["damage"], ["heal"], ["damage", "heal"]], "it doesn't ask again what was just picked");
  assert.deepEqual(["12", "-12", "+12", "=12"].map((text) => parseHp(text, "heal").kind), ["heal", "damage", "heal", "set"]);
  assert.deepEqual(["12", "-12", "+12", "=12"].map((text) => parseHp(text).kind), ["damage", "damage", "heal", "set"]);
});

test("a player has no Hide, Dead, side or weak and elite", () => {
  const html = crowdDockHtml({ crowd: crowd({ gm: false, side: null, adjust: null, initiative: 0 }) }, {}, tr);
  assert.doesNotMatch(html, /crowdHide|crowdDead|crowdSide|crowdAdjust/);
  assert.match(html, /data-action="crowdInitiative"[^>]* disabled/);
});

test("every text of the crowd's dock is in the language file", () => {
  const { Dock } = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).PF2E_DOCKER;
  const missing = [];
  const look = (key) => {
    const text = key.split(".").reduce((at, part) => at?.[part], Dock);
    if (typeof text !== "string") missing.push(key);
    return text ?? key;
  };
  const conditions = sharedConditions([[frightened(1), prone, bleeding], []]);
  for (const flag of [true, false]) crowdDockHtml({ crowd: crowd({ gm: flag, allHidden: flag, allDead: flag, initiative: Number(flag), conditions }) }, {}, look);
  look("Crowd.Back");
  assert.deepEqual(missing, []);
});

// The GM's damage card: what the chat adds up to, what a roll would do to a creature, and the card itself.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
CONFIG.PF2E = { ...CONFIG.PF2E, saves: { fortitude: "Fortitude", reflex: "Reflex", will: "Will" } };
globalThis.game = { ...globalThis.game, system: { id: "pf2e" }, pf2e: { settings: { iwr: true } }, i18n: { localize: (key) => key.split(".").slice(2).join(".") || key, format: (key, data) => `${key.split(".").slice(2).join(".")}(${Object.values(data).join("|")})` } };
const { dealtDone, dealtOf } = await import("../scripts/domain/incoming.js");
const { canUndo, lost, struck } = await import("../scripts/foundry/dealt.js");
const { expectedLoss, hpAfter } = await import("../scripts/foundry/iwr.js");
const { dealtCard } = await import("../scripts/ui/dealt.js");
const { foremost } = await import("../scripts/ui/incoming.js");
const { receiverRows } = await import("../scripts/ui/give-menu.js");
const { longName } = await import("../scripts/ui/dock-view.js");

const hit = (id, rows) => ({ kind: "damage", id, item: "bow", dealt: { rows } });
const row = (actor, extra = {}) => ({ actor, rolls: [0], ...extra });
const taken = (actor, message, damage = null) => ({ kind: "taken", actor, item: "bow", message, damage });

test("damage taken from the card, or from the chat, settles the right attack", () => {
  const facts = [hit("d1", [row("gob")]), hit("d2", [row("gob")])];
  assert.deepEqual(dealtOf(facts).map((card) => card.rows[0].taken), [null, null]);
  assert.deepEqual(dealtOf([...facts, taken("gob", "m1", "d1")]).map((card) => card.rows[0].taken), [["m1"], null], "from the card: that one");
  assert.deepEqual(dealtOf([...facts, taken("gob", "m1")]).map((card) => card.rows[0].taken), [null, ["m1"]], "from the chat: the latest");
  assert.deepEqual(dealtOf([...facts, taken("rat", "m1")]).map((card) => card.rows[0].taken), [null, null], "another creature's is not theirs");
});

test("two kinds of splash are two messages for one creature, and Toolbelt's mark counts as taken", () => {
  const [card] = dealtOf([hit("d1", [row("gob"), row("rat", { rolls: [1, 2] })]), taken("rat", "m1", "d1"), taken("rat", "m2", "d1")]);
  assert.deepEqual(card.rows.map((r) => r.taken), [null, ["m1", "m2"]]);
  assert.equal(dealtDone(card), false);
  assert.equal(dealtDone(dealtOf([hit("d1", [row("gob", { applied: true })])])[0]), true);
  assert.equal(dealtDone(dealtOf([hit("d1", [row("gob", { token: { actor: { isDead: true } } })])])[0]), true, "already dead");
});

test("splash reaches those next to the target; others targeted are only splashed", () => {
  const token = (id, at) => ({ id, actor: { uuid: `a-${id}`, hitPoints: { value: 5, max: 5 } }, object: { at, distanceTo: (o) => Math.abs(at - o.at) } });
  const [a, b, c, d] = [token("a", 0), token("b", 5), token("c", 15), token("d", 30)];
  for (const t of [a, b, c, d]) t.parent = { tokens: [a, b, c, d] };
  const rolls = [{ options: {} }, { options: { splashOnly: true } }];
  const of = (...args) => struck(...args).map(({ token: t, rolls: r, applied }) => [t.id, r, applied]);
  assert.deepEqual(of({ rolls }, { target: a }), [["a", [0], false], ["b", [1], false]]);
  assert.deepEqual(of({ rolls: rolls.slice(0, 1) }, { target: a }), [["a", [0], false]]);
  assert.deepEqual(of({ rolls }, { target: a, targets: [a, d], splashed: [c], applied: { a: { 0: true, 1: true } } }), [["a", [0], true], ["d", [1], false], ["c", [1], false]]);
  assert.deepEqual(of({ rolls: rolls.slice(0, 1) }, { target: a, targets: [a, b] }), [["a", [0], false], ["b", [0], false]]);
});

const iwr = (type, value, extra = {}) => ({ type, value, typeLabel: type, test: (set) => set.has(`damage:type:${type}`), getDoubledValue: () => value, ...extra });
const instance = (type, total, parts = {}) => ({ type, total, persistent: false, options: {}, formalDescription: new Set(["damage", `damage:type:${type}`]), componentTotal: (kind) => parts[kind] ?? 0, critImmuneTotal: parts.plain });
const roll = (instances, options = {}) => ({ instances, options, total: instances.reduce((n, i) => n + i.total, 0) });
const foe = (extra = {}) => ({ isAffectedBy: () => true, hardness: 0, attributes: { immunities: [], weaknesses: [], resistances: [], ...extra } });
const loss = (actor, ...args) => { const { total, why, sure } = expectedLoss(actor, roll(...args)); return [total, why.map(({ kind, label }) => `${kind} ${label}`), sure]; };

test("resistances, weaknesses and immunities change what is lost", () => {
  assert.deepEqual(loss(foe(), [instance("piercing", 14)]), [14, [], true]);
  assert.deepEqual(loss(foe({ resistances: [iwr("piercing", 5)] }), [instance("piercing", 14), instance("fire", 3)]), [12, ["Resists piercing 5"], true]);
  assert.deepEqual(loss(foe({ resistances: [iwr("piercing", 5)] }), [instance("piercing", 3)]), [0, ["Resists piercing 5"], true], "never below nothing");
  assert.deepEqual(loss(foe({ weaknesses: [iwr("fire", 5)] }), [instance("fire", 3)]), [8, ["Weak fire 5"], true]);
  assert.deepEqual(loss(foe({ immunities: [iwr("fire", 0)], weaknesses: [iwr("fire", 5)] }), [instance("fire", 9)]), [0, ["Immune fire"], true]);
  assert.deepEqual(loss(foe({ weaknesses: [iwr("splash-damage", 4, { test: () => false })] }), [instance("fire", 9, { splash: 1 })]), [13, ["Weak splash-damage 4"], true]);
});

test("critical hits and precision only spare those immune to them", () => {
  const any = { test: () => true };
  assert.deepEqual(loss(foe({ immunities: [iwr("critical-hits", 0, any)] }), [instance("piercing", 20, { plain: 10 })], { degreeOfSuccess: 3 }), [10, ["Immune critical-hits"], true]);
  const oozes = foe({ immunities: [iwr("precision", 0, { test: (set) => set.has("damage:component:precision") })] });
  assert.deepEqual(loss(oozes, [instance("piercing", 14, { precision: 4 })]), [10, ["Immune precision"], true]);
});

test("hardness comes off last, and what it can't foresee it says", () => {
  assert.deepEqual(loss({ ...foe(), hardness: 5 }, [instance("piercing", 14)]), [9, ["Hard 5"], true]);
  assert.deepEqual(loss({ ...foe(), synthetics: { modifiers: { "damage-received": [{}] } } }, [instance("piercing", 14)]), [14, [], false]);
  assert.deepEqual(loss(foe({ resistances: [iwr("piercing", 5)] }), [instance("piercing", 14)], { bypass: { resistance: { ignore: [{}] } } }), [14, [], false]);
  const hp = (value, temp) => ({ attributes: { hp: { value, max: 20, temp } } });
  assert.deepEqual(hpAfter(hp(18, 4), 6), { now: 18, then: 16, max: 20 }, "temporary hit points go first");
  assert.equal(hpAfter(hp(3, 0), 10).then, 0);
  assert.equal(hpAfter({ attributes: {} }, 10), null);
});

const out = (total, hp, extra = {}) => ({ total, hp, why: [], sure: true, ...extra });
const gob = (extra = {}) => ({ actor: "gob", name: "Goblin", img: "g.webp", hp: { now: 18, max: 18 }, taken: false, splash: false, shares: [out(9, { now: 18, then: 9, max: 18 }, { why: [{ kind: "Resists", label: "piercing 5" }] }), out(2, null), out(23, null)], ...extra });
const card = { id: "d1", name: "Longbow", img: "b.webp", total: 14 };

test("the card says what each button will do, then what was lost, with a way back", () => {
  const html = dealtCard(card, { caster: "Flint", rolled: "14 piercing", rows: [gob({ mayBlock: true })] });
  assert.match(html, /At\(Flint\|Goblin\)/);
  assert.match(html, /18 <s>→<\/s> <b>9<\/b>/);
  assert.match(html, /<em>[^<]*Why\.Resists\(piercing 5\)<\/em><em>[^<]*MayBlock<\/em>/);
  for (const [share, text] of [[1, "Apply\\(9\\)"], [0.5, "HalfOf\\(2\\)"], [2, "DoubleOf\\(23\\)"]]) assert.match(html, new RegExp(`data-share="${share}"[^>]*>(<i[^>]*></i>)?[^<]*${text}`));
  const after = dealtCard(card, { caster: "Flint", rolled: "14 piercing", rows: [gob({ taken: true, lost: 9, undo: true, hp: { now: 9, max: 18 } })] });
  assert.match(after, /TookOf\(9\)/);
  assert.match(after, /data-in="undo"/);
  assert.doesNotMatch(after, /data-in="apply"/);
  assert.match(dealtCard(card, { caster: "", rolled: "14 piercing", rows: [gob({ taken: true, lost: 0, undo: false })] }), /TookNone/);
});

test("several creatures get a row each, and one button for all while more than one is left", () => {
  const rows = [gob(), gob({ actor: "rat", name: "Rat", splash: true })];
  const html = dealtCard(card, { caster: "Fumbus", rolled: "8 fire + 2 fire splash and a good deal more", rows });
  assert.match(html, /HitCount\(1\) · [^<]*SplashCount\(1\)/);
  assert.match(html, /data-tooltip="8 fire/);
  assert.match(html, /data-in="applyAll"/);
  assert.doesNotMatch(dealtCard(card, { caster: "", rolled: "8 fire", rows: [gob({ taken: true, lost: 9 }), rows[1]] }), /applyAll/);
});

test("one already dead is left out", () => {
  const html = dealtCard(card, { caster: "", rolled: "8 fire", rows: [gob({ down: true, shares: undefined }), gob({ actor: "rat", splash: true })] });
  assert.match(html, /Down<\/small>/);
  assert.equal(html.match(/data-share="1"/g).length, 1);
  assert.doesNotMatch(html, /applyAll/);
});

test("undo needs a message that says what was lost", () => {
  const message = (applied) => ({ flags: { pf2e: { appliedDamage: applied } } });
  const fell = message({ updates: [{ path: "hp", value: 9 }, { path: "temp", value: 3 }] });
  assert.equal(lost([fell]), 12);
  assert.deepEqual([canUndo([fell]), canUndo([message(null)]), canUndo([]), canUndo([message({ updates: [], isReverted: true })])], [true, false, false, false]);
});

test("cards with only an undo left make room for those still waiting", () => {
  const at = (key, settled) => ({ key, settled });
  assert.deepEqual(foremost([at(1), at(2, true), at(3), at(4, true), at(5)]).map(({ key }) => key), [1, 3, 5]);
  assert.deepEqual(foremost([at(1), at(2), at(3), at(4)]).map(({ key }) => key), [2, 3, 4]);
  assert.deepEqual(foremost([at(1, true), at(2)]).map(({ key }) => key), [1, 2]);
});

test("whom to give to: their Bulk, the stash without a portrait, and those away last", () => {
  const hero = (name, ready, bulk) => ({ ready, actor: { type: "character", uuid: name, name, img: "p.webp", inventory: { bulk } } });
  const html = receiverRows([hero("Seoni", false, { value: 3, encumberedAfter: 5 }), hero("Valeros", true, { value: 10, encumberedAfter: 9, isEncumbered: true }), { ready: true, actor: { type: "party", uuid: "p", name: "Party" } }], (key) => key);
  assert.deepEqual([...html.matchAll(/data-value="(\w+)"/g)].map(([, name]) => name), ["Valeros", "p", "Seoni"]);
  assert.match(html, /docker-warn">Gear\.Bulk 10 \/ 9</);
  assert.match(html, /Gear\.Away<\/p><button[^>]*data-value="Seoni" disabled/);
});

test("a long word gets smaller letters; one too long for them is still hyphenated", () => {
  assert.deepEqual(["Hunt Prey", "Evanescent Wings", "Counterspelling Aura", ""].map(longName), ["", "docker-hb-long", "", ""]);
});

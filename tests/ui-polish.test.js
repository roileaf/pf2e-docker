// Small things that decide how the dock feels: the condition picker, typed hit points, the keyboard, popups.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { conditionRows, conditionMenuHtml } = await import("../scripts/ui/condition-menu.js");
const { parseHp } = await import("../scripts/ui/hp-popover.js");
const { applyHp, hpAfter, setHp } = await import("../scripts/foundry/gm.js");
const { focusKey, attachKeyboard } = await import("../scripts/ui/keys.js");
const { breakable, statusRow } = await import("../scripts/ui/dock-view.js");

const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const tr = (key) => key;

const types = { prone: "Prone", clumsy: "Clumsy", "persistent-damage": "Persistent Damage" };

test("the condition picker lists them by name, with what the creature has now", () => {
  const rows = conditionRows(types, [{ slug: "clumsy", value: 2 }, { slug: "prone", value: null }]);
  assert.deepEqual(rows.map((r) => [r.slug, r.on, r.value]), [["clumsy", true, 2], ["persistent-damage", false, null], ["prone", true, null]]);
});

test("a condition with a value has − and +; one without is taken away by the same click that adds it", () => {
  const html = conditionMenuHtml(conditionRows(types, [{ slug: "clumsy", value: 2 }, { slug: "prone", value: null }]), tr);
  assert.match(html, /data-value="lower:clumsy"[\s\S]*<b[^>]*>2<\/b>[\s\S]*data-value="raise:clumsy"/);
  assert.match(html, /class="[^"]*docker-cond-name[^"]*" data-value="lower:prone" aria-pressed="true"/);
  const none = conditionMenuHtml(conditionRows(types, []), tr);
  assert.doesNotMatch(none, /lower:/, "nothing to lower");
  assert.equal((none.match(/data-value="raise:/g) ?? []).length, 3);
});

test("persistent damage always adds more: there can be several", () => {
  const html = conditionMenuHtml(conditionRows(types, [{ slug: "persistent-damage", value: null }]), tr);
  assert.match(html, /docker-cond-name[^"]*" data-value="raise:persistent-damage"/);
  assert.match(html, /data-value="lower:persistent-damage"/);
});

test("Starfinder's conditions stay out of a Pathfinder world, unless the creature already has one", () => {
  const all = { ...types, glitching: "Glitching", suppressed: "Suppressed", untethered: "Untethered" };
  const slugs = (rows) => rows.map((r) => r.slug);
  assert.deepEqual(slugs(conditionRows(all, [])), ["clumsy", "persistent-damage", "prone"]);
  assert.deepEqual(slugs(conditionRows(all, [{ slug: "suppressed", value: null }])), ["clumsy", "persistent-damage", "prone", "suppressed"]);
  assert.deepEqual(slugs(conditionRows(all, [], { starfinder: true })), ["clumsy", "glitching", "persistent-damage", "prone", "suppressed", "untethered"]);
});

test("glitching has a value to raise and lower", () => {
  const html = conditionMenuHtml(conditionRows({ glitching: "Glitching" }, [{ slug: "glitching", value: 1 }], { starfinder: true }), tr);
  assert.match(html, /data-value="raise:glitching"[\s\S]*data-value="lower:glitching"[\s\S]*data-value="raise:glitching"/);
});

test("condition icons come from the system the world runs", () => {
  assert.match(conditionMenuHtml(conditionRows(types, []), tr), /src="systems\/pf2e\/icons\/conditions\/prone\.webp"/);
  assert.match(conditionMenuHtml(conditionRows(types, []), tr, "sf2e"), /src="systems\/sf2e\/icons\/conditions\/prone\.webp"/);
});

test("hit points as people write them: a number is damage, + heals, = sets", () => {
  assert.deepEqual(parseHp("12"), { kind: "damage", amount: 12 });
  assert.deepEqual(parseHp(" -12 "), { kind: "damage", amount: 12 });
  assert.deepEqual(parseHp("−12"), { kind: "damage", amount: 12 });
  assert.deepEqual(parseHp("+ 7"), { kind: "heal", amount: 7 });
  assert.deepEqual(parseHp("=0"), { kind: "set", amount: 0 });
  for (const bad of ["", "0", "+0", "abc", "1d6", "=", "12.5"]) assert.equal(parseHp(bad), null, bad);
});

test("without a token temporary hit points still go first, and nothing leaves 0 to max", () => {
  assert.deepEqual(hpAfter({ value: 30, max: 40, temp: 5 }, 12), { value: 23, temp: 0 });
  assert.deepEqual(hpAfter({ value: 30, max: 40, temp: 5 }, 3), { value: 30, temp: 2 });
  assert.deepEqual(hpAfter({ value: 3, max: 40, temp: 0 }, 12), { value: 0, temp: 0 });
  assert.deepEqual(hpAfter({ value: 35, max: 40, temp: 5 }, -12), { value: 40, temp: 5 });
});

test("damage reaches a character with no token on the scene", async () => {
  globalThis.CONFIG = { Dice: { rolls: [] } };
  const updates = [];
  const calls = [];
  const actor = { isOwner: true, system: { attributes: { hp: { value: 30, max: 40, temp: 0 } } }, update: async (c) => updates.push(c), applyDamage: async (c) => calls.push(c) };
  await applyHp([{ actor }], 10);
  assert.deepEqual(updates, [{ "system.attributes.hp.value": 20, "system.attributes.hp.temp": 0 }]);
  assert.equal(calls.length, 0, "the system's own way needs a token");
  await applyHp([{ actor, document: { id: "t" } }], 10);
  assert.equal(calls[0].damage, 10);
  await setHp([{ actor }, { actor: { ...actor, isOwner: false } }], 99);
  assert.deepEqual(updates.slice(1), [{ "system.attributes.hp.value": 40 }], "no more than the maximum, and only for owners");
});

test("a control is found again after a redraw by what it does", () => {
  assert.equal(focusKey({ dataset: { action: "condition", slug: "off-guard", hint: "x", detail: "y" } }), '[data-action="condition"][data-slug="off-guard"]');
  assert.equal(focusKey({ dataset: { hotbar: "3" } }), '[data-hotbar="3"]');
  assert.equal(focusKey({ dataset: {} }), null);
  assert.equal(focusKey({ dataset: { action: 'a"b' } }), '[data-action="a\\"b"]');
});

/** A root and a page just big enough to press keys on. */
function page() {
  const on = {};
  const root = { addEventListener: (type, fn) => { on[type] = fn; }, contains: () => true, querySelectorAll: () => [] };
  const keys = attachKeyboard(root);
  const clicked = [];
  const control = { tagName: "A", dataset: { action: "glyph" }, closest: () => control, dispatchEvent: (e) => clicked.push(e.type), blur() {} };
  const press = (key, extra = {}) => {
    const event = { key, target: control, stopped: false, prevented: false, stopPropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; }, ...extra };
    on.keydown(event);
    return event;
  };
  return { on, keys, clicked, press };
}

test("with the keyboard, Enter and Space click, and Tab moves on instead of cycling tokens", () => {
  globalThis.PointerEvent ??= class { constructor(type) { this.type = type; } };
  const { clicked, press, on } = page();
  on.focusin({ target: {} });
  assert.ok(press("Enter").prevented);
  assert.ok(press(" ").stopped, "Space doesn't pause the game");
  assert.deepEqual(clicked, ["click", "click"]);
  const tab = press("Tab");
  assert.ok(tab.stopped && !tab.prevented, "the browser moves the focus");
  assert.ok(!press("w").stopped, "other keys still reach Foundry");
});

test("after a click with the mouse the keys stay Foundry's: Space pauses, Tab cycles tokens", () => {
  const { clicked, press, on } = page();
  on.pointerdown({});
  on.focusin({ target: {} });
  assert.ok(!press(" ").stopped);
  assert.ok(!press("Tab").stopped);
  assert.deepEqual(clicked, []);
});

test("folded, the dock still says how close the creature is to dying", () => {
  const data = { name: "Kael", img: "k.webp", hp: { value: 5, max: 50, temp: 0, ratio: 0.1, tone: "bad" }, life: { dying: 0, maxDying: 4, wounded: 2, doomed: 1 }, moment: "turn", actions: [], plan: [], conditions: [] };
  const html = statusRow(data, { folded: true }, tr);
  assert.match(html, /docker-wounds" data-detail="condition:wounded"[^>]*>WoundedShort <b>2<\/b>/);
  assert.match(html, /data-detail="condition:doomed"[^>]*>DoomedShort <b>1<\/b>/);
  assert.doesNotMatch(statusRow({ ...data, life: { ...data.life, wounded: 0, doomed: 0 } }, { folded: true }, tr), /docker-wounds/);
  assert.doesNotMatch(statusRow(data, { folded: false }, tr), /docker-wounds/, "open, the conditions show it");
});

test("popups use the dock's colours and text no smaller than 12px", () => {
  for (const [, selector, body] of css.matchAll(/(?<=^|\})\s*([^{}@]+)\{([^{}]*)\}/g)) {
    if (!/\.docker-(?:menu|detail|hp-pop|hp-row|search|duration|dice)/.test(selector)) continue;
    assert.doesNotMatch(body, /#(?:9a9789|e8e4d8|c9c5b8|171a21|1a1d24|3a3f4c|0f1115|2a2416|2a2414|1c1f27|2c303a)/i, selector);
    const size = /font-size:\s*([\d.]+)px/.exec(body);
    if (size) assert.ok(Number(size[1]) >= 12, `${selector.trim()} ${size[0]}`);
  }
});

test("a name is never cut in the middle of a word without a sign of it", () => {
  assert.doesNotMatch(css, /word-break:\s*break-all/);
  const shown = (name) => breakable(name).replaceAll("\u00ad", "|");
  assert.equal(shown("Intimidating Strike"), "Intimi|da|ting Strike", "the hyphens are ours: the browser may have no dictionary");
  assert.equal(shown("Counterspell"), "Counter|spell");
  assert.equal(shown("Flaming Longsword"), "Flaming Longsword", "ordinary words are left alone");
  assert.equal(shown("<b>"), "&lt;b&gt;");
});

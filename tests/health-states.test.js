// The words for how hurt a creature is, and from what percentage each one counts: the GM's to change.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { DEFAULT_COLOURS, DEFAULT_STATES, healthState, healthStates, newFrom, stateLabel, statesToSave, textShade } = await import("../scripts/domain/health.js");
const { creatureHealth, ringOf } = await import("../scripts/foundry/creature.js");
const { statesHtml } = await import("../scripts/ui/health-states.js");
const { healthText } = await import("../scripts/ui/target-card.js");
const { ribbonHtml, ribbonView } = await import("../scripts/ui/ribbon.js");
const { registerSettings } = await import("../scripts/settings.js");

const tr = (key) => key;
const mine = [{ from: 90, label: "Fresh" }, { from: 50, label: "Winded" }, { from: 10, label: "Bloody <b>" }, { from: 0, label: "Out cold" }];
const label = (value, max, saved) => stateLabel(healthState({ value, max }, healthStates(saved)), tr);

test("without the GM's own states, the usual ones", () => {
  for (const saved of [undefined, null, true, [], "x"]) assert.deepEqual(healthStates(saved), [...DEFAULT_STATES]);
  assert.deepEqual([100, 99, 75, 74, 50, 49, 25, 24, 1, 0].map((hp) => label(hp, 100)), ["unharmed", "scratched", "scratched", "hurt", "hurt", "bloodied", "bloodied", "nearDeath", "nearDeath", "down"].map((key) => `Band.${key}`));
});

test("the GM's own words and percentages", () => {
  assert.deepEqual([100, 90, 89, 50, 49, 10].map((hp) => label(hp, 100, mine)), ["Fresh", "Fresh", "Winded", "Winded", "Bloody <b>", "Bloody <b>"]);
  assert.equal(label(5, 100, mine), "Bloody <b>", "below the lowest percentage it is still the lowest, not down");
  assert.equal(label(0, 100, mine), "Out cold");
  assert.equal(label(29, 100, [{ from: 29, label: "Odd" }, { from: 1, label: "Low" }]), "Odd", "no rounding slips");
});

test("states are put in order, and what makes no sense is left out", () => {
  const messy = [{ from: 0, label: " " }, { from: "30", label: " Low " }, { from: 80, label: "High" }, { from: 80, label: "Twice" }, { from: 60, label: "" }, { from: 400, label: "Over" }, { from: "x", label: "Nonsense" }, null];
  assert.deepEqual(healthStates(messy).map((s) => [s.from, s.label ?? s.key]), [[100, "Over"], [80, "High"], [30, "Low"], [0, "down"]]);
  assert.deepEqual(healthStates([{ from: 0, label: "Dead" }]).map((s) => s.label ?? s.key), ["unharmed", "scratched", "hurt", "bloodied", "nearDeath", "Dead"], "never without a state above 0");
});

test("the ring shows the state and never the amount", () => {
  const seen = (value) => ringOf({ reveal: false, state: healthState({ value, max: 100 }, healthStates(mine)) });
  assert.deepEqual(seen(90), seen(100));
  assert.deepEqual(seen(51), seen(89));
  assert.equal(seen(95).ratio, 1);
  assert.equal(seen(0).ratio, 0);
  assert.deepEqual([95, 60, 20].map((hp) => seen(hp).tone), ["good", "warn", "bad"]);
});

function world(saved) {
  globalThis.game = { user: { isGM: false }, modules: { get: () => null }, i18n: { localize: (k) => k, format: (k) => k }, settings: { get: (_m, key) => (key === "healthStates" ? saved : true) } };
}
const foe = (value) => ({ isOwner: false, conditions: { active: [] }, system: { attributes: { hp: { value, max: 100 } } } });

test("the GM's words show on the creature's tag and card", () => {
  world(mine);
  const html = healthText(creatureHealth(foe(20), { reveal: false }), tr);
  assert.match(html, /docker-tone-text-bad">Bloody &lt;b&gt;</, "and stay text");
  assert.doesNotMatch(html, /20/);
});

test("the tracker uses them too, for the defeated as well, and names the top state unless it means unhurt", () => {
  const combat = (value, extra = {}) => {
    const turns = [{ id: "a", name: "Ogre", isOwner: false, initiative: 9, actor: foe(value), ...extra }];
    return { started: true, round: 1, turns, combatant: turns[0] };
  };
  const note = (c) => ribbonHtml(ribbonView(c, { isGM: false }), tr).match(/docker-rb-note[^>]*>([^<]*)</)[1];
  world(mine);
  assert.equal(note(combat(60)), "Winded");
  assert.equal(note(combat(95)), "Fresh", "95 of 100 is not unhurt, so it is said");
  assert.equal(note(combat(60, { isDefeated: true })), "Out cold");
  world([]);
  assert.equal(note(combat(100)), "");
  assert.equal(note(combat(60, { isDefeated: true })), "Down");
});

test("saving: states as typed, and nothing at all when they are the usual ones", () => {
  const usual = DEFAULT_STATES.map((s) => ({ from: s.from, label: `Band.${s.key}` }));
  assert.deepEqual(statesToSave(usual, tr), []);
  assert.deepEqual(statesToSave([...mine].reverse(), tr), mine);
  const renamed = usual.map((s) => (s.from === 25 ? { ...s, label: "Bloody" } : s));
  assert.deepEqual(statesToSave(renamed, tr).map((s) => s.label), ["Band.unharmed", "Band.scratched", "Band.hurt", "Bloody", "Band.nearDeath", "Band.down"]);
});

test("full, nearly dead and down have colours of their own; the rest follow the ring", () => {
  assert.deepEqual(DEFAULT_COLOURS, { 100: "#1f7a3a", 1: "#8f1d1d", 0: "#141414" });
  const colours = healthStates([]).map((s) => s.color ?? null);
  assert.deepEqual(colours, ["#1f7a3a", null, null, null, "#8f1d1d", "#141414"]);
  assert.equal(healthState({ value: 100, max: 100 }).color, "#1f7a3a");
  assert.equal(healthState({ value: 50, max: 100 }).color, undefined);
  assert.equal(healthState({ value: 0, max: 100 }).color, "#141414");
});

test("the GM's own colour for a state; anything that isn't a colour is ignored", () => {
  const saved = [{ from: 90, label: "Fresh", color: "#00AAFF" }, { from: 50, label: "Winded", color: "red; background:url(x)" }, { from: 1, label: "Low" }, { from: 0, label: "Out", color: "#222222" }];
  assert.deepEqual(healthStates(saved).map((s) => s.color ?? null), ["#00aaff", null, "#8f1d1d", "#222222"], "a 1% state gets the usual deep red");
  assert.equal(ringOf({ reveal: false, state: healthState({ value: 95, max: 100 }, healthStates(saved)) }).color, "#00aaff", "the ring takes it");
});

test("a dark colour is drawn lighter as a word, to read on the dark panel", () => {
  assert.equal(textShade("#1f7a3a").toLowerCase() === "#1f7a3a", false, "deep green lightens");
  assert.equal(textShade("#f0b34e"), "#f0b34e", "a light one stays");
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const dark of ["#141414", "#8f1d1d", "#1f7a3a"]) assert.ok(lum(textShade(dark)) >= 0.3, dark);
});

test("the word and the ring wear the state's colour", () => {
  world([{ from: 90, label: "Fresh", color: "#00aaff" }, { from: 0, label: "Out" }]);
  assert.match(healthText(creatureHealth(foe(95), { reveal: false }), tr), /style="color: ?#00aaff"/);
});

test("saving colours: only the ones that differ from the usual", () => {
  const usual = DEFAULT_STATES.map((s) => ({ from: s.from, label: `Band.${s.key}`, color: s.color }));
  assert.deepEqual(statesToSave(usual, tr), [], "the usual colours count as usual");
  const blue = usual.map((s) => (s.from === 50 ? { ...s, color: "#0000ff" } : s));
  assert.deepEqual(statesToSave(blue, tr).find((s) => s.from === 50), { from: 50, label: "Band.hurt", color: "#0000ff" });
  assert.equal("color" in statesToSave(blue, tr).find((s) => s.from === 100), false, "a usual colour isn't written");
});

test("the window: a swatch per state, presets, a hex box and the usual colour back", () => {
  const html = statesHtml([{ from: 100, label: "Up", color: "#1f7a3a" }, { from: 50, label: "Mid" }, { from: 0, label: "Down", color: "#141414" }], tr);
  const rows = html.split("data-state-row").slice(1);
  assert.match(rows[0], /<button type="button" class="docker-state-swatch" data-action="pickColour" style="background: #1f7a3a" aria-label="Colour"><\/button>/);
  assert.match(rows[1], /class="docker-state-swatch docker-tone-warn" data-action="pickColour" aria-label="Colour">/, "no colour: the ring's");
  assert.match(rows[0], /<input type="hidden" data-colour value="#1f7a3a">/);
  assert.match(rows[1], /<input type="hidden" data-colour value="">/);
});

test("the colour picker: six presets, a hex box, and back to the usual", async () => {
  const { colourPickerHtml } = await import("../scripts/ui/health-states.js");
  const html = colourPickerHtml("#8f1d1d", tr);
  assert.equal(html.match(/data-action="setColour"/g).length, 6);
  assert.match(html, /class="docker-on" data-action="setColour" data-colour-pick="#8f1d1d"/);
  assert.match(html, /<input type="text" data-colour-hex value="#8f1d1d" maxlength="7" pattern="#\[0-9a-fA-F\]\{6\}"/);
  assert.match(html, /data-action="usualColour"/);
  assert.match(html, /<input type="color" data-colour-wheel value="#8f1d1d" aria-label="Colour">/, "and the full picker");
  assert.match(colourPickerHtml(null, tr), /type="color" data-colour-wheel value="#000000"/, "it needs some colour to start from");
});

test("a new state goes where there is the most room", () => {
  assert.equal(newFrom([100, 75, 50, 25, 1]), 88);
  assert.equal(newFrom([100, 90, 10, 0]), 50);
  assert.equal(newFrom(Array.from({ length: 100 }, (_, i) => i + 1)), null, "no room left");
});

test("the window: a row for each state, with the 0 hit points one fixed", () => {
  const html = statesHtml(mine, tr);
  const rows = html.split("data-state-row").slice(1);
  assert.equal(rows.length, 4);
  assert.match(rows[0], /type="number"[^>]*min="1"[^>]*max="100"[^>]*value="90"/);
  assert.match(rows[2], /value="Bloody &lt;b&gt;"/);
  assert.match(rows[2], /docker-tone-bad/);
  assert.doesNotMatch(rows[3].split("</li>")[0], /type="number"|removeState/);
  assert.match(rows[3], /value="Out cold"/);
  for (const row of rows) assert.match(row, /type="text"[^>]*maxlength="30"[^>]*required/);
  assert.equal((statesHtml([{ from: 1, label: "Up" }, { from: 0, label: "Down" }], tr).match(/removeState/g) ?? []).length, 0, "the last one above 0 stays");
  for (const action of ["addState", "resetStates"]) assert.match(html, new RegExp(`data-action="${action}"`));
});

test("only the GM sets them, for everyone, in a window of their own", () => {
  const registered = {};
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; }, get: () => [] } };
  registerSettings();
  const { scope, config, default: first } = registered.healthStates;
  assert.deepEqual([scope, config, first], ["world", false, []]);
  const main = readFileSync(new URL("../scripts/main.js", import.meta.url), "utf8");
  assert.match(main, /registerHealthStates\(\)/);
  const source = readFileSync(new URL("../scripts/ui/health-states.js", import.meta.url), "utf8");
  assert.match(source, /registerMenu\([\s\S]*restricted: true/);
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).PF2E_DOCKER;
  for (const key of ["Name", "Hint", "Edit", "Title", "Note", "From", "Zero", "Label", "Add", "Remove", "Reset", "Save", "Twice", "Colour", "UsualColour"]) assert.equal(typeof lang.HealthStates[key], "string", key);
});

// The Skills tab: every skill on top, then what they are for. Each character can move and hide actions.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { moveAction, pickedFilter, rollChoices, skillGroups, skillSwapChoices, toggleExtraSkill, toggleHidden } = await import("../scripts/domain/skills.js");
const { skillActionsFor } = await import("../scripts/foundry/actor-data.js");
const { dockHtml } = await import("../scripts/ui/dock-view.js");
const { slotFromElement } = await import("../scripts/ui/hotbar.js");
const { attachSkills, fitSkills, skillMenu } = await import("../scripts/ui/skill-tab.js");

const act = (slug, extra = {}) => ({ slug, name: slug, glyph: "1", kind: "", attack: false, dc: null, ...extra });
const skill = (slug, mod, rank, actions = [], extra = {}) => ({ slug, label: slug, mod, rank, trained: true, lore: false, actions, ...extra });
const escape = act("escape", { attack: true });
const data = (extra = {}) => ({
  name: "Rootfall", hp: { value: 5, max: 10, ratio: 0.5 }, saves: [], conditions: [], strikes: [], actions: [], spells: [], inventory: [],
  basicActions: [act("recall-knowledge"), act("stride")],
  perception: 10, perceptionActions: [act("seek"), act("sense-motive", { dc: "deception" })],
  skills: [
    skill("acrobatics", 8, 2, [act("balance"), escape, act("tumble-through", { dc: "reflex" }), act("squeeze", { glyph: "" })]),
    skill("athletics", 13, 2, [act("grapple", { attack: true, dc: "fortitude" }), act("climb"), act("trip", { attack: true, dc: "reflex" }), escape]),
    skill("deception", 1, 0, [act("feint", { dc: "perception" }), act("lie", { glyph: "" })]),
    skill("nature", 8, 1, [act("command-an-animal", { dc: "will" })]),
    skill("thievery", -1, 0, [act("steal", { dc: "perception" })]),
  ],
  moment: "turn", economy: { budget: 3, spent: 0, attacks: 0 },
  ...extra,
});
const slugs = (view, key) => view.groups.find((g) => g.key === key)?.actions.map((a) => a.slug) ?? [];
const folded = (view, key) => view.groups.find((g) => g.key === key)?.folded;
const one = (view, slug) => view.groups.flatMap((g) => g.actions).find((a) => a.slug === slug);

test("actions are grouped by what they are for, in a fixed order, once each", () => {
  const view = skillGroups(data());
  assert.deepEqual(view.groups.map((g) => g.key), ["hinder", "move", "hide", "find", "talk"]);
  assert.deepEqual(slugs(view, "hinder"), ["trip", "grapple", "feint"]);
  assert.deepEqual(slugs(view, "move"), ["tumble-through", "escape", "climb"]);
  assert.deepEqual(slugs(view, "find"), ["seek", "sense-motive", "recall-knowledge"]);
});

test("an action several skills can roll takes the best of them", () => {
  const entry = one(skillGroups(data()), "escape");
  assert.equal(entry.statistic, "athletics");
  assert.deepEqual(entry.statistics, ["athletics", "acrobatics"]);
  const untrainedBetter = data({ skills: [skill("acrobatics", 3, 1, [escape]), skill("athletics", 4, 0, [escape])] });
  assert.equal(one(skillGroups(untrainedBetter), "escape").statistic, "acrobatics", "what you are trained in goes first");
});

test("Recall Knowledge belongs to every skill that knows things; it rolls them all at once, so it has no skill of its own", () => {
  const entry = one(skillGroups(data({ skills: [skill("nature", 8, 1), skill("dragon-lore", 6, 1, [], { lore: true }), skill("stealth", 6, 1)] })), "recall-knowledge");
  assert.deepEqual(entry.statistics, ["nature", "dragon-lore"]);
  assert.equal(entry.statistic, null);
  assert.equal(one(skillGroups(data()), "stride"), undefined, "other basic actions have a tab of their own");
});

test("in a fight, what takes minutes or is rarely needed waits behind its group's button", () => {
  const fight = skillGroups(data());
  assert.deepEqual(slugs(fight, "move"), ["tumble-through", "escape", "climb"]);
  assert.deepEqual([folded(fight, "move"), folded(fight, "hinder")], [2, 0]);
  const all = skillGroups(data(), { all: true });
  assert.deepEqual(slugs(all, "move"), ["tumble-through", "escape", "climb", "balance", "squeeze"]);
  assert.equal(folded(all, "move"), 2, "the button can fold them again");
  const exploring = skillGroups(data({ moment: "explore" }));
  assert.deepEqual(slugs(exploring, "move"), slugs(all, "move"));
  assert.equal(folded(exploring, "move"), 0);
});

test("actions you are untrained in wait there too, except Feint and Create a Diversion", () => {
  const view = skillGroups(data());
  assert.deepEqual([slugs(view, "hide"), folded(view, "hide")], [[], 1], "a group with only those still has its name");
  assert.equal(one(view, "feint").untrained, true);
  assert.deepEqual(slugs(skillGroups(data(), { all: true }), "hide"), ["steal"]);
  const npc = data({ isNpc: true, skills: [skill("deception", 1, 0, [act("feint")], { trained: false }), skill("athletics", 13, 0, [act("trip")])] });
  assert.deepEqual(slugs(skillGroups(npc), "hinder"), ["trip"], "for a monster, also those");
});

test("an action nobody sorted goes to the last group, so nothing goes missing", () => {
  const view = skillGroups(data({ skills: [skill("diplomacy", 8, 1, [act("zany-speech"), act("bon-mot-ish")])] }));
  assert.equal(view.groups.at(-1).key, "other");
  assert.deepEqual(slugs(view, "other"), ["bon-mot-ish", "zany-speech"], "by name");
});

test("the roll needed follows the bar's rules: only with a known DC, and with the penalty you are at", () => {
  assert.equal(one(skillGroups(data()), "trip").need, "");
  assert.equal(one(skillGroups(data()), "trip").mod, "+13");
  const target = { name: "Ogre", dcs: { reflex: 17, fortitude: 23 } };
  assert.equal(one(skillGroups(data({ target })), "trip").need, "4+");
  const second = one(skillGroups(data({ target, economy: { budget: 3, spent: 1, attacks: 1 } })), "trip");
  assert.deepEqual([second.mod, second.need, second.map], ["+8", "9+", 1]);
  assert.equal(one(skillGroups(data({ target: { name: "Ogre", offGuard: true } })), "trip").need, "", "a player who may not know the DC sees the bonus");
});

test("an action can be moved before another or to another group, and stays where it was put", () => {
  const base = skillGroups(data()).order;
  let layout = moveAction(base, null, "climb", "hinder", "grapple");
  const view = skillGroups(data({ skillLayout: layout }));
  assert.deepEqual(slugs(view, "hinder"), ["trip", "climb", "grapple", "feint"]);
  assert.deepEqual(slugs(view, "move"), ["tumble-through", "escape"]);
  layout = moveAction(view.order, layout, "climb", "find");
  assert.deepEqual(slugs(skillGroups(data({ skillLayout: layout })), "find").at(-1), "climb");
  const learned = data({ skillLayout: layout });
  learned.skills[1].actions.push(act("swim"));
  assert.ok(slugs(skillGroups(learned), "move").includes("swim"), "an action that is new since then takes its usual group");
  assert.equal(moveAction(base, null, "trip", "hinder", "trip"), null, "onto itself changes nothing");
});

test("what was moved but isn't there now keeps its place", () => {
  const layout = moveAction(skillGroups(data()).order, null, "trip", "talk");
  const gone = data({ skillLayout: layout, skills: [skill("acrobatics", 8, 2, [act("balance")])] });
  const after = moveAction(skillGroups(gone).order, layout, "seek", "talk");
  assert.ok(slugs(skillGroups(data({ skillLayout: after })), "talk").includes("trip"));
});

test("A to Z sorts inside each group, wherever things were put", () => {
  const layout = moveAction(skillGroups(data()).order, null, "climb", "hinder", "trip");
  assert.deepEqual(slugs(skillGroups(data({ skillLayout: layout }), { az: true }), "hinder"), ["climb", "feint", "grapple", "trip"]);
});

test("a hidden action waits behind the button, also outside a fight, and comes back", () => {
  const layout = toggleHidden(null, "trip");
  const view = skillGroups(data({ moment: "explore", skillLayout: layout }));
  assert.equal(one(view, "trip"), undefined);
  assert.equal(folded(view, "hinder"), 1);
  assert.equal(one(skillGroups(data({ moment: "explore", skillLayout: layout }), { all: true }), "trip").hidden, true);
  assert.equal(toggleHidden(layout, "trip"), null, "nothing left to remember");
  assert.deepEqual(toggleHidden({ places: { hinder: ["trip"] }, hidden: ["trip"] }, "trip").hidden, []);
});

test("right-click offers each way to roll it, the next one marked", () => {
  const d = data({ target: { dcs: { reflex: 17 } }, economy: { budget: 3, spent: 1, attacks: 1 } });
  const tr = (key) => ({ MapNone: "No penalty", Map: "MAP" })[key] ?? key;
  const trip = rollChoices("trip", d, tr);
  assert.deepEqual(trip.map((c) => c.label), ["No penalty: +13 · 4+", "MAP −5: +8 · 9+", "MAP −10: +3 · 14+", "MapAgileSecond: +9 · 8+", "MapAgileThird: +5 · 12+"]);
  assert.deepEqual(trip.map((c) => c.value), ["athletics|0", "athletics|-5", "athletics|-10", "athletics|-4", "athletics|-8"]);
  assert.deepEqual(trip.map((c) => c.cls), ["", "docker-menu-next", "", "", ""]);
  assert.deepEqual(rollChoices("escape", d, tr).map((c) => c.label), ["athletics, No penalty: +13", "athletics, MAP −5: +8", "athletics, MAP −10: +3", "acrobatics, No penalty: +8", "acrobatics, MAP −5: +3", "acrobatics, MAP −10: −2"]);
  assert.deepEqual(rollChoices("climb", d, tr), [], "one way, which a click rolls");
  assert.deepEqual(rollChoices("recall-knowledge", d, tr), []);
  const uncounted = rollChoices("trip", { ...d, economy: null }, tr);
  assert.ok(uncounted.every((c) => !c.cls));
});

test("actions that need a feat are only for those who have it", () => {
  const list = [act("request"), act("encouraging-words"), act("divine-disharmony")];
  const having = (...feats) => ({ itemTypes: { feat: feats.map((slug) => ({ slug })) } });
  assert.deepEqual(skillActionsFor(having(), list).map((a) => a.slug), ["request"]);
  assert.deepEqual(skillActionsFor(having("encouraging-words"), list).map((a) => a.slug), ["request", "encouraging-words"]);
});

test("everything shows until a group or a skill is picked, apart for fights and the rest of the day", () => {
  const calm = data({ moment: "explore" });
  assert.deepEqual([pickedFilter(null, data()), pickedFilter(null, calm)], [null, null]);
  assert.deepEqual([pickedFilter({ fight: "talk" }, data()), pickedFilter({ fight: "talk" }, calm)], ["talk", null]);
  assert.equal(pickedFilter({ fight: "by:athletics" }, data()), "by:athletics");
  assert.equal(pickedFilter({ fight: "by:perception" }, data()), "by:perception");
  assert.equal(pickedFilter({ fight: "heal" }, data()), null, "a group this creature has nothing in");
  assert.equal(pickedFilter({ fight: "by:arcana" }, data()), null, "a skill it doesn't have");
});

test("a skill's filter has all it can do, also what else waits, and rolls it with that skill", () => {
  const view = skillGroups(data(), { skill: "acrobatics" });
  assert.deepEqual(view.groups.map((g) => [g.key, g.folded]), [["move", 0]]);
  assert.deepEqual(slugs(view, "move"), ["tumble-through", "escape", "balance", "squeeze"]);
  assert.deepEqual([one(view, "escape").statistic, one(view, "escape").mod], ["acrobatics", "+8"]);
  assert.deepEqual(slugs(skillGroups(data(), { skill: "thievery" }), "hide"), ["steal"]);
  assert.equal(one(skillGroups(data(), { skill: "nature" }), "recall-knowledge").statistic, null, "it still rolls them all at once");
  const hidden = data({ skillLayout: { hidden: ["trip"] } });
  assert.equal(one(skillGroups(hidden, { skill: "athletics" }), "trip").hidden, true);
});

/* ---------- how it looks ---------- */

const groupsIn = (html) => [...html.matchAll(/class="docker-skill-group docker-sg-(\w+)" data-group="\1"/g)].map((m) => m[1]);

test("without a filter every group's actions show, in its colour and each from a new line", () => {
  const html = pane();
  assert.deepEqual(groupsIn(html), ["hinder", "move", "find", "talk"], "no empty block for a group that only has more behind the button");
  assert.match(html, /class="docker-skill-acts docker-every"/);
  for (const slug of ["trip", "climb", "seek", "command-an-animal"]) assert.match(html, new RegExp(`data-action="basicAction" data-slug="${slug}"`));
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-every > \.docker-skill-group > :first-child \{ grid-column-start: 1; \}/);
});

test("the groups' names are filters: one at a time, in one row", () => {
  const html = pane();
  assert.deepEqual([...html.matchAll(/data-action="skillGroup" data-group="(\w+)" aria-pressed="false"/g)].map((m) => m[1]), ["hinder", "move", "hide", "find", "talk"]);
  const talk = pane({}, { skillPick: { fight: "talk" } });
  assert.match(talk, /docker-skill-pick docker-skill-group docker-sg-talk" data-action="skillGroup" data-group="talk" aria-pressed="true"/);
  assert.deepEqual(groupsIn(talk), ["talk"]);
  assert.doesNotMatch(talk, /docker-every|data-slug="trip"/);
});

test("the groups' names have a row of their own, between the window and the tabs", () => {
  const html = pane();
  assert.match(html, /<\/div><\/div><\/div><\/div><div class="docker-skill-picks docker-k-skills">(?:<button [^>]*>[^<]*<\/button>)+<\/div><div class="docker-heads">/, "the window is closed before them, so they don't scroll with it");
  assert.doesNotMatch(dockHtml(data(), { tab: "actions" }), /docker-skill-picks/);
  assert.doesNotMatch(dockHtml(data(), { tab: "skills", folded: true }), /docker-skill-picks/);
});

test("a skill's name filters, the rest of its button rolls it; the list then starts with that roll", () => {
  const html = pane({}, { skillPick: { fight: "by:athletics" } });
  assert.match(html, /<span class="docker-skill docker-rank-E docker-on" data-action="skill" data-slug="athletics" data-label="athletics"><button type="button" class="docker-skill-by" data-action="skillBy" data-skill="athletics" aria-pressed="true"[^>]*>athletics<\/button><b[^>]*>\+13<\/b><\/span>/);
  assert.match(html, /data-action="skillBy" data-skill="nature" aria-pressed="false"/);
  assert.match(html, /docker-skill-acts"><button type="button" class="docker-chip docker-skill-first" data-action="skill" data-slug="athletics"/);
  assert.deepEqual(groupsIn(html), ["hinder", "move"]);
  assert.doesNotMatch(html, /data-slug="(seek|feint)"|allSkills/);
  assert.match(pane({}, { skillPick: { fight: "by:perception" } }), /docker-skill-first" data-action="perception" data-slug="perception"/);
});

test("the filter and whether the skills are put away are remembered", async () => {
  const { readSkillPick, saveSkillPick, readHideSkillStrip, saveHideSkillStrip } = await import("../scripts/ui/dock-place.js");
  const kept = new Map([["pf2e-docker.skillPick", JSON.stringify({ calm: "find" })]]);
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  assert.equal(readSkillPick(), null, "0.2.13 always had a group open; that was no choice to filter");
  saveSkillPick({ fight: "talk" });
  assert.deepEqual(readSkillPick(), { fight: "talk" });
  saveHideSkillStrip(true);
  assert.equal(readHideSkillStrip(), true);
  saveHideSkillStrip(false);
  assert.equal(readHideSkillStrip(), false);
  delete globalThis.localStorage;
});

const pane = (extra, ui = {}) => dockHtml(data(extra), { tab: "skills", ...ui }).split('class="docker-skills"')[1];
const strip = (html) => [...html.split('class="docker-skill-acts')[0].matchAll(/data-action="(?:skill|perception)" data-slug="([\w-]+)"/g)].map((m) => m[1]);

test("the skills are on top: Perception, then the best first; untrained ones come when asked", () => {
  assert.deepEqual(strip(pane()), ["perception", "athletics", "acrobatics", "nature"]);
  assert.match(pane(), /data-action="untrained" data-more="2" aria-expanded="false"[^>]*>\+2</);
  const open = pane({}, { showUntrained: true });
  assert.deepEqual(strip(open), ["perception", "athletics", "acrobatics", "nature", "deception", "thievery"]);
  assert.match(open, /docker-skill-strip docker-open"/);
  assert.match(open, /data-action="untrained" data-more="2" aria-expanded="true"[^>]*>ShowFewerSkills</);
  assert.match(open, /docker-skill docker-rank-U docker-untrained" data-action="skill" data-slug="deception"/);
  assert.match(pane({ skills: [skill("arcana", 2, 1)] }), /data-action="untrained" data-more="0" aria-expanded="false" hidden/, "nothing more to show");
  assert.deepEqual(strip(pane({}, { skillPick: { fight: "by:thievery" } })), ["perception", "athletics", "acrobatics", "nature", "thievery"], "the filter can always be taken off");
});

test("the skills can be put away, and the button for it stays", () => {
  assert.match(pane(), /data-action="skillStrip"[^>]*aria-label="HideSkillStrip"/);
  const bare = pane({}, { hideSkillStrip: true });
  assert.deepEqual(strip(bare), []);
  assert.match(bare, /data-action="skillStrip"[^>]*>.*?ShowSkillStrip/);
  assert.match(bare, /data-slug="trip"/);
});

test("a monster's other skills start hidden, whatever a character's do", () => {
  const npc = { isNpc: true, skills: [skill("arcana", 0, 0, [], { trained: false }), skill("stealth", 5, 0)] };
  for (const showUntrained of [true, false]) assert.deepEqual(strip(pane(npc, { showUntrained })), ["perception", "stealth"]);
  assert.deepEqual(strip(pane(npc, { untrained: true })), ["perception", "stealth", "arcana"]);
  assert.doesNotMatch(pane(npc), /docker-rank-/, "it has no ranks");
});

/** A line of skills `room` wide, each with its width. */
function row(room, widths, { more = 0, open = false, on = null } = {}) {
  const children = widths.map((width, i) => ({ width, hidden: false, classList: { contains: (c) => c === "docker-on" && i === on } }));
  const rest = { hidden: false, textContent: "", dataset: { more: String(more) } };
  const line = { children, get scrollWidth() { return children.reduce((sum, c) => sum + (c.hidden ? 0 : c.width), 0); }, clientWidth: room };
  const all = { classList: { contains: (c) => c === "docker-open" && open }, querySelector: (q) => (q.includes("untrained") ? rest : line) };
  return { element: { querySelector: () => all }, rest, hidden: () => children.map((c) => c.hidden) };
}

test("what doesn't fit on the line of skills waits behind its button, with the untrained ones", () => {
  const tight = row(100, [40, 40, 40, 40], { more: 3 });
  fitSkills(tight);
  assert.deepEqual([tight.hidden(), tight.rest.textContent], [[false, false, true, true], "+5"]);
  const filtered = row(100, [40, 40, 40, 40], { on: 3 });
  fitSkills(filtered);
  assert.deepEqual(filtered.hidden(), [false, true, true, false], "the one filtered by stays");
  const roomy = row(200, [40, 40]);
  fitSkills(roomy);
  assert.deepEqual([roomy.hidden(), roomy.rest.hidden], [[false, false], true]);
  fitSkills(tight);
  assert.equal(tight.rest.textContent, "+5", "again after a redraw that changed nothing");
  const open = row(100, [40, 40, 40, 40], { open: true });
  fitSkills(open);
  assert.ok(open.hidden().every((x) => !x));
  fitSkills({ element: { querySelector: () => null } });
  const watched = [];
  const watch = { disconnect: () => watched.push("off"), observe: () => watched.push("on") };
  fitSkills({ ...row(100, [40]), stripWatch: watch });
  assert.deepEqual(watched, ["off", "on"], "each redraw makes a new line to watch");
});

test("an action shows its cost, and the roll needed instead of the bonus when that is known", () => {
  const html = pane({ target: { name: "Ogre", dcs: { reflex: 17 } } });
  assert.match(html, /data-action="basicAction" data-slug="trip" data-statistic="athletics"[^>]*><span class="docker-chip-name">trip<\/span><span class="action-glyph docker-cost ">1<\/span><b><span class="docker-need"[^>]*data-odds="good">4\+<\/span><\/b>/);
  assert.match(pane({}, { skillPick: { fight: "move" } }), /data-slug="climb"[^>]*>.*?<b>\+13<\/b>/);
  assert.match(html, /data-slug="trip"[^>]*data-hint="athletics \+13[^"]*"/, "the bonus is in the hover card");
  assert.match(pane({}, { skillPick: { fight: "find" } }), /data-slug="recall-knowledge"(?![^>]*data-statistic)[^>]*>/);
});

test("attacks after the first show their penalty", () => {
  assert.match(pane({ economy: { budget: 3, spent: 1, attacks: 1 } }), /data-slug="trip"[^>]*><span class="docker-chip-name">trip<\/span><span[^>]*>1<\/span><span class="docker-map-tag"[^>]*>−5<\/span><b>\+8<\/b>/);
  assert.doesNotMatch(pane(), /docker-map-tag/);
});

test("one button for the rest, and one to put everything back once something was changed", () => {
  const move = { skillPick: { fight: "move" } };
  assert.match(pane({}, move), /data-action="allSkills"[^>]*>ShowMoreSkills \(2\)</);
  assert.match(pane({}, { ...move, allSkills: true }), /data-action="allSkills"[^>]*>ShowFewerSkills</);
  assert.doesNotMatch(pane({}, { skillPick: { fight: "hinder" } }), /allSkills/, "nothing more to this group");
  assert.match(pane(), /data-action="allSkills"[^>]*>ShowMoreSkills \(4\)</, "one for every group");
  assert.doesNotMatch(pane(), /skillsReset/);
  assert.doesNotMatch(pane({ moment: "explore" }, { skillPick: { calm: "move" } }), /allSkills/, "what takes minutes isn't held back then");
  const changed = pane({ moment: "explore", skillLayout: { hidden: ["trip"] } }, { allSkills: true, skillPick: { calm: "hinder" } });
  assert.match(changed, /data-action="skillsReset"/);
  assert.match(changed, /docker-chip[^"]*docker-hidden-act[^"]*" data-action="basicAction" data-slug="trip"/);
});

test("the A to Z setting reaches the tab", () => {
  const order = (html) => [...html.matchAll(/data-slug="(trip|grapple|feint)"/g)].map((m) => m[1]);
  assert.deepEqual(order(pane()), ["trip", "grapple", "feint"]);
  assert.deepEqual(order(pane({}, { skillsAz: true })), ["feint", "grapple", "trip"]);
});

test("every group, button and setting has its text, and the old layout is gone", () => {
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).PF2E_DOCKER;
  for (const key of ["hinder", "move", "hide", "find", "talk", "heal", "other"]) assert.ok(lang.Dock.SkillGroups[key], key);
  for (const key of ["ShowMoreSkills", "ShowFewerSkills", "SkillsReset", "ShowSkillStrip", "HideSkillStrip", "ShowRestSkills", "SkillOnly", "SkillAll", "SkillRoll", "HideAction", "ShowAction", "SkillActHint", "SkillSwap", "SkillSwapTitle", "SkillSwapNote", "SkillSwapStop"]) assert.ok(lang.Dock[key], key);
  for (const key of ["Name", "Hint", "standard", "az"]) assert.ok(lang.Settings.dockSkillOrder[key], key);
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /docker-skill-row|\.docker-chips/);
  assert.match(css, /\.docker-wrap \.docker-chip \{[^}]*justify-content: flex-start/, "a name without a number behind it isn't centred");
});

test("an action dragged to the bar is called by its name alone, and the slot keeps only what it needs", () => {
  const name = { textContent: "Trip" };
  const button = { dataset: { action: "basicAction", slug: "trip", statistic: "athletics", attack: "1", label: "Trip", detail: "action:trip", hint: "x" }, textContent: "Trip14+", firstChild: name, querySelector: (q) => (q.includes("action-glyph") ? { textContent: "1" } : null), closest: () => null };
  const slot = slotFromElement(button);
  assert.equal(slot.label, "Trip");
  assert.deepEqual(slot.dataset, { slug: "trip", statistic: "athletics", attack: "1" });
});

/* ---------- moving, hiding and the menu ---------- */

/** A stand-in for the dock: its listeners, and the actor that keeps the layout. */
function stand(layout = null) {
  const handlers = {};
  const saved = [];
  const actor = { isOwner: true, getFlag: () => layout, update: async (changes) => void saved.push(changes) };
  const element = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    querySelectorAll: () => [],
  };
  const dock = { element, actor, data: data({ skillLayout: layout }), ui: {}, render: async () => {}, scheduleRefresh() {} };
  attachSkills(dock);
  return { dock, handlers, saved };
}
const classes = () => ({ add() {}, remove() {}, toggle() {} });
const chip = (slug, group) => {
  const row = { dataset: { group }, classList: classes() };
  const self = { dataset: { slug, action: "basicAction" }, classList: classes() };
  self.closest = (q) => (q.includes("docker-skill-group") ? row : q.includes("docker-skill-act") ? self : null);
  return self;
};
const layoutOf = (changes) => JSON.parse(JSON.stringify(changes.flags["pf2e-docker"].skills, (key, value) => (key === "_replace" ? undefined : value)));

test("dropping an action on another puts it before that one, for this character", async () => {
  globalThis.game = { settings: { get: () => "standard" }, i18n: { localize: (k) => k } };
  globalThis.foundry.data = { operators: { ForcedReplacement: { create: (value) => value }, ForcedDeletion: class { deleted = true; } } };
  const { handlers, saved } = stand();
  let allowed = false;
  handlers.dragstart({ target: chip("climb", "move") });
  handlers.dragover({ target: chip("grapple", "hinder"), preventDefault: () => { allowed = true; } });
  assert.ok(allowed);
  await handlers.drop({ target: chip("grapple", "hinder"), preventDefault() {} });
  assert.deepEqual(layoutOf(saved[0]).places.hinder.slice(0, 3), ["trip", "climb", "grapple"]);
});

test("dragging something else over the tab, or an action off it, moves nothing", async () => {
  const { handlers, saved } = stand();
  const strike = { dataset: {}, closest: () => null };
  handlers.dragstart({ target: strike });
  handlers.dragover({ target: chip("grapple", "hinder"), preventDefault: () => assert.fail() });
  await handlers.drop({ target: chip("grapple", "hinder"), preventDefault() {} });
  handlers.dragstart({ target: chip("climb", "move") });
  await handlers.drop({ target: strike, preventDefault() {} });
  handlers.dragend({});
  await handlers.drop({ target: chip("grapple", "hinder"), preventDefault() {} });
  assert.deepEqual(saved, []);
});

test("the menu offers another skill, then ends with hiding the action, or showing it again", () => {
  const { dock } = stand();
  const items = skillMenu(dock, "climb");
  assert.deepEqual(items.map((i) => [i.value, i.label]), [["swap", "PF2E_DOCKER.Dock.SkillSwap"], ["hide", "PF2E_DOCKER.Dock.HideAction"]]);
  assert.equal(skillMenu(dock, "trip").length, 7);
  assert.equal(skillMenu(stand({ hidden: ["climb"] }).dock, "climb").at(-1).label, "PF2E_DOCKER.Dock.ShowAction");
});

test("Starfinder's computer and vehicle actions get a group of their own", async () => {
  const { skillGroups } = await import("../scripts/domain/skills.js");
  const view = skillGroups({ isNpc: false, perception: 5, skills: [{ slug: "computers", rank: 1, mod: 7, actions: [{ slug: "hack", name: "Hack", glyph: "A" }, { slug: "access-infosphere", name: "Access Infosphere", glyph: "" }] }] });
  const where = (slug) => view.groups.find((g) => g.actions?.some((a) => a.slug === slug))?.key;
  assert.equal(where("hack"), "tech");
  assert.equal(where("access-infosphere"), "find");
});

test("a skill given to an action rolls it first, shows its number and finds it under that skill", () => {
  const swapped = data({ skillLayout: { extra: { trip: ["nature"] } } });
  const trip = one(skillGroups(swapped), "trip");
  assert.equal(trip.statistic, "nature");
  assert.deepEqual(trip.statistics, ["nature", "athletics"]);
  assert.equal(trip.mod, "+8");
  assert.deepEqual(slugs(skillGroups(swapped, { skill: "nature" }), "hinder"), ["trip"]);
  assert.deepEqual(rollChoices("trip", swapped).map((c) => c.value), ["nature|0", "nature|-5", "nature|-10", "athletics|0", "athletics|-5", "athletics|-10"]);
});

test("giving and taking back a skill keeps the rest of the layout, and nothing left is null", () => {
  const given = toggleExtraSkill({ hidden: ["climb"] }, "feint", "athletics");
  assert.deepEqual(given, { hidden: ["climb"], extra: { feint: ["athletics"] } });
  assert.deepEqual(toggleExtraSkill(given, "feint", "athletics"), { hidden: ["climb"] });
  assert.equal(toggleExtraSkill(toggleExtraSkill(null, "feint", "nature"), "feint", "nature"), null);
  assert.deepEqual(toggleHidden({ extra: { feint: ["nature"] }, hidden: ["climb"] }, "climb"), { extra: { feint: ["nature"] }, hidden: [] });
});

test("the swap menu offers the skills an action lacks and takes back the ones it was given", () => {
  const { added, others } = skillSwapChoices("feint", data({ skillLayout: { extra: { feint: ["nature"] } } }));
  assert.deepEqual(added.map((s) => s.slug), ["nature"]);
  assert.deepEqual(others.map((s) => s.slug), ["acrobatics", "athletics", "thievery"]);
  assert.deepEqual(skillSwapChoices("recall-knowledge", data()), { added: [], others: [] });
});

test("an action given an untrained skill stays in its group instead of behind Show more", () => {
  const view = skillGroups(data({ skillLayout: { extra: { trip: ["thievery"] } } }));
  assert.ok(slugs(view, "hinder").includes("trip"));
  assert.equal(one(view, "trip").statistic, "thievery");
  assert.equal(one(view, "trip").untrained, false);
});

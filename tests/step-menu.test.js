// A planned step's menu: PF2e Combater's tools for it, with arrows for the spots it recommends.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { openStepMenu, stepMenuHtml, stepPick } = await import("../scripts/ui/step-menu.js");
const t = (key) => key;
const tool = (id, extra) => ({ id, icon: "fa-x", tooltip: `About ${id}`, text: "", needed: false, disabled: false, choices: null, ...extra });
const area = (position, detail = "3 enemies, 0 allies") => tool("choose-recommended-area", { text: `AOE ${position}/3`, choices: { position, total: 3, detail } });

test("spots to step through have an arrow on both sides, and say what they catch", () => {
  const html = stepMenuHtml([tool("open-draft-step"), area(2)], t);
  assert.match(html, /data-value="back:choose-recommended-area"[^>]*aria-label="Plan\.Back"[\s\S]*data-value="choose-recommended-area"[\s\S]*AOE 2\/3[\s\S]*3 enemies, 0 allies[\s\S]*data-value="next:choose-recommended-area"[^>]*aria-label="Plan\.Forward"/);
  assert.doesNotMatch(html, /(back|next):open-draft-step/);
  const single = stepMenuHtml([tool("choose-recommended-area", { text: "AOE 1/1", choices: { position: 1, total: 1, detail: "" } })], t);
  assert.doesNotMatch(single, /back:|next:/, "nothing to step to");
  assert.doesNotMatch(stepMenuHtml([tool("choose-recommended-area", { text: "AOE 1/3", choices: undefined })], t), /back:|next:/, "a Combater before 3.7.0 can't go back");
});

test("an arrow and the name between them keep the menu open; everything else closes it", () => {
  const tools = [tool("open-draft-step"), area(1)];
  assert.deepEqual(stepPick("back:choose-recommended-area", tools), { id: "choose-recommended-area", back: true, stays: true });
  assert.deepEqual(stepPick("next:choose-recommended-area", tools), { id: "choose-recommended-area", back: false, stays: true });
  assert.deepEqual(stepPick("choose-recommended-area", tools), { id: "choose-recommended-area", back: false, stays: true });
  assert.deepEqual(stepPick("open-draft-step", tools), { id: "open-draft-step", back: false, stays: false });
});

test("each arrow moves the spot, shows it on the map and updates the menu; closing clears the map", async () => {
  const log = [];
  let at = 3;
  const details = () => ({ steps: { s1: { title: "Breath Weapon", tools: [tool("open-draft-step"), area(at)] } } });
  const dock = { planDetails: null, hold: (id) => log.push(["map", id]) };
  let menu;
  const links = {
    details: async () => details(),
    use: async (id, name, event) => { log.push(["use", id, name, Boolean(event?.shiftKey)]); at += event?.shiftKey ? -1 : 1; },
    open: (_anchor, options) => { menu = options; return () => {}; },
  };
  await openStepMenu(dock, {}, "s1", t, links);
  assert.equal(menu.title, "Breath Weapon");
  assert.deepEqual(log, [["map", "s1"]], "on the map as soon as the menu opens");
  assert.equal(menu.stays("back:choose-recommended-area"), true);
  await menu.onPick("back:choose-recommended-area", {});
  assert.deepEqual(log.slice(1), [["use", "s1", "choose-recommended-area", true], ["map", "s1"]]);
  assert.match(menu.body(), /AOE 2\/3/);
  assert.equal(dock.planDetails.steps.s1.tools[1].choices.position, 2);
  menu.onClose();
  assert.deepEqual(log.at(-1), ["map", null]);
  await menu.onPick("open-draft-step", { shiftKey: true });
  assert.deepEqual(log.at(-1), ["use", "s1", "open-draft-step", true], "other tools get the click as it was");
});

test("the map never stays stuck on a step whose menu isn't open", async () => {
  const held = [];
  let menu;
  let finish;
  const dock = { planDetails: { steps: { s1: { title: "Stride", tools: [area(1)] } } }, hold: (id) => held.push(id) };
  const links = { details: async () => dock.planDetails, use: () => new Promise((resolve) => { finish = resolve; }), open: () => null };
  await openStepMenu(dock, {}, "s1", t, links);
  assert.deepEqual(held, [], "the second right-click only closed it");
  await openStepMenu(dock, {}, "s1", t, { ...links, open: (_anchor, options) => { menu = options; return () => {}; } });
  const pick = menu.onPick("next:choose-recommended-area", {});
  menu.onClose();
  finish();
  await pick;
  assert.deepEqual(held, ["s1", null], "closed while the spot was still being placed");
});

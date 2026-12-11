// A drawer closes once something in it was used, so the scene is free again.
import test from "node:test";
import assert from "node:assert/strict";
import { closing, closeAfter, CLOSES } from "../scripts/ui/drawer.js";

const dock = (tab = "spells") => ({ ui: { tab }, drawn: 0, render() { this.drawn++; } });
const inPane = { closest: (q) => (q === ".docker-pane" ? {} : null) };
const onBar = { closest: () => null };
const on = (closes = true) => { globalThis.game = { settings: { get: () => closes } }; };
const settle = () => new Promise((r) => { setTimeout(r, 0); });

test("a use from the drawer closes it, once it is done", async () => {
  on();
  const d = dock();
  let finish;
  closing(() => new Promise((r) => { finish = r; })).call(d, {}, inPane);
  await settle();
  assert.equal(d.ui.tab, "spells", "the roll window is still open");
  finish(undefined);
  await settle();
  assert.deepEqual([d.ui.tab, d.drawn], [null, 1]);
});

test("it stays open after a roll that was called off, a use from the bar, another tab, an error or with the setting off", async () => {
  on();
  const run = async (result, { target = inPane, during = () => {} } = {}) => {
    const d = dock();
    const use = closing(async () => { during(d); if (result instanceof Error) throw result; return result; }).call(d, {}, target);
    await use.catch(() => {});
    await settle();
    return d.ui.tab;
  };
  assert.equal(await run(null), "spells");
  assert.equal(await run({}, { target: onBar }), "spells");
  assert.equal(await run({}, { during: (d) => { d.ui.tab = "skills"; } }), "skills");
  assert.equal(await run(new Error("no")), "spells");
  on(false);
  assert.equal(await run({}), "spells");
});

test("a use picked from a menu closes the drawer it was opened from", async () => {
  on();
  const d = dock("actions");
  await closeAfter(d, Promise.resolve({}), null);
  assert.equal(d.ui.tab, "actions", "the menu came from elsewhere");
  await closeAfter(d, Promise.resolve({}), "actions");
  assert.equal(d.ui.tab, null);
});

test("getting ready, choosing and counting don't close it", () => {
  for (const action of ["auxiliary", "reload", "versatile", "carry", "invest", "strikeMore", "spellSlot", "rollToggle", "exploration"]) assert.equal(CLOSES.includes(action), false, action);
  for (const action of ["strike", "blast", "damage", "spell", "itemAction", "basicAction", "consumable", "skill", "macro"]) assert.ok(CLOSES.includes(action), action);
});

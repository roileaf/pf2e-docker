import assert from "node:assert/strict";
import { test } from "node:test";
import { openSidebar } from "../scripts/foundry/sidebar.js";

const fake = (expanded = false) => {
  const calls = [];
  return { calls, expanded, expand() { calls.push("expand"); this.expanded = true; }, changeTab(tab, group) { calls.push(`${group}:${tab}`); } };
};

test("on load, the sidebar opens on the chat when the player asked for it", () => {
  const sidebar = fake();
  assert.equal(openSidebar(sidebar, true), true);
  assert.deepEqual(sidebar.calls, ["expand", "primary:chat"]);
});

test("left alone when the setting is off, already open, or there is no sidebar", () => {
  const off = fake();
  assert.equal(openSidebar(off, false), false);
  assert.deepEqual(off.calls, []);
  const open = fake(true);
  assert.equal(openSidebar(open, true), false, "an open sidebar keeps the tab it is on");
  assert.deepEqual(open.calls, []);
  assert.equal(openSidebar(null, true), false);
});

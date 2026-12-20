import { test } from "node:test";
import assert from "node:assert/strict";
import { orderTabs, reorderedTabs, TABS } from "../scripts/ui/dock-view.js";

test("tabs follow the saved order; ones it doesn't name stay after their default neighbour", () => {
  const shown = ["strikes", "actions", "inventory", "skills", "exploration", "macros", "journals"];
  assert.deepEqual(orderTabs(shown, []), shown, "nothing saved: the default order");
  assert.deepEqual(orderTabs(shown, ["skills", "strikes"]), ["skills", "exploration", "macros", "journals", "strikes", "actions", "inventory"], "Exploration still follows Skills");
  assert.deepEqual(orderTabs(shown, ["journals", "nonsense", "strikes"]).slice(0, 2), ["journals", "strikes"], "unknown keys are ignored");
});

test("a drag moves the shown tabs and keeps the hidden ones where they were", () => {
  // Spells isn't shown (not a caster): Skills dragged to the front.
  const shown = ["skills", "strikes", "actions", "inventory", "exploration", "macros", "journals"];
  const saved = reorderedTabs([], shown);
  assert.deepEqual(saved, ["skills", "strikes", "spells", "actions", "inventory", "exploration", "macros", "journals"]);
  assert.equal(saved.length, TABS.length);
  assert.deepEqual(orderTabs(TABS.filter((key) => key !== "spells"), saved), shown, "it reads back as dragged");
  assert.deepEqual(orderTabs([...TABS], saved).slice(0, 3), ["skills", "strikes", "spells"], "a caster sees Spells where it was");
});

import test from "node:test";
import assert from "node:assert/strict";
import { adjustmentKey, allianceKey, dispositionFor, nextAdjustment, nextAlliance } from "../scripts/domain/sides.js";

test("a click steps enemy, neutral, ally and round again; shift-click goes back", () => {
  assert.equal(nextAlliance("opposition"), null);
  assert.equal(nextAlliance(null), "party");
  assert.equal(nextAlliance("party"), "opposition");
  assert.equal(nextAlliance("opposition", true), "party");
  assert.equal(nextAlliance(undefined), "party", "unset reads as neutral");
});

test("normal, elite, weak and round again", () => {
  assert.equal(nextAdjustment(null), "elite");
  assert.equal(nextAdjustment("elite"), "weak");
  assert.equal(nextAdjustment("weak"), null);
  assert.equal(nextAdjustment(null, true), "weak");
});

test("names and token dispositions for each side", () => {
  assert.deepEqual([allianceKey("party"), allianceKey(null), allianceKey("opposition")], ["party", "neutral", "opposition"]);
  assert.deepEqual([adjustmentKey(null), adjustmentKey("elite"), adjustmentKey("weak")], ["normal", "elite", "weak"]);
  assert.deepEqual([dispositionFor("party"), dispositionFor(null), dispositionFor("opposition")], [1, 0, -1]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { inlineCheck } from "../scripts/domain/inline-check.js";

test("an inline check with a number DC rolls against it, adjustment added", () => {
  assert.deepEqual(inlineCheck({ pf2Check: "perception", pf2Dc: "22" }), { slug: "perception", dc: 22 });
  assert.deepEqual(inlineCheck({ pf2Check: "athletics", pf2Dc: "20", pf2Adjustment: "-2" }), { slug: "athletics", dc: 18 });
});

test("a DC that isn't one number for the party rolls without one", () => {
  assert.deepEqual(inlineCheck({ pf2Check: "will" }), { slug: "will", dc: null });
  assert.deepEqual(inlineCheck({ pf2Check: "will", pf2Dc: "@self.level" }), { slug: "will", dc: null });
  assert.deepEqual(inlineCheck({ pf2Check: "reflex", pf2Dc: "" }), { slug: "reflex", dc: null });
});

test("flat checks and links without a check aren't party checks", () => {
  assert.equal(inlineCheck({ pf2Check: "flat", pf2Dc: "5" }), null);
  assert.equal(inlineCheck({}), null);
});

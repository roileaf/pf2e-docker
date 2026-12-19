import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { DEAD, conditionMenuHtml, conditionRows } = await import("../scripts/ui/condition-menu.js");
const t = (key) => key;
const types = { blinded: "Blinded", unconscious: "Unconscious", wounded: "Wounded" };

test("Dead, Foundry's status, sits among the conditions by name with its own skull", () => {
  const rows = conditionRows(types, [], { dead: { label: "Dead", img: "icons/svg/skull.svg", on: false } });
  assert.deepEqual(rows.map((r) => r.label), ["Blinded", "Dead", "Unconscious", "Wounded"]);
  const html = conditionMenuHtml(rows, t);
  assert.match(html, /data-value="raise:dead"[^>]*><img src="icons\/svg\/skull\.svg"/);
  assert.match(html, /<img src="systems\/pf2e\/icons\/conditions\/blinded\.webp"/, "the others keep the system's icons");
  assert.equal(DEAD, "dead");
});

test("a dead creature's row is on, and a click takes it off", () => {
  const html = conditionMenuHtml(conditionRows(types, [], { dead: { label: "Dead", img: "s.svg", on: true } }), t);
  assert.match(html, /docker-cond-row docker-on"><button type="button" class="docker-cond-name" data-value="lower:dead"/);
  assert.doesNotMatch(conditionMenuHtml(conditionRows(types, []), t), /:dead"/, "no status known, no row");
});

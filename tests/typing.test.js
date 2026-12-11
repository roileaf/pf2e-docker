// A number being typed survives the redraws that other people's actions cause.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { halfTyped, refocus, typedField } = await import("../scripts/ui/typing.js");
const { Party } = await import("../scripts/ui/party.js");

const field = (cls, { value = "14", typed = value, id } = {}) => ({ defaultValue: value, value: typed, dataset: id ? { id } : {}, matches: (selector) => selector.split(", ").includes(`.${cls}`) });
const root = (...fields) => ({ contains: (element) => fields.includes(element) });

test("only the dock's number boxes hold a redraw, and only with something new in them", () => {
  const shield = field("docker-shield-hp");
  assert.equal(typedField(root(shield), shield), shield);
  assert.equal(typedField(root(), shield), null, "a box somewhere else");
  const button = field("docker-go");
  assert.equal(typedField(root(button), button), null);
  assert.equal(halfTyped(shield), false);
  assert.equal(halfTyped(field("docker-shield-hp", { typed: "7" })), true);
  assert.equal(halfTyped(null), false);
});

test("a box with the focus keeps it: the next digit must not reach Foundry's keys", () => {
  const asked = [];
  const done = [];
  const fresh = { focus: () => done.push("focus"), select: () => done.push("select") };
  const page = { querySelector: (selector) => { asked.push(selector); return fresh; } };
  refocus(page, field("docker-shield-hp"));
  refocus(page, field("docker-qty-input", { id: "abc" }));
  assert.deepEqual(asked, [".docker-shield-hp", '.docker-qty-input[data-id="abc"]']);
  assert.deepEqual(done, ["focus", "select", "focus", "select"]);
  refocus({ querySelector: () => null }, field("docker-shield-hp"));
  refocus(page, null);
  assert.equal(asked.length, 2);
});

test("the party's DC box keeps its number and the focus", () => {
  const old = { value: "2" };
  const next = { value: "", focused: false, focus() { this.focused = true; } };
  const content = { box: old, querySelector() { return this.box; }, set innerHTML(_html) { this.box = next; } };
  globalThis.document = { activeElement: old };
  Party.prototype._replaceHTML.call(Object.create(Party.prototype), "", content);
  assert.deepEqual([next.value, next.focused], ["2", true]);
});

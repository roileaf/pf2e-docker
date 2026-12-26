// The party frames on one line: the name stays, whatever else there is to show.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { noteFits, partyHtml, rowConditions } = await import("../scripts/ui/party.js");

const conditions = (n) => ["Frightened 2", "Sickened 1", "Clumsy 2", "Wounded 1", "Prone"].slice(0, n).map((label) => ({ label, img: "c.webp" }));
const row = (extra, options) => partyHtml([{ id: "1", name: "Seoni", img: "s.webp", onScene: true, conditions: [], note: "", stats: null, health: { reveal: true, value: 30, max: 53, tone: "hurt", state: "hurt" }, ...extra }], (key) => key, { compact: true, ...options });
const shown = (html) => ({ icons: html.match(/<img src="c\.webp"/g)?.length ?? 0, note: /<small>Avoid Notice<\/small>/.test(html) });

test("one line has up to three conditions, or two and how many more, named on hover", () => {
  assert.deepEqual([0, 3, 4, 5].map((n) => { const { shown: some, more } = rowConditions(conditions(n), true); return [some.length, more.length]; }), [[0, 0], [3, 0], [2, 2], [2, 3]]);
  assert.match(row({ conditions: conditions(4) }), /docker-pm-more" data-tooltip="Clumsy 2, Wounded 1">\+2</);
  assert.deepEqual([4, 5].map((n) => rowConditions(conditions(n), false).shown.length), [4, 4], "taller rows keep four");
});

test("a note with no room beside the conditions goes to the tooltip instead of over the hit points", () => {
  const crowded = row({ conditions: conditions(4), note: "Avoid Notice" });
  assert.deepEqual(shown(crowded), { icons: 2, note: false });
  assert.match(crowded, /data-tooltip="[^"]*Avoid Notice/);
  assert.equal(shown(row({ note: "Avoid Notice" })).note, true, "nothing else on the line");
  assert.equal(shown(row({ conditions: conditions(4), note: "Avoid Notice" }, { compact: false })).note, true, "a line of its own");
  assert.equal(noteFits({ name: "Celdar Stoneplow", note: "Scout", marks: 1, hp: "63/63" }), true);
  assert.equal(noteFits({ name: "Celdar Stoneplow", note: "Avoid Notice", marks: 1, hp: "63/63" }), false);
});

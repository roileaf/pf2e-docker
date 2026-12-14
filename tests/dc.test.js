// The DC for a level, for the party's secret checks.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { DC_STEPS, levelDC, partyLevel } = await import("../scripts/domain/dc.js");
const { dcMenuHtml, partyHtml } = await import("../scripts/ui/party.js");

const tr = (key) => key;

test("the DC by level is the rulebook's, easier or harder by step", () => {
  assert.deepEqual([0, 1, 3, 5, 10, 20, 25].map((level) => levelDC(level)), [14, 15, 18, 20, 27, 40, 50]);
  assert.equal(levelDC(5, { step: "hard" }), 22);
  assert.equal(levelDC(5, { step: "incredibly-easy" }), 10);
  assert.deepEqual(DC_STEPS.map(([, change]) => change), [-10, -5, -2, 0, 2, 5, 10]);
});

test("without level in proficiency, the level comes off the DC again", () => {
  assert.equal(levelDC(5, { pwol: true }), 15);
  assert.equal(levelDC(20, { pwol: true, step: "hard" }), 22);
});

test("the party's level is its own, else its members' average", () => {
  assert.equal(partyLevel({ level: 7 }, [{ level: 3 }]), 7);
  assert.equal(partyLevel(null, [{ level: 4 }, { level: 5 }, { level: 5 }]), 5);
  assert.equal(partyLevel(null, []), null);
});

test("the menu lists every level with its DC, the party's marked, and the steps above", () => {
  const html = dcMenuHtml({ party: 5, step: "hard", names: { hard: "Hard" } }, tr);
  assert.equal(html.match(/data-value="level:/g).length, 26);
  assert.match(html, /class="docker-dc-level docker-on"[^>]*data-value="level:5"[\s\S]*?<b>22<\/b>/);
  assert.equal(html.match(/docker-dc-level docker-on/g).length, 1);
  assert.match(html, /data-value="step:hard" aria-pressed="true"[^>]*>\+2</);
  assert.match(html, /docker-dc-step-name">Hard</);
});

test("the harder steps wear the system's rarity colors; the rest stay plain", () => {
  const html = dcMenuHtml({ party: 5 }, tr);
  assert.match(html, /class="docker-rarity-uncommon" data-value="step:hard"/);
  assert.match(html, /class="docker-rarity-rare" data-value="step:very-hard"/);
  assert.match(html, /class="docker-rarity-unique" data-value="step:incredibly-hard"/);
  assert.equal(html.match(/docker-rarity-/g).length, 3);
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  for (const rarity of ["uncommon", "rare", "unique"]) assert.match(css, new RegExp(`docker-rarity-${rarity} \\{ --docker-rarity: var\\(--color-rarity-${rarity}, #`));
});

test("the GM's strip has the button beside the DC", () => {
  const html = partyHtml([], tr, { checks: true, hidden: true });
  assert.match(html, /docker-pc-dc[\s\S]*data-dc-menu[^>]*aria-label="LevelDC"/);
});
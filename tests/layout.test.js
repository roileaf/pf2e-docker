// PF2e shows the selected creature's effects in a column beside the sidebar; the clock must not cover it.
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
const { clearOfEffects } = await import("../scripts/ui/overlay.js");

test("the clock stays left of the effect icons, whether or not there are any", () => {
  // The column ends 320px from the window's edge and its icons are 48px wide. With nothing else in it, it has no width.
  assert.equal(clearOfEffects({ right: 1600, width: 0, height: 1000 }, 1000, 1920), 320 + 48 + 10);
});

test("a bigger interface has bigger effect icons", () => {
  assert.equal(clearOfEffects({ right: 1600, width: 0, height: 1500 }, 1000, 1920), 320 + 72 + 10);
});

test("without the column, or with a hidden one, there is still an answer", () => {
  assert.equal(clearOfEffects(null, 0, 1920), null);
  assert.equal(clearOfEffects({ right: 1600, width: 0, height: 0 }, 0, 1920), 378);
});

test("the clock and the ribbon beside it use that place", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /#pf2e-docker-clock \{[^}]*right: var\(--docker-clock-right/);
  assert.match(css, /#pf2e-docker-ribbon \{[^}]*--to: min\(var\(--docker-clock-right/);
});

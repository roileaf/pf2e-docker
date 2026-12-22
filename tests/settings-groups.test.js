// The settings page: every setting of this module is in one named group.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerSettings } from "../scripts/settings.js";
import { SETTING_GROUPS } from "../scripts/ui/settings-groups.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("every setting and menu on the page is in exactly one group, and nothing else is", () => {
  const registered = {};
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; } } };
  registerSettings();
  const shown = Object.keys(registered).filter((key) => registered[key].config);
  const menus = ["health-states", "secret-rolls"].map((file) => read(`../scripts/ui/${file}.js`).match(/registerMenu\(MODULE_ID, "(\w+)"/)[1]);
  assert.deepEqual(SETTING_GROUPS.flatMap(({ keys }) => keys).sort(), [...shown, ...menus].sort());
});

test("each group has a name, and the settings page is grouped", () => {
  const names = JSON.parse(read("../lang/en.json")).PF2E_DOCKER.SettingsGroup;
  assert.deepEqual(Object.keys(names), SETTING_GROUPS.map(({ id }) => id));
  assert.match(read("../scripts/main.js"), /Hooks\.on\("renderSettingsConfig", groupSettings\)/);
});

// How the initiative tracker looks, each person's choice: the picture, the background, whose turn it is, the GM's buttons.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { ribbonHtml, ribbonView, ribbonLook } = await import("../scripts/ui/ribbon.js");
const { registerSettings } = await import("../scripts/settings.js");
const tr = (key) => key;

const combat = () => {
  const turns = [
    { id: "a", name: "Kael", isOwner: true, initiative: 21, img: "kael-portrait.webp", token: { texture: { src: "kael-token.webp" } }, actor: { img: "kael-actor.webp", hasPlayerOwner: true, system: { attributes: { hp: { value: 50, max: 100 } } } } },
    { id: "b", name: "Ogre", isOwner: false, initiative: 12, token: { texture: { src: "ogre-token.webp" } }, actor: { img: "ogre-actor.webp", system: { attributes: { hp: { value: 30, max: 100 } } } } },
  ];
  return { started: true, round: 1, turns, combatant: turns[0] };
};

test("the picture: the token's, as before, or the creature's portrait", () => {
  assert.deepEqual(ribbonView(combat(), { isGM: true }).entries.map((e) => e.img), ["kael-token.webp", "ogre-token.webp"]);
  assert.deepEqual(ribbonView(combat(), { isGM: true }, { picture: "portrait" }).entries.map((e) => e.img), ["kael-actor.webp", "ogre-actor.webp"]);
});

test("the look as classes and a style on the tracker", () => {
  assert.deepEqual(ribbonLook({}), { cls: "", style: "" }, "the usual look adds nothing");
  assert.deepEqual(ribbonLook({ current: "highlight", controls: "row", opacity: 100 }), { cls: "", style: "" });
  assert.equal(ribbonLook({ current: "larger" }).cls, " docker-rb-big docker-rb-plain");
  assert.equal(ribbonLook({ current: "both" }).cls, " docker-rb-big");
  assert.equal(ribbonLook({ controls: "column" }).cls, " docker-rb-ctl-column");
  assert.equal(ribbonLook({ opacity: 40 }).style, ' style="--docker-rb-fill: 40%"');
  assert.equal(ribbonLook({ opacity: 0 }).cls, " docker-rb-clear", "with no background, names get a shadow");
  assert.equal(ribbonLook({ opacity: "x" }).style, "", "nonsense is the usual");
  const html = ribbonHtml(ribbonView(combat(), { isGM: true }), tr, { look: { current: "both", controls: "column", opacity: 50 } });
  assert.match(html, /^<div class="docker-ribbon docker-rb-big docker-rb-ctl-column" style="--docker-rb-fill: 50%">/);
});

test("four settings of one's own, the usual look by default, and each redraws the tracker", () => {
  const registered = {};
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; }, get: () => null } };
  registerSettings();
  const pick = (key) => [registered[key].scope, registered[key].default];
  assert.deepEqual(pick("ribbonPicture"), ["client", "token"]);
  assert.deepEqual(Object.keys(registered.ribbonPicture.choices), ["token", "portrait"]);
  assert.deepEqual(pick("ribbonOpacity"), ["client", 100]);
  assert.deepEqual(registered.ribbonOpacity.range, { min: 0, max: 100, step: 5 });
  assert.deepEqual(pick("ribbonCurrent"), ["client", "highlight"]);
  assert.deepEqual(Object.keys(registered.ribbonCurrent.choices), ["highlight", "larger", "both"]);
  assert.deepEqual(pick("ribbonControls"), ["client", "row"]);
  assert.deepEqual(Object.keys(registered.ribbonControls.choices), ["row", "column"]);
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).PF2E_DOCKER.Settings;
  for (const key of ["ribbonPicture", "ribbonOpacity", "ribbonCurrent", "ribbonControls"]) {
    assert.equal(typeof lang[key].Name, "string", key);
    for (const choice of Object.keys(registered[key].choices ?? {})) assert.equal(typeof lang[key][choice], "string", `${key}.${choice}`);
  }
  const main = readFileSync(new URL("../scripts/main.js", import.meta.url), "utf8");
  for (const key of ["ribbonPicture", "ribbonOpacity", "ribbonCurrent", "ribbonControls"]) assert.match(main, new RegExp(`${key}: "ribbon"`));
});

test("the GM's switch for players moving outside their turn: the mode on show, a hover, none for players", () => {
  const view = ribbonView(combat(), { isGM: true });
  for (const [mode, icon] of [["off", "person-walking"], ["warn", "triangle-exclamation"], ["block", "lock"]]) {
    const html = ribbonHtml(view, tr, { moveLock: { mode, hint: `now ${mode}` } });
    assert.match(html, new RegExp(`class="docker-rb-movelock docker-movelock-${mode}" data-action="moveLock" data-tooltip="now ${mode}"`));
    assert.match(html, new RegExp(`fa-${icon}"`));
    assert.doesNotMatch(html, /title=/);
  }
  assert.match(ribbonHtml(ribbonView({ ...combat(), started: false }, { isGM: true }), tr, { moveLock: { mode: "warn", hint: "x" } }), /data-action="moveLock"/, "also before the encounter starts");
  assert.doesNotMatch(ribbonHtml(ribbonView(combat(), { isGM: false }), tr, {}), /moveLock/);
  const registered = {};
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; }, get: () => null } };
  registerSettings();
  assert.deepEqual([registered.combatMoveLock.scope, registered.combatMoveLock.default, Object.keys(registered.combatMoveLock.choices)], ["world", "off", ["off", "warn", "block"]]);
  const main = readFileSync(new URL("../scripts/main.js", import.meta.url), "utf8");
  assert.match(main, /combatMoveLock: "ribbon"/, "the switch redraws the tracker");
});

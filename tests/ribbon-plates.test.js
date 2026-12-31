// The portrait plates look of the initiative tracker: the picture fills a card with HP as a bar along its bottom, and
// an hourglass marks who something ends for this round, only to those who run it. Combater's action glyphs stay clickable.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { ribbonHtml, ribbonView, ribbonLook, endingNow } = await import("../scripts/ui/ribbon.js");
const { registerSettings } = await import("../scripts/settings.js");
const tr = (key, data) => (data ? `${key}(${Object.values(data).join(",")})` : key);

const combat = () => {
  const turns = [
    { id: "a", name: "Kael", isOwner: true, initiative: 21, token: { texture: { src: "kael.webp" } }, actor: { hasPlayerOwner: true, system: { attributes: { hp: { value: 50, max: 100 } } } } },
    { id: "b", name: "Ogre", isOwner: false, initiative: 12, token: { texture: { src: "ogre.webp" } }, actor: { system: { attributes: { hp: { value: 30, max: 100 } } } } },
    { id: "c", name: "Mira", isOwner: false, initiative: 8, token: { texture: { src: "mira.webp" } }, actor: { hasPlayerOwner: true, system: { attributes: { hp: { value: 40, max: 40 } } } } },
  ];
  return { started: true, round: 2, turns, combatant: turns[1] };
};
const endingsOf = (c) => (c.id === "b" ? ["Bless"] : []);
const plates = (options = {}) => ribbonHtml(ribbonView(combat(), { isGM: true }, { endingsOf }), tr, { look: { style: "plates" }, ...options });

test("what ends this round is marked only for those who run the creature, and only in a fight under way", () => {
  const of = (user, change = {}) => ribbonView({ ...combat(), ...change }, user, { endingsOf: () => ["Bless"] }).entries.map((e) => [e.id, e.endings.length]);
  assert.deepEqual(of({ isGM: true }), [["b", 1], ["c", 1], ["a", 1]]);
  assert.deepEqual(of({ isGM: false }), [["b", 0], ["c", 0], ["a", 1]], "a player doesn't see the GM's monster's");
  assert.deepEqual(of({ isGM: true }, { started: false }).map(([, n]) => n), [0, 0, 0]);
});

test("plates: the picture fills each, name and HP at its foot, HP as a bar along its bottom", () => {
  assert.equal(ribbonLook({ style: "plates" }).cls, " docker-rb-plates");
  assert.equal(ribbonLook({ style: "strip" }).cls, "");
  const html = plates();
  assert.match(html, /^<div class="docker-ribbon docker-rb-plates">/);
  assert.match(html, /data-combatant="c"[^>]*>\s*<span class="docker-rb-art"><img src="mira.webp" alt=""><b class="docker-rb-init">8<\/b><\/span>/);
  assert.doesNotMatch(html, /docker-face/, "no round portrait");
  assert.match(html, /<span class="docker-rb-foot"><b class="docker-rb-name"><span>Mira/);
  assert.match(html, /<span class="docker-rb-hp docker-tone-good" style="width: 100%"><\/span>/, "Mira at full HP");
  assert.match(html, /<span class="docker-rb-hp docker-tone-bad" style="width: 30%"><\/span>/, "the Ogre at 30%");
});

test("an hourglass on the plate something ends for, nothing over the picture; Combater's own glyphs, not a copy, give the actions", () => {
  const html = plates();
  assert.doesNotMatch(html, /docker-rb-pips/);
  // Combater fills .combatant-controls with its clickable action glyphs: at the foot, in the flow, as in the strip.
  assert.match(html, /<span class="docker-rb-foot">[^]*?<span class="combatant-controls docker-rb-ext"><\/span><\/span><span class="docker-rb-hp/);
  assert.equal(html.match(/docker-rb-soon/g).length, 1);
  assert.match(html, /docker-rb-soon[^>]*aria-label="EndsSoon\(Bless\)"/);
});

test("the strip keeps its round portraits, none of the plates' parts", () => {
  const strip = ribbonHtml(ribbonView(combat(), { isGM: true }, { endingsOf }), tr, { look: { style: "strip" } });
  assert.match(strip, /docker-face/);
  assert.doesNotMatch(strip, /docker-rb-art|docker-rb-hp/);
});

test("what ends this round: its last six seconds; nothing longer or without an end", () => {
  assert.deepEqual(endingNow([{ label: "Stance", remaining: null }, { label: "Bless", remaining: 48 }, { label: "Shield", remaining: 6 }, { label: "Heroism", remaining: 600 }]), ["Shield"]);
  assert.deepEqual(endingNow([]), []);
});

test("plates are the default look, a setting of one's own that redraws the tracker", () => {
  const registered = {};
  globalThis.game = { settings: { register: (_m, key, config) => { registered[key] = config; }, get: () => null } };
  registerSettings();
  assert.equal(registered.ribbonStyle.scope, "client");
  assert.equal(registered.ribbonStyle.default, "plates");
  assert.deepEqual(Object.keys(registered.ribbonStyle.choices), ["plates", "strip", "refined", "track", "banners", "spotlight", "carousel"]);
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).PF2E_DOCKER;
  for (const choice of ["Name", "Hint", "plates", "strip", "refined", "track", "banners", "spotlight", "carousel"]) assert.equal(typeof lang.Settings.ribbonStyle[choice], "string", choice);
  for (const key of ["LeftCard", "LeftLong", "ThisRound", "EndsSoon"]) assert.ok(lang.Ribbon[key], key);
  assert.match(readFileSync(new URL("../scripts/main.js", import.meta.url), "utf8"), /ribbonStyle: "ribbon"/);
});

test("the plates' look: cards that crop the picture, the one acting now taller in gold, rising on a new turn", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-rb-plates \.docker-rb \{[^}]*height: 96px;[^}]*overflow: hidden/);
  assert.match(css, /\.docker-rb-art img \{[^}]*object-fit: cover/);
  // Gold whatever the theme, not the theme's highlight (blue in some).
  assert.match(css, /\.docker-rb-plates \.docker-rb\.docker-rb-current \{ --plate-edge: #e6c27a;[^}]*height: 116px;/);
  assert.doesNotMatch(css, /docker-rb-plates[^{]*combater-tracker-pips \{ display: none/, "Combater's glyphs are not hidden on plates");
  assert.match(css, /\.docker-rb-art \{ position: absolute; z-index: -1;/, "the picture behind, so the foot and its badges stay in the flow");
  assert.match(css, /\.docker-ribbon:not\(\.docker-rb-banners\) \.docker-rb\.docker-rb-arrive \{ animation: docker-arrive/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.docker-ribbon \.docker-rb\.docker-rb-arrive \{ animation: none/);
});

test("a plate's name is never cut, and has room under the hourglass", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-rb-foot \.docker-rb-name > span \{ display: inline;/);
  assert.doesNotMatch(css, /\.docker-rb-foot \.docker-rb-name > span \{[^}]*line-clamp/);
});

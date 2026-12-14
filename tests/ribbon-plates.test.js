// The portrait plates look of the initiative tracker: the picture fills a card with HP as a bar along its bottom, and
// the one acting now shows what runs out soonest, only to those who run it. Combater's action glyphs stay clickable.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { ribbonHtml, ribbonView, ribbonLook, soonestEndings } = await import("../scripts/ui/ribbon.js");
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
const endingsOf = () => [{ label: "Bless", img: "bless.webp", n: 2, unit: "Round", last: false }];
const plates = (options = {}) => ribbonHtml(ribbonView(combat(), { isGM: true }, { endingsOf }), tr, { look: { style: "plates" }, ...options });

test("endings only for the creature acting now, and only for those who run it", () => {
  const gm = ribbonView(combat(), { isGM: true }, { endingsOf }).entries;
  assert.equal(gm[0].endings.length, 1);
  assert.deepEqual(gm[1].endings, [], "not for the ones still to come");
  const player = ribbonView(combat(), { isGM: false }, { endingsOf }).entries;
  assert.deepEqual(player[0].endings, [], "a player doesn't see the GM's monster's");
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

test("the plate acting now carries what runs out soonest; Combater's own glyphs, not a copy, give the actions", () => {
  const html = plates();
  assert.doesNotMatch(html, /docker-rb-pips/);
  // Combater fills .combatant-controls with its clickable action glyphs: at the foot, in the flow, as in the strip.
  assert.match(html, /<span class="docker-rb-foot">[^]*?<span class="combatant-controls docker-rb-ext"><\/span><\/span><span class="docker-rb-hp/);
  assert.match(html, /docker-rb-end"[^>]*data-tooltip="Bless: LeftLong.Round\(2\)"><img src="bless.webp" alt=""><b>Left.Round\(2\)<\/b>/);
});

test("the strip keeps its round portraits, none of the plates' parts", () => {
  const strip = ribbonHtml(ribbonView(combat(), { isGM: true }, { endingsOf }), tr, { look: { style: "strip" } });
  assert.match(strip, /docker-face/);
  assert.doesNotMatch(strip, /docker-rb-art|docker-rb-hp|docker-rb-ends/);
});

test("what runs out soonest: the nearest two, in rounds in a fight; nothing that has no end", () => {
  const list = [
    { label: "Stance", img: "s.webp", remaining: null },
    { label: "Bless", img: "b.webp", remaining: 48 },
    { label: "Frightened", img: "f.webp", remaining: 6 },
    { label: "Heroism", img: "h.webp", remaining: 600 },
  ];
  assert.deepEqual(soonestEndings(list), [
    { label: "Frightened", img: "f.webp", n: 1, unit: "Round", last: true },
    { label: "Bless", img: "b.webp", n: 8, unit: "Round", last: false },
  ]);
  assert.deepEqual(soonestEndings([]), []);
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
  for (const key of ["Left", "LeftLong"]) assert.ok(lang.Ribbon[key], key);
  assert.match(readFileSync(new URL("../scripts/main.js", import.meta.url), "utf8"), /ribbonStyle: "ribbon"/);
});

test("the plates' look: cards that crop the picture, the one acting now taller in gold, rising on a new turn", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-rb-plates \.docker-rb \{[^}]*height: 88px;[^}]*overflow: hidden/);
  assert.match(css, /\.docker-rb-art img \{[^}]*object-fit: cover/);
  // Gold whatever the theme, not the theme's highlight (blue in some).
  assert.match(css, /\.docker-rb-plates \.docker-rb\.docker-rb-current \{ --plate-edge: #e6c27a;[^}]*height: 116px;/);
  assert.doesNotMatch(css, /docker-rb-plates[^{]*combater-tracker-pips \{ display: none/, "Combater's glyphs are not hidden on plates");
  assert.match(css, /\.docker-rb-art \{ position: absolute; z-index: -1;/, "the picture behind, so the foot and its badges stay in the flow");
  assert.match(css, /\.docker-ribbon:not\(\.docker-rb-banners\) \.docker-rb\.docker-rb-arrive \{ animation: docker-arrive/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.docker-ribbon \.docker-rb\.docker-rb-arrive \{ animation: none/);
});

// The tracker's other looks, each person's choice beside portrait plates and the strip: the refined strip, the track,
// banners and the spotlight. Every look keeps the same rows, so dragging, menus and other modules' badges still work.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { ribbonHtml, ribbonView, ribbonLook, sideRuns, RIBBON_STYLES } = await import("../scripts/ui/ribbon.js");
const tr = (key, data) => (data ? `${key}(${Object.values(data).join(",")})` : key);
const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");

const pc = (id, initiative) => ({ id, name: id, isOwner: true, initiative, token: { texture: { src: `${id}.webp` } }, actor: { hasPlayerOwner: true, alliance: "party", system: { attributes: { hp: { value: 30, max: 40 } } } } });
const npc = (id, initiative) => ({ id, name: id, isOwner: false, initiative, token: { texture: { src: `${id}.webp` } }, actor: { alliance: "opposition", system: { attributes: { hp: { value: 30, max: 40 } } } } });
// Acting now: Ed. Then Silva and Flint (party), the round line, the Nabasu and two Ghouls, then Rootfall.
const combat = () => {
  const turns = [npc("Nabasu", 30), npc("Ghoul", 28), npc("Ghoul2", 26), pc("Rootfall", 25), pc("Ed", 22), pc("Silva", 20), pc("Flint", 18)];
  return { started: true, round: 2, turns, combatant: turns[4] };
};
const endingsOf = () => [{ label: "Bless", img: "bless.webp", n: 2, unit: "Round", last: false }];
const html = (style) => ribbonHtml(ribbonView(combat(), { isGM: true }, { endingsOf }), tr, { look: { style } });
const row = (markup, id) => markup.match(new RegExp(`<li class="docker-rb [^"]*" data-combatant="${id}"[^]*?</li>`))[0];

test("six looks, each a class of its own; the strip adds none, and anything else is the strip", () => {
  assert.deepEqual(RIBBON_STYLES, ["plates", "strip", "refined", "track", "banners", "spotlight", "carousel"]);
  for (const style of ["plates", "refined", "track", "banners", "spotlight", "carousel"]) assert.equal(ribbonLook({ style }).cls, ` docker-rb-${style}`);
  assert.equal(ribbonLook({ style: "strip" }).cls, "");
  assert.equal(ribbonLook({ style: "nonsense" }).cls, "");
  assert.doesNotMatch(html("nonsense"), /docker-rb-art|docker-rb-info|--docker-rank/);
});

test("every look keeps one row per creature, with its id and the slot other modules fill", () => {
  for (const style of RIBBON_STYLES) {
    const markup = html(style);
    assert.equal(markup.match(/data-combatant-id="/g).length, 7, style);
    assert.equal(markup.match(/class="combatant-controls docker-rb-ext"/g).length, 7, style);
    assert.equal(markup.match(/class="docker-rb-wrap"/g).length, 1, `${style}: the round line`);
  }
});

test("runs of one side: broken by a change of side, the round line and the creature acting now", () => {
  const view = ribbonView(combat(), { isGM: true });
  assert.deepEqual(view.entries.map((e) => e.id), ["Ed", "Silva", "Flint", "Nabasu", "Ghoul", "Ghoul2", "Rootfall"]);
  assert.deepEqual(sideRuns(view.entries), [null, "start", "end", "start", "mid", "end", null]);
  const markup = html("refined");
  assert.match(row(markup, "Silva"), /docker-rb-run-start/);
  assert.match(row(markup, "Ghoul"), /docker-rb-run-mid/);
  assert.doesNotMatch(row(markup, "Rootfall"), /docker-rb-run-/);
});

test("refined strip and spotlight lay the turn acting now out sideways, with what is ending and the badges' slot", () => {
  for (const style of ["refined", "spotlight"]) {
    const ed = row(html(style), "Ed");
    assert.match(ed, /<span class="docker-face">[^]*<span class="docker-rb-info"><b class="docker-rb-name">[^]*docker-rb-ends[^]*<span class="combatant-controls docker-rb-ext"><\/span><\/span><\/li>$/, style);
  }
  assert.match(row(html("spotlight"), "Ed"), /<span class="docker-rb-meter"><span class="docker-rb-hp/, "the spotlight's card has an HP bar on a track");
  assert.doesNotMatch(row(html("spotlight"), "Silva"), /docker-rb-name/, "the queue is pictures; the name is in the tooltip");
  assert.match(row(html("spotlight"), "Silva"), /data-tooltip/);
});

test("the track dims the turns of the next round; banners carry how soon each acts", () => {
  const track = html("track");
  assert.doesNotMatch(row(track, "Flint"), /docker-rb-later/);
  assert.match(row(track, "Nabasu"), /docker-rb-later/);
  const banners = html("banners");
  assert.match(row(banners, "Ed"), /style="--docker-rank: 0"/);
  assert.match(row(banners, "Rootfall"), /style="--docker-rank: 6"/);
  assert.doesNotMatch(html("track"), /--docker-rank/);
});

test("what is ending shows on the turn acting now in every look but the strip", () => {
  for (const style of ["plates", "refined", "track", "banners", "spotlight", "carousel"]) assert.equal(html(style).match(/docker-rb-ends/g).length, 1, style);
  assert.doesNotMatch(html("strip"), /docker-rb-ends/);
});

test("their looks: gold for the turn acting now in every theme, the track's line, banners shorter by rank", () => {
  for (const style of ["refined", "banners", "spotlight"]) assert.match(css, new RegExp(`\\.docker-rb-${style} \\.docker-rb\\.docker-rb-current \\{[^}]*#e6c27a`), style);
  assert.match(css, /\.docker-rb-track \.docker-rb::before \{[^}]*background: #e6c27a/);
  assert.match(css, /\.docker-rb-track \.docker-rb\.docker-rb-later::before \{ background: var\(--docker-line-hi\)/);
  assert.match(css, /\.docker-rb-banners \.docker-rb \{[^}]*padding: 4px 3px calc\(14px \+ max\(0px, \(6 - var\(--docker-rank, 0\)\) \* 7px\)\)/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.docker-rb-banners \.docker-rb\.docker-rb-arrive \{ animation: none/);
  assert.match(css, /\.docker-rb-spotlight \.docker-rb\.docker-rb-current \{[^}]*width: 248px;/, "a card of its own size, not stretched");
  assert.match(css, /\.docker-rb-meter \{[^}]*background:/, "the HP bar on a track");
});

test("carousel: a framed picture with its initiative, the name on a label, HP on a track, all one size", () => {
  const markup = html("carousel");
  const ed = row(markup, "Ed");
  // Combater's action glyphs go on the portrait.
  assert.match(ed, /<span class="docker-rb-art"><img src="Ed\.webp" alt=""><b class="docker-rb-init">22<\/b><span class="combatant-controls docker-rb-ext"><\/span><\/span>/);
  assert.match(css, /\.docker-rb-carousel \.docker-rb-art \.combater-tracker-pips \{ position: absolute;/);
  assert.match(ed, /<span class="docker-rb-label"><b class="docker-rb-name">/);
  assert.match(ed, /<span class="docker-rb-meter"><span class="docker-rb-hp/);
  assert.doesNotMatch(markup, /--docker-rank/, "no one sits further back");
  assert.doesNotMatch(markup, /docker-face/);
  assert.doesNotMatch(css, /docker-rb-carousel[^{]*\{[^}]*(scale:|--depth)/, "the cards don't shrink");
  assert.match(css, /\.docker-rb-carousel \.docker-rb\.docker-rb-current \{ --edge: #e6c27a; --art: 100px; width: 90px;/);
  assert.match(css, /\.docker-rb-carousel \.docker-rb \{[^}]*border: 2px solid var\(--edge\)/, "the frame holds the name and the HP too");
  assert.match(css, /\.docker-rb-carousel \.docker-rb-meter \{[^}]*justify-self: stretch/, "or the empty bar shrinks to nothing");
});

test("every look keeps its background; the background setting decides how solid, and at 0 the round and buttons get plates", () => {
  for (const style of RIBBON_STYLES) assert.doesNotMatch(css, new RegExp(`\\.docker-ribbon\\.docker-rb-${style} \\{[^}]*background: none`), style);
  for (const style of ["plates", "track", "banners", "carousel", "refined", "spotlight"]) assert.match(css, new RegExp(`\\.docker-rb-clear(\\.docker-rb-${style}|:is\\([^)]*\\.docker-rb-${style}[,)][^)]*\\)?) :is\\(\\.docker-rb-round, \\.docker-rb-controls\\)[^{]*\\{[^}]*background: var\\(--docker-panel\\)`), style);
  assert.equal(ribbonLook({ style: "plates", opacity: 0 }).cls, " docker-rb-plates docker-rb-clear");
});

test("carousel before the fight: the d20 in the initiative's corner, no \"To roll\" under each card", () => {
  const unrolled = { started: false, round: 0, turns: ["a", "b", "c"].map((id) => ({ ...pc(id, null) })), combatant: null };
  const markup = ribbonHtml(ribbonView(unrolled, { isGM: true }), tr, { look: { style: "carousel" } });
  assert.doesNotMatch(markup, /docker-rb-init/);
  assert.equal(markup.match(/docker-rb-roll/g).length, 3);
  assert.match(css, /\.docker-rb-carousel button\.docker-rb-roll \{[^}]*top: 3px; left: 3px;/);
  assert.match(css, /\.docker-rb-carousel \.docker-rb:has\(\.docker-rb-roll\) \.docker-rb-note \{ display: none; \}/);
});

test("what is ending is named in a tooltip escaped as Foundry's tooltips need (twice: they render HTML)", () => {
  const endings = () => [{ label: "<img src=x onerror=alert(1)>", img: "x.webp", n: 1, unit: "Round", last: false }];
  const markup = ribbonHtml(ribbonView(combat(), { isGM: true }, { endingsOf: endings }), tr, { look: { style: "plates" } });
  assert.doesNotMatch(markup, /<img src=x/);
  assert.match(markup, /data-tooltip="&amp;lt;img src=x/);
});

test("crowded track, carousel corners, drag feedback, the arrive flash carried over", () => {
  assert.match(css, /\.docker-rb-track\.docker-rb-many \.docker-rb \{ width: 56px; \}/);
  assert.match(css, /\.docker-rb-carousel \.docker-rb \.docker-rb-conds \{ top: 24px; \}/);
  assert.match(css, /:is\(\.docker-rb-plates, \.docker-rb-track, \.docker-rb-carousel\) \.docker-rb\.docker-rb-lifted \{ outline: 2px dashed/);
  assert.match(css, /docker-arrive 0\.7s ease-out calc\(0\.15s - var\(--docker-elapsed, 0s\)\)/);
});

test("carousel: the round and the buttons are centred on the cards, so a column of buttons lines up too", () => {
  assert.match(css, /\.docker-rb-carousel :is\(\.docker-rb-round, \.docker-rb-controls\), \.docker-ribbon\.docker-rb-carousel button\.docker-rb-rest \{ align-self: center; \}/);
  assert.doesNotMatch(css, /docker-rb-carousel[^{]*docker-rb-controls[^{]*\{[^}]*margin-top: 22px/);
});

test("plates show the initiative in the picture's corner too, with conditions and intel below it", () => {
  const ed = row(html("plates"), "Ed");
  assert.match(ed, /<span class="docker-rb-art"><img src="Ed\.webp" alt=""><b class="docker-rb-init">22<\/b><\/span>/);
  assert.match(css, /\.docker-rb-plates \.docker-rb \.docker-rb-conds \{ top: 24px; \}/);
  assert.match(css, /\.docker-ribbon\.docker-rb-plates \.docker-rb :is\(\.pf2e-combater-combatant-intel, \.pf2e-combater-combatant-intel-gm\) \{ top: 24px;/);
  assert.doesNotMatch(row(html("strip"), "Ed"), /docker-rb-init/, "the strip as it was");
});

test("a neutral creature (PF2e's null alliance) is neither ally nor enemy on the tracker", () => {
  const moo = { ...npc("Moo", 18), actor: { alliance: null, system: { attributes: { hp: { value: 72, max: 72 } } } } };
  const unset = { ...npc("Old", 17), actor: { system: { attributes: { hp: { value: 5, max: 5 } } } } };
  const turns = [moo, unset];
  const view = ribbonView({ started: true, round: 1, turns, combatant: turns[0] }, { isGM: true }, { endingsOf });
  assert.deepEqual(view.entries.map((e) => e.alliance), ["neutral", "opposition"]);
  assert.match(ribbonHtml(view, tr), /docker-rb-neutral/);
});

test("with no background the tracker's gaps let the mouse through to the map, its pieces don't", () => {
  assert.match(css, /\.docker-ribbon\.docker-rb-clear:not\(\.docker-rb-sorting\) \{ pointer-events: none; \}/);
  const pieces = css.match(/\.docker-rb-clear :is\(([^)]*)\) \{ pointer-events: auto; \}/)?.[1].split(", ");
  assert.deepEqual(pieces, [".docker-rb", ".docker-rb-round", ".docker-rb-controls", ".docker-rb-rest", ".docker-rb-wrap"]);
});

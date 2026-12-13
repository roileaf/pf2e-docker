// RP Frame's talking queue in the dock: who speaks, your place, and its buttons on the strip and the bar.
import test from "node:test";
import assert from "node:assert/strict";
import { rpScene, rpView } from "../scripts/foundry/rp-frame.js";
import { dockHtml, emptyDockHtml } from "../scripts/ui/dock-view.js";
import { slotFace } from "../scripts/domain/bar.js";
import { DRAGGABLE } from "../scripts/ui/hotbar.js";
import { readFileSync } from "node:fs";

const user = (id, name, img = `${id}.webp`) => ({ id, name: `${id}-player`, character: { name, img } });
const users = new Map([["gm", { id: "gm", name: "GM", isGM: true }], ["kael", user("kael", "Kael Stormborn")], ["mira", user("mira", "Mira")], ["brann", user("brann", "Brann")], ["sun", user("sun", "Sun")]]);
const scene = (over = {}) => ({ version: 1, active: true, participants: ["mira", "kael", "brann", "sun"], urgent: ["brann"], hold: ["sun"], speaker: "mira", since: 1000, ...over });
const view = (userId, state = scene(), isGM = false) => rpView(state, { users, userId, isGM });

test("a player waiting sees the speaker and their place, urgent players first", () => {
  const v = view("kael");
  assert.equal(v.me, "waiting");
  assert.equal(v.speaker.name, "Mira");
  assert.equal(v.speaker.img, "mira.webp");
  assert.deepEqual(v.queue.map((q) => [q.id, q.place, q.urgent, q.hold]), [["brann", 1, true, false], ["kael", 2, false, false], ["sun", 3, false, true]]);
  assert.equal(v.place, 2);
});

test("the speaker sees who is next", () => {
  const v = view("mira");
  assert.equal(v.me, "speaking");
  assert.equal(v.next, "Brann");
  assert.equal(v.place, null);
});

test("no scene and nobody asking: idle, so only Join works; no RP Frame: nothing", () => {
  const idle = view("kael", scene({ active: false, participants: [], urgent: [], hold: [], speaker: null }));
  assert.equal(idle.idle, true);
  assert.equal(idle.me, "out");
  assert.equal(rpView(null, { users, userId: "kael" }), null);
  assert.doesNotMatch(dockHtml(dock(idle), { tab: null }), /docker-rp/);
  const face = (action) => slotFace({ action, dataset: {}, now: {} }, { rp: idle }, (k) => k);
  assert.ok(!face("rpJoin").dim);
});

test("before the GM starts it, the scene is a request", () => {
  const v = view("kael", scene({ active: false, speaker: null, urgent: [], hold: [] }));
  assert.equal(v.active, false);
  assert.equal(v.me, "waiting");
  assert.equal(view("gm", scene({ active: false, speaker: null }), true).asking, 4);
});

test("RP Frame off, or the dock told to leave it out: no scene", () => {
  const api = { getState: () => scene() };
  const settings = { rpFrameEnabled: true, rpFrameShow: true };
  const module = { active: true, api };
  globalThis.game = { modules: { get: (id) => (id === "rp-frame" ? module : null) }, settings: { get: (_m, key) => settings[key] } };
  assert.equal(rpScene().speaker, "mira");
  settings.rpFrameShow = false;
  assert.equal(rpScene(), null);
  settings.rpFrameShow = true;
  module.active = false;
  assert.equal(rpScene(), null);
});

const dock = (rp, extra = {}) => ({ name: "Kael", img: "k.webp", hp: { value: 10, max: 10, ratio: 1, tone: "good" }, ac: 18, perception: 5, speed: 25, saves: [], strikes: [], actions: [], basicActions: [], skills: [], spells: [], inventory: [], gear: { coins: [], groups: [] }, conditions: [], rp, ...extra });

test("the strip, for a player waiting: speaker, place, and urgent, hold on and leave", () => {
  const html = dockHtml(dock(view("kael")), { tab: null });
  const strip = html.match(/<div class="docker-rp[^]*?<\/div>\s*<div class="docker-dock/)?.[0] ?? "";
  assert.match(strip, /mira\.webp/);
  for (const action of ["rpUrgent", "rpHold", "rpJoin"]) assert.match(strip, new RegExp(`data-action="${action}"`));
  assert.doesNotMatch(strip, /data-action="rpFinish"/);
  assert.match(strip, />Brann<[^]*>Kael<[^]*>Sun</, "the queue in order");
  assert.match(html, /class="docker-rp-place">2</, "the place on the portrait");
  assert.match(dockHtml(dock(view("kael")), { tab: null, folded: true }), /class="docker-rp-place">2</, "folded too");
});

test("the strip, for the speaker: finish and delay", () => {
  const html = dockHtml(dock(view("mira")), { tab: null });
  assert.match(html, /data-action="rpFinish"/);
  assert.match(html, /data-action="rpDelay"/);
  assert.doesNotMatch(html, /data-action="rpUrgent"/);
  assert.match(html, /docker-rp-place docker-rp-speaking/);
});

test("the strip, for the GM: the queue to pick from, next and end", () => {
  const html = emptyDockHtml({ rp: view("gm", scene(), true) }, {});
  assert.match(html, /data-action="rpChoose" data-user="brann"/);
  assert.match(html, /data-action="rpNext"/);
  assert.match(html, /data-action="rpEnd"/);
  assert.match(html, /data-since="1000"/, "the speaker's turn timer");
  assert.match(emptyDockHtml({ rp: view("gm", scene({ active: false, speaker: null }), true) }, {}), /data-action="rpStart"/);
});

test("no scene: no strip, no mark on the portrait", () => {
  const html = dockHtml(dock(null), { tab: null });
  assert.doesNotMatch(html, /docker-rp/);
});

test("RP buttons go on the bar, and say when they can't be used", () => {
  for (const action of ["rpJoin", "rpUrgent", "rpHold", "rpFinish", "rpDelay"]) assert.match(DRAGGABLE, new RegExp(`"${action}"`));
  const face = (action, rp) => slotFace({ action, dataset: {}, now: {} }, { rp }, (k) => k);
  assert.ok(!face("rpJoin", view("kael")).dim);
  assert.equal(face("rpJoin", null).dim, true, "without RP Frame");
  assert.ok(!face("rpUrgent", view("kael")).dim);
  assert.equal(face("rpUrgent", view("mira")).dim, true, "not while speaking");
  assert.equal(face("rpFinish", view("kael")).dim, true);
  assert.ok(!face("rpFinish", view("mira")).dim);
  assert.equal(face("rpUrgent", { active: false, me: "out" }).dim, true, "no scene running");
});

test("queue faces keep their size against the dock's own button rule", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  // `.docker-wrap button { width: auto; height: auto }` outranks a bare class: the GM's faces are buttons.
  // The face stays 22px; the chip around it, with the name under it, is capped so it never fills the strip.
  assert.match(css, /\.docker-wrap \.docker-rp-chip \{[^}]*height: 24px;[^}]*max-width: 120px;/);
});
test("the GM's empty dock redraws on a change too, so the RP strip follows the scene", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../scripts/ui/dock.js", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("scheduleRefresh() {"), src.indexOf("_onClose(options)"));
  assert.match(body, /this\.rendered && \(this\.actor \|\| staysEmpty\(\)\)/);
});

test("a player who lost the GM sees Waiting for GM; the GM never does", () => {
  const v = rpView(scene(), { users, userId: "kael", connected: false });
  assert.equal(v.offline, true);
  assert.equal(rpView(scene(), { users, userId: "gm", isGM: true, connected: false }).offline, false);
  assert.equal(view("kael").offline, false);
  const html = dockHtml(dock(v), { tab: null });
  assert.match(html, /docker-rp-offline/);
  assert.match(html, /RP\.WaitingGm/);
});

test("queue faces carry each first name, and the hover reads cleanly", () => {
  const html = dockHtml(dock(view("kael")), { tab: null });
  assert.match(html, /class="docker-rp-name">Brann</);
  assert.match(html, /class="docker-rp-name">Kael</);
  // RP Frame's pills: place and name, tinted by state, no faces.
  assert.match(html, /class="docker-rp-chip docker-rp-chip-urgent"[^>]*><span class="docker-rp-pos">1<\/span>/);
  assert.match(html, /class="docker-rp-chip docker-rp-chip-hold"[^>]*><span class="docker-rp-pos">3<\/span>/);
  assert.doesNotMatch(html.slice(html.indexOf("docker-rp-queue"), html.indexOf("docker-rp-btns")), /<img/);
  assert.doesNotMatch(html, /Â/);
});

test("first in line with nobody speaking: a button takes the spotlight", () => {
  const open = scene({ speaker: null, participants: ["kael", "mira"], urgent: [], hold: [] });
  assert.equal(view("kael", open).canTake, true);
  assert.equal(view("mira", open).canTake, false);
  assert.equal(view("kael").canTake, false);
  assert.match(dockHtml(dock(view("kael", open)), { tab: null }), /data-action="rpTake"/);
  assert.doesNotMatch(dockHtml(dock(view("mira", open)), { tab: null }), /data-action="rpTake"/);
});

test("urgent pills are RP Frame's red and hold on its blue, not the dock's amber", () => {
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-rp-chip\.docker-rp-chip-urgent \{[^}]*#ff0000/);
  assert.match(css, /\.docker-rp-chip\.docker-rp-chip-hold \{[^}]*#4dabf7/);
});

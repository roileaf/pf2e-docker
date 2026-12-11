// Right-click the dock's portrait: the GM shows the creature's portrait or token image to the players.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= {};
globalThis.foundry.applications ??= { api: { ApplicationV2: class {} } };
const { imagesOf, showImage } = await import("../scripts/ui/show-image.js");
const { dockHtml } = await import("../scripts/ui/dock-view.js");

const dragon = (extra = {}) => ({ name: "Blue Dragon", uuid: "Actor.d", img: "portrait.webp", prototypeToken: { texture: { src: "token.webp" } }, ...extra });
const kinds = (images) => images.map((image) => [image.value, image.img]);

test("the portrait and the token image are offered, the token as it is on the map", () => {
  assert.deepEqual(kinds(imagesOf(dragon())), [["portrait", "portrait.webp"], ["token", "token.webp"]]);
  const token = { document: { texture: { src: "angry.webp" } } };
  assert.deepEqual(kinds(imagesOf(dragon(), token)), [["portrait", "portrait.webp"], ["token", "angry.webp"]]);
});

test("one picture is offered once, and a random token without a place on the map not at all", () => {
  assert.deepEqual(kinds(imagesOf(dragon({ img: "token.webp" }))), [["portrait", "token.webp"]]);
  assert.deepEqual(kinds(imagesOf(dragon({ prototypeToken: { texture: { src: "dragons/*.webp" } } }))), [["portrait", "portrait.webp"]]);
  assert.deepEqual(imagesOf(null), []);
});

/** What the players are sent. */
function shown(actor, token, { hideNames = false } = {}) {
  let sent;
  globalThis.game = { i18n: { localize: (key) => key.split(".").at(-1) }, pf2e: { settings: { tokens: { nameVisibility: hideNames } } } };
  foundry.applications.apps = { ImagePopout: class { constructor(options) { this.options = options; } shareImage() { sent = this.options; } } };
  showImage(actor, token, { value: "token", img: "angry.webp" });
  return sent;
}

test("players see the name with it only when they may know it", () => {
  const token = (playersCanSeeName) => ({ name: "Dragon", document: { playersCanSeeName } });
  assert.deepEqual(shown(dragon(), token(false)), { src: "angry.webp", uuid: "Actor.d", showTitle: true, window: { title: "Dragon" } });
  assert.equal(shown(dragon(), token(true), { hideNames: true }).showTitle, true);
  assert.equal(shown(dragon({ hasPlayerOwner: true }), null, { hideNames: true }).showTitle, true);
  const secret = shown(dragon(), token(false), { hideNames: true });
  assert.equal(secret.showTitle, false);
  assert.doesNotMatch(JSON.stringify(secret.window), /Dragon/, "nor is it sent along");
  assert.equal(secret.window.title, "token", "Foundry tells the GM what was shown by this title");
});

test("the portrait says so to the GM alone", () => {
  const html = (extra) => dockHtml({ name: "Kael", img: "k.webp", hp: { value: 1, max: 10 }, saves: [], conditions: [], strikes: [], actions: [], basicActions: [], inventory: [], exploration: [], skills: [], spells: [], hotbar: [null], ...extra }, { tab: null });
  assert.match(html({ showsImages: true }), /docker-sheet-link" data-action="openSheet" data-tooltip="OpenSheet&lt;br&gt;ShowImageHint"/);
  assert.doesNotMatch(html({}), /ShowImageHint/);
});
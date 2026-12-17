import test from "node:test";
import assert from "node:assert/strict";
import { dropPin, journalIndex, placePin, pushRecent, searchJournals } from "../scripts/domain/journals.js";
import { journalRowsHtml, journals } from "../scripts/ui/dock-view.js";

const index = journalIndex([
  { uuid: "J.a", name: "Hex 0.11", path: "Kingmaker / Hexes", pages: [{ uuid: "J.a.P.1", name: "Overview" }, { uuid: "J.a.P.2", name: "Encounter" }] },
  { uuid: "J.b", name: "Stolen Lands", path: "Kingmaker", pages: [{ uuid: "J.b.P.1", name: "Hex 0.11 notes" }] },
  { uuid: "J.c", name: "Café rules", path: "", pages: [] },
]);

test("every journal and page is in the index, with where it sits", () => {
  assert.equal(index.length, 6);
  assert.deepEqual(index.find((i) => i.uuid === "J.a.P.2"), { uuid: "J.a.P.2", name: "Encounter", kind: "page", entry: "Hex 0.11", path: "Kingmaker / Hexes", key: "encounter", all: "encounter hex 0.11 kingmaker / hexes" });
});

test("a search finds by name first, then by journal or folder, journals before their pages", () => {
  assert.deepEqual(searchJournals(index, "hex 0.11").map((i) => i.uuid), ["J.a", "J.a.P.2", "J.a.P.1", "J.b.P.1"]);
  const hexes = journalIndex(["Hex 0.02", "Hex 2.10", "Hex 2.02", "Hex 12.0"].map((name) => ({ uuid: name, name, path: "", pages: [{ uuid: `${name}/e`, name: "Encounter" }] })));
  assert.deepEqual(searchJournals(hexes, "hex 2 enc").map((i) => i.uuid), ["Hex 2.02/e", "Hex 2.10/e", "Hex 0.02/e", "Hex 12.0/e"]);
  assert.deepEqual(searchJournals(index, "encounter").map((i) => i.uuid), ["J.a.P.2"]);
  assert.deepEqual(searchJournals(index, "kingmaker stolen").map((i) => i.uuid), ["J.b", "J.b.P.1"]);
  assert.deepEqual(searchJournals(index, "cafe").map((i) => i.uuid), ["J.c"]);
  assert.deepEqual(searchJournals(index, "   "), []);
  assert.equal(searchJournals(index, "hex", 2).length, 2);
});

test("recent journals: newest first, no repeats, a few at most", () => {
  let list = [];
  for (const id of ["a", "b", "a", "c"]) list = pushRecent(list, { uuid: id, name: id }, 2);
  assert.deepEqual(list, [{ uuid: "c", name: "c" }, { uuid: "a", name: "a" }]);
});

test("pins go at the end or before another, move when pinned again, and come off", () => {
  let pins = placePin([], { uuid: "a", name: "A" });
  pins = placePin(pins, { uuid: "b", name: "B" });
  pins = placePin(pins, { uuid: "c", name: "C" }, "a");
  assert.deepEqual(pins.map((p) => p.uuid), ["c", "a", "b"]);
  pins = placePin(pins, { uuid: "b", name: "B" }, "c");
  assert.deepEqual(pins.map((p) => p.uuid), ["b", "c", "a"]);
  assert.deepEqual(dropPin(pins, "c").map((p) => p.uuid), ["b", "a"]);
});

test("the Journals tab: search, this scene's journal and a way to change it, pins, recent", () => {
  const card = (uuid, name, page = false, sub = "") => ({ uuid, name, page, sub });
  const html = journals({ journals: { scene: [card("J.a", "Hex 0.11"), card("J.a.P.1", "Overview", true, "Hex 0.11")], canLink: true, pinned: [], recent: [card("J.c", "Café rules")] } }, (k) => k);
  assert.match(html, /docker-journal-search/);
  assert.match(html, /data-uuid="J\.a" data-where="scene"/);
  assert.match(html, /data-action="journalLink"/);
  assert.match(html, /Journals\.Change/);
  assert.match(html, /data-journal-drop/);
  assert.match(html, /Journals\.DropHere/);
  assert.match(html, /data-where="recent"/);
  const none = journals({ journals: { scene: [], canLink: true, pinned: [], recent: [] } }, (k) => k);
  assert.match(none, /Journals\.Link/);
  assert.doesNotMatch(none, /Journals\.Recent/);
});

test("search results show a page's journal and a journal's folders", () => {
  const rows = journalRowsHtml(searchJournals(index, "hex 0.11"), (k) => k);
  assert.match(rows, /<b>Hex 0\.11<\/b><small>Kingmaker \/ Hexes<\/small>/);
  assert.match(rows, /<b>Hex 0\.11 notes<\/b><small>Stolen Lands<\/small>/);
  assert.match(rows, /docker-journal-row docker-on/);
  assert.match(journalRowsHtml([], (k) => k), /Journals\.NoMatch/);
});

test("a journal's pictures: image pages and pictures in text, in page order, each once", async () => {
  const { journalImages } = await import("../scripts/domain/journals.js");
  const pages = [
    { uuid: "P1", name: "Handout: the map", type: "image", src: "maps/marsh.webp" },
    { uuid: "P2", name: "Great Hall", type: "text", html: `<p>Text</p><img src="art/hall.webp" alt="The hall at night"><img src='maps/marsh.webp'><img class="x" src="art/a&amp;b.png">` },
    { uuid: "P3", name: "Empty", type: "text", html: "<p>no pictures</p><img src=\"data:image/png;base64,AAA\">" },
  ];
  assert.deepEqual(journalImages(pages), [
    { src: "maps/marsh.webp", title: "Handout: the map", page: "P1" },
    { src: "art/hall.webp", title: "The hall at night", page: "P2" },
    { src: "art/a&b.png", title: "Great Hall", page: "P2" },
  ]);
  assert.equal(journalImages(pages, 1).length, 1);
});

test("the Journals tab shows the scene journal's pictures, ready to show the players", () => {
  const html = journals({ journals: { scene: [], images: [{ src: "maps/marsh.webp", title: "Map", page: "P1" }], canLink: false, pinned: [], recent: [] } }, (k) => k);
  assert.match(html, /data-action="journalImage" data-src="maps\/marsh\.webp" data-name="Map" data-page="P1"/);
  assert.match(html, /loading="lazy"/);
  assert.doesNotMatch(journals({ journals: { scene: [], images: [], canLink: false, pinned: [], recent: [] } }, (k) => k), /journalImage/);
});

test("every player is listed, but a picture goes only to the ticked ones online", async () => {
  const { audience } = await import("../scripts/domain/journals.js");
  const users = [
    { id: "g", name: "GM", active: true, isGM: true },
    { id: "b", name: "Bea", active: true, isGM: false },
    { id: "a", name: "Ari", active: true, isGM: false },
    { id: "z", name: "Zed", active: false, isGM: false },
  ];
  const { players, picked } = audience(users, new Set(["b", "z"]));
  assert.deepEqual(players.map((p) => [p.id, p.online, p.on]), [["a", true, false], ["b", true, true], ["z", false, false]]);
  assert.deepEqual(picked, ["b"]);
  assert.deepEqual(audience(users).picked, []);
});

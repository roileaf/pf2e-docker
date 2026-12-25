// Exploration activities and the initiative cards, and asking the GM to identify something.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const localize = (key) => { const text = key.split(".").reduce((at, part) => at?.[part], lang); return typeof text === "string" ? text : key; };
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
globalThis.game = { system: { id: "pf2e" }, user: { id: "me", isGM: false }, i18n: { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, name) => data[name]) } };
const { initiativeWith, scoutBonus } = await import("../scripts/domain/exploring.js");
const { exploringRow, initiativeCard, initiativeGmCard } = await import("../scripts/ui/exploring.js");
const { askCard, askGmCard } = await import("../scripts/ui/identify.js");
const card = { id: "x", actor: "a" };

test("avoiding notice rolls Stealth; anything else the usual", () => {
  assert.equal(initiativeWith(["avoid-notice"]), "stealth");
  assert.equal(initiativeWith(["scout"]), null);
});

test("a scout gives the whole party +1, Incredible Scout +2 to the others, and two scouts don't add up", () => {
  const party = [{ id: "k", name: "Kyra", scouts: true }, { id: "m", name: "Merisiel", scouts: true, incredible: true }, { id: "v", name: "Valeros" }];
  assert.deepEqual(scoutBonus(party, "v"), { value: 2, by: "Merisiel" });
  assert.equal(scoutBonus(party, "m").value, 1);
  assert.equal(scoutBonus(party, "goblin"), null);
  assert.equal(scoutBonus([party[2]], "v"), null);
});

test("a player's card has the skill picked, another to choose, and the scout's bonus", () => {
  const html = initiativeCard(card, { name: "Merisiel", img: "m.webp", skill: { label: "Stealth", mod: "+9" }, avoids: true, scout: { value: 1, by: "Kyra" } });
  assert.match(html, /Merisiel was avoiding notice/);
  assert.match(html, /data-in="rollInit"[^>]*>.*Stealth \+9/);
  assert.match(html, /Another skill/);
  assert.match(html, /\+1 from Kyra scouting/);
});

test("the GM reminds players and rolls for those without one", () => {
  const row = { img: "", about: "Perception" };
  const html = initiativeGmCard(card, { img: "", rows: [{ ...row, actor: "k", name: "Kyra", total: 0 }, { ...row, actor: "v", name: "Valeros", total: null, answers: false }, { ...row, actor: "s", name: "Seoni", total: null, answers: true }] });
  assert.match(html, /1 of 3 have rolled/);
  assert.match(html, /data-in="remind"[^>]*data-actor="v"/);
  assert.match(html, /data-in="rollInit"[^>]*data-for="s"/);
});

test("the GM's activities: what each does, or a compass to choose", () => {
  const html = [{ actor: "k", name: "Kyra", img: "", about: "", activity: { name: "Scout", slug: "scout" } }, { actor: "v", name: "Valeros", img: "", about: "", activity: null }].map(exploringRow).join("");
  assert.match(html, /data-value="k".*fa-binoculars" inert><\/i> Scout/);
  assert.match(html, /fa-compass" inert><\/i> Choose/);
});

test("asking to identify: the player sees the name players see, and no roll", () => {
  const ask = { actor: { name: "Seoni" }, item: { name: "Unusual Potion", img: "", isIdentified: false }, was: "Unusual Potion", no: false };
  assert.match(askCard(card, ask), /Unusual Potion.*Waiting for the GM/);
  assert.match(askCard(card, { ...ask, no: true }), /Not identified/);
  assert.match(askCard(card, { ...ask, item: { name: "Healing Potion", img: "", isIdentified: true } }), /Healing Potion.*It was the Unusual Potion.*Identified/);
  assert.match(askGmCard(card, ask), /Identify Unusual Potion.*Seoni asks/);
});

// The card behind the dock's info icon: what helps in a fight first, in a few rows.
import test from "node:test";
import assert from "node:assert/strict";
import { heroExtras } from "../scripts/foundry/actor-data.js";
import { infoCard } from "../scripts/ui/dock-view.js";

const tr = (key) => key;
const defense = (slug, label, dc) => ({ slug, label, dc });
const centipede = (extras = {}) => ({
  isNpc: true,
  levelLabel: "Level -1",
  saves: [{ slug: "fortitude", short: "Fort" }, { slug: "reflex", short: "Ref" }, { slug: "will", short: "Will" }],
  extras: {
    classDC: null, spellDC: null, spellAttack: null, iwr: [], senses: ["Darkvision"], languages: [],
    defenses: [defense("fortitude", "Fortitude", 17), defense("reflex", "Reflex", 16), defense("will", "Will", 12), defense("perception", "Perception", 16), defense("stealth", "Stealth", 16), defense("athletics", "Athletics", 12)],
    ...extras,
  },
});
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

test("level and senses in one line, the DCs under one heading, saves apart from the rest", () => {
  const html = infoCard(centipede(), tr);
  assert.equal(text(html), "Level −1 Darkvision DCsAgainst Fort 17 Ref 16 Will 12 PerceptionShort 16 Stealth 16 Athletics 12");
  assert.equal((html.match(/docker-info-row/g) ?? []).length, 2);
});

test("a monster's lowest save stands out, a character's doesn't", () => {
  assert.match(infoCard(centipede(), tr), /<span class="docker-info-low">Will <b>12<\/b>/);
  assert.equal((infoCard(centipede(), tr).match(/docker-info-low/g) ?? []).length, 1);
  assert.doesNotMatch(infoCard({ ...centipede(), isNpc: false }, tr), /docker-info-low/);
  const even = centipede({ defenses: [defense("fortitude", "Fortitude", 15), defense("reflex", "Reflex", 15), defense("will", "Will", 15)] });
  assert.doesNotMatch(infoCard(even, tr), /docker-info-low/, "nothing to pick between equal saves");
});

test("weaknesses, resistances and immunities come before the DCs; languages last", () => {
  const html = infoCard(centipede({ iwr: [{ kind: "immunity", label: "Poison" }, { kind: "weakness", label: "Cold iron 5" }, { kind: "weakness", label: "<Fire> 2" }], languages: ["Common", "Elven"] }), tr);
  const order = ["WeakTo", "ImmuneTo", "DCsAgainst", "Languages"].map((key) => html.indexOf(key));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(html, /docker-iwr-weakness">WeakTo <b>Cold iron 5, &lt;Fire&gt; 2<\/b>/);
  assert.match(text(html), /Languages Common, Elven$/);
});

test("class and spell DC when there are any, and no card without anything to say", () => {
  assert.doesNotMatch(infoCard(centipede(), tr), /ClassDC|SpellDC/);
  assert.match(text(infoCard(centipede({ classDC: 24, spellDC: 25, spellAttack: 17 }), tr)), /ClassDC 24 SpellDC 25 SpellAttack \+17/);
  assert.equal(infoCard({ isNpc: true }, tr), "");
});

test("only characters have a class DC", () => {
  const actor = { system: { attributes: { classDC: { value: 13 } } } };
  assert.equal(heroExtras({ ...actor, type: "npc" }).classDC, null);
  assert.equal(heroExtras({ ...actor, type: "character" }).classDC, 13);
});

// The GM's hero point popup: pips to set each member's points, one to or from everyone, then Give.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { heroAwardHtml, heroSum, heroWrites, pipPick, stepAll } = await import("../scripts/ui/hero-award.js");
const tr = (key) => key;
const members = () => [
  { id: "a", name: "Ezren", img: "e.webp", ring: { ratio: 1, tone: "good" }, value: 1, max: 3, set: 1 },
  { id: "b", name: "Kyra", img: "k.webp", ring: { ratio: 1, tone: "good" }, value: 3, max: 3, set: 3 },
  { id: "c", name: "<Lem>", img: "l.webp", ring: { ratio: 1, tone: "good" }, value: 0, max: 3, set: 0, mythic: true },
];

test("one to everyone, or back from everyone, each within their own limit", () => {
  assert.deepEqual(stepAll(members(), 1).map((m) => m.set), [2, 3, 1]);
  assert.deepEqual(stepAll(members(), -1).map((m) => m.set), [0, 2, 0]);
});

test("a pip sets that many; the last lit one again takes it back, so the first can go to 0", () => {
  const m = { set: 1 };
  assert.equal(pipPick(m, 2), 3);
  assert.equal(pipPick(m, 0), 0);
  assert.equal(pipPick({ set: 0 }, 0), 1);
});

test("Give writes only what changed, with the change for the chat card", () => {
  const list = stepAll(members(), 1);
  assert.deepEqual(heroWrites(list), [{ id: "a", value: 2, change: 1 }, { id: "c", value: 1, change: 1 }]);
  assert.equal(heroSum(list, tr), "Hero.Sum".replace("{n}", 2));
  assert.equal(heroSum(members(), tr), "Hero.NoChange");
});

test("the popup: a row per member with a pip per point, lit to what they will have, ringed where they are now", () => {
  const list = members();
  list[0].set = 2;
  const html = heroAwardHtml(list, tr);
  const ezren = html.match(/data-hero-row="a"[^]*?<\/div>/)[0];
  assert.equal(ezren.match(/data-hero-pip=/g).length, 3);
  assert.match(ezren, /class="docker-hero-pick docker-on docker-had"/);
  assert.match(ezren, /class="docker-hero-pick docker-on"/, "the one being given");
  assert.match(ezren, />\+1 → 2</);
  assert.match(html, /data-hero-all="-1"[^]*data-hero-all="1"/);
  assert.match(html, /data-hero-give/);
  assert.match(html, /&lt;Lem&gt; <em class="docker-hero-kind">Hero\.Mythic<\/em>/);
});

test("the strip\u0027s button opens it, as XP\u0027s does; its words and look are there", () => {
  const party = readFileSync(new URL("../scripts/ui/party.js", import.meta.url), "utf8");
  assert.match(party, /\[data-party-hero\]"\)\) heroAward\(/);
  assert.doesNotMatch(party, /heroChanges/);
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8")).PF2E_DOCKER.Party;
  for (const key of ["Title", "Mythic", "GiveAll", "TakeAll", "Sum", "NoChange", "Give", "Given"]) assert.ok(lang.Hero[key], key);
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  assert.match(css, /\.docker-menu\.docker-xp button\.docker-hero-pick\.docker-on \{/);
});

// The compact Recall Knowledge card: the same verdicts in one short table, the best result on top.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderRecallCard } from "../scripts/ui/recall-card.js";

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url))).PF2E_DOCKER.RecallCard;
const colossus = { skills: ["arcana", "crafting"], standard: { progression: [34, 36, 39, 44] }, lore: [{ progression: [32, 34, 36, 39, 44] }, { progression: [29, 32, 34, 36, 39, 44] }] };
const ROWS = [
  { slug: "arcana", label: "Arcana", mod: 18, rank: 2 },
  { slug: "crafting", label: "Crafting", mod: 13, rank: 1 },
  { slug: "religion", label: "Religion", mod: 7, rank: 0 },
  { slug: "undead-lore", label: "Undead Lore", mod: 20, rank: 3, lore: true },
  { slug: "golem-lore", label: "Golem Lore", mod: 12, rank: 1, lore: true },
];

function localize(key) {
  const name = key.split(".").at(-1);
  return key.startsWith("PF2E_DOCKER.") ? lang[name] : name.replace(/^\w|[A-Z]/g, (c, i) => i ? ` ${c}` : c.toUpperCase());
}

function render({ style = "compact", gm = true, targets = ["Scene.s.Token.target"], die = 14, actor = { type: "npc", identificationDCs: colossus } } = {}) {
  const token = { documentName: "Token", name: "Animated Colossus", hidden: false, playersCanSeeName: true, texture: {}, actor };
  globalThis.foundry = { utils: { fromUuidSync: (uuid) => uuid.startsWith("Scene.s.Token.") ? token : null } };
  const format = (key, values) => localize(key).replace(/\{(\w+)\}/g, (_, n) => values[n]);
  const settings = { rollNeededShared: false, recallCardStyle: style };
  globalThis.game = { user: { isGM: gm }, settings: { get: (_, key) => settings[key] }, i18n: { lang: "en", localize, format }, tooltip: null };
  globalThis.ChatMessage = { implementation: { getSpeakerActor: () => ({ itemTypes: { feat: [{ slug: "dubious-knowledge" }, { slug: "unmistakable-lore" }] } }) } };
  const found = {};
  const section = Object.assign(new EventTarget(), {
    classList: { contains: (name) => name === "rk-compact" && style === "compact" },
    querySelector: (s) => (found[s] ??= { dataset: {}, textContent: "", innerHTML: "" }),
    querySelectorAll: () => [],
  });
  const container = { firstElementChild: section };
  renderRecallCard({ getFlag: () => ({ label: "Recall Knowledge", rows: ROWS, targets }), isContentVisible: true, speaker: {}, rolls: [{ total: die }] }, {
    querySelector: (s) => s === ".docker-recall-mount" ? { replaceWith() {} } : null,
    ownerDocument: { createElement: () => container },
  });
  return { html: container.innerHTML, section, found };
}

test("the detailed card stays the default", () => {
  // Unset (null) and the registered default both give the detailed card.
  const { html } = render({ style: null });
  assert.doesNotMatch(html, /rk-compact/);
  assert.match(html, /rk-warning/);
  assert.match(readFileSync(new URL("../scripts/settings.js", import.meta.url), "utf8"), /recallCardStyle: \{ scope: "client", type: String, default: "detailed"/);
});

test("compact: one table, the best result on top, no Mod column and no warning line", () => {
  const { html } = render();
  assert.match(html, /class="docker-recall-card rk-compact"/);
  assert.equal(html.match(/<table class="rk-verdicts/g)?.length, 1, "skills and Lore share one table");
  assert.match(html, /<p class="rk-best">.*Success.*Undead Lore/s, "Undead Lore 34 beats Broad DC 32");
  assert.doesNotMatch(html, /rk-warning/);
  assert.doesNotMatch(html.split("<details")[0], />Mod</, "no Mod column outside the all-totals fold");
  assert.match(html, /data-tooltip-text="All skills use a single d20/, "the warning moves into the title's tooltip");
});

test("compact: the attempt button says which attempt, and choosing another updates the best line", () => {
  const { html, section, found } = render();
  assert.match(html, /<span>Attempt 1<\/span>/);
  const radio = { matches: () => true, value: "3" };
  const event = new Event("change");
  Object.defineProperty(event, "target", { value: radio });
  section.dispatchEvent(event);
  assert.equal(found[".rk-subject .rk-toggle span"].textContent, "Attempt 4");
  assert.match(found[".rk-best"].innerHTML, /Failure|Critical Failure/, "attempt 4 is out of reach for 34");
});

test("compact: degrees read as coloured pills and Lore shows both tracks", () => {
  const { html } = render();
  assert.match(html, /class="rk-pill" data-degree="failure"/);
  const lore = html.match(/data-rk-group="lore">(.*?)<\/tbody>/s)?.[1] ?? "";
  assert.match(lore, /Broad.*DC 32.*Specific.*DC 29/s);
  assert.equal(lore.match(/<span class="rk-result"/g)?.length, 4, "two Lore rows, two tracks each");
});

test("compact totals only: no rank column, names without the empty art circle", () => {
  const { html } = render({ actor: { type: "character" } });
  assert.doesNotMatch(html, /rk-rank|>Rank</);
  assert.doesNotMatch(html, /rk-art/);
  assert.match(html, /Animated Colossus/);
});

// The tracker's hover card: what it says, to whom, and where it goes.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
globalThis.CONFIG ??= {};
const { bySoonest, hoverHtml, hoverSpot } = await import("../scripts/ui/hover-card.js");
const tr = (key, data) => (data ? `${key}(${Object.values(data).join(",")})` : key);
const entry = { name: "Goblin", number: 2, health: null, reactionUsed: null, nameHidden: false, targeted: false };

test("the creature with its reaction, its hidden name, and a row for each condition and effect", () => {
  const html = hoverHtml({ ...entry, reactionUsed: false, nameHidden: true }, [
    { detail: "item:x", label: "Rally", img: "r.webp", left: { n: 1, unit: "Round", last: true } },
    { detail: "item:y", label: "Bless", img: "b.webp", left: { n: 10, unit: "Minute", last: false } },
  ], "Click", tr);
  assert.match(html, /<b>Goblin 2<\/b>/);
  assert.match(html, /ReactionReady/);
  assert.match(html, /NameHidden/);
  assert.match(html, /data-detail="item:x"[^]*Rally<\/span><b class="docker-tc-warn">ThisRound/);
  assert.match(html, /Bless<\/span><b>LeftCard\.Minute\(10\)/);
});

test("a player's: no reaction, an unknown name stays unknown, and an effect they may not read has no details", () => {
  const html = hoverHtml({ ...entry, name: null, number: null }, [{ label: "<i>Curse</i>", img: "c.webp" }], "Click", tr);
  assert.match(html, /<b>Unknown<\/b>/);
  assert.doesNotMatch(html, /Reaction|NameHidden|data-detail|circle-info|<i>Curse/);
});

test("nothing on it: no empty list", () => assert.doesNotMatch(hoverHtml(entry, [], "Click", tr), /<ul>|docker-hc-facts/));

test("what ends soonest is first; the rest keeps its order", () => {
  assert.deepEqual(bySoonest([{ label: "a", remaining: null }, { label: "b", remaining: 60 }, { label: "c", remaining: null }, { label: "d", remaining: 6 }]).map(({ label }) => label), ["d", "b", "a", "c"]);
});

test("under the creature, above it at the bottom of the screen, never past an edge", () => {
  const view = { width: 1000, height: 800 };
  const card = { width: 286, height: 300 };
  assert.deepEqual(hoverSpot({ left: 400, width: 70, top: 10, bottom: 110 }, card, view), { left: 292, top: 116 });
  assert.equal(hoverSpot({ left: 0, width: 70, top: 10, bottom: 110 }, card, view).left, 8);
  assert.equal(hoverSpot({ left: 960, width: 70, top: 10, bottom: 110 }, card, view).left, 706);
  assert.equal(hoverSpot({ left: 400, width: 70, top: 690, bottom: 790 }, card, view).top, 384);
});

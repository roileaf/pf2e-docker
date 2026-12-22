import { test } from "node:test";
import assert from "node:assert/strict";
import { counterText, plainText, widenScope } from "../scripts/domain/counter-text.js";

test("a description as plain sentences", () => {
  assert.equal(plainText("<p>Cast @UUID[Compendium.x.Item.y]{Clear Mind} with [[/r 1d20+11 #Counteract]]{+11}.</p>"), "Cast Clear Mind with +11 counteract modifier..");
  assert.equal(plainText("a @Check[religion|dc:20] check, a @Check[warfare-lore] check, a @Check[class]{counteract check}"), "a religion check, a warfare lore check, a class counteract");
});

test("a spell being cast: Consume Magic, Counter Curse", () => {
  const got = counterText("<p><strong>Trigger</strong> A creature casts a spell.</p><p>Attempt a counteract check against the triggering effect; your counteract rank equals half your level (rounded up), and for the roll, use either your class DC – 10 or your spellcasting attribute modifier plus your spellcasting proficiency bonus.</p>");
  assert.deepEqual(got.scope, { cast: true });
  assert.deepEqual(got.with, ["class-dc", "spell"]);
  assert.equal(got.rank, "actor");
});

test("a spell already on a creature: Sever Magic, Dispelling Slice", () => {
  const got = counterText("<p>If you hit and deal damage, you attempt to @Check[class]{counteract} a single spell active on the target (your choice). Your counteract rank is equal to half your level (rounded up), and your counteract check modifier is equal to your class DC - 10.</p>");
  assert.deepEqual([got.scope, got.with, got.rank], [{ spell: true }, ["class-dc"], "actor"]);
});

test("conditions and traits: Merciful Elixir, Form Lock", () => {
  const mercy = counterText("<p>The elixir of life attempts to counteract one fear effect or one effect imposing the Paralyzed condition on the drinker using the item's level and a counteract modifier equal to your class DC - 10.</p>");
  assert.deepEqual(mercy.scope, { traits: ["fear"], slugs: ["paralyzed"] });
  assert.equal(mercy.rank, "item");
  const lock = counterText("<p>Attempt an Athletics check to counteract a polymorph effect currently affecting the creature you have grabbed or restrained.</p>");
  assert.deepEqual([lock.scope, lock.with], [{ traits: ["polymorph"] }, ["athletics"]]);
});

test("light that counteracts darkness is after the darkness", () => {
  assert.deepEqual(counterText("<p>If the light passes through an area of magical darkness, it attempts to counteract the darkness.</p>").scope, { traits: ["darkness"] });
});

test("several at once: Venom Purge", () => {
  const got = counterText("<p>For each disease or poison currently affecting you, attempt a Medicine check to counteract that disease or poison.</p>");
  assert.deepEqual([got.scope, got.with, got.repeat], [{ traits: ["disease", "poison"] }, ["medicine"], true]);
});

test("an item's own rank and modifier", () => {
  const got = counterText("<p>When you drink this elixir, it attempts to counteract each effect that's inflicting the Clumsy or Enfeebled condition on you, using a 2nd-rank counteract and a [[/r 1d20+8 #Counteract]]{+8 counteract modifier}.</p>");
  assert.deepEqual([got.scope, got.with, got.rank, got.repeat], [{ slugs: ["clumsy", "enfeebled"] }, ["fixed:8"], 2, true]);
  const salts = counterText("<p>The creature gains the effect of a 2nd-rank @UUID[x]{Clear Mind} spell with a [[/gmr 1d20+11 #Counteract]]{+11} counteract check modifier.</p>");
  assert.deepEqual([salts.casts, salts.with, salts.rank], ["clear-mind", ["fixed:11"], 2]);
});

test("the other way round: what comes has to counteract this", () => {
  const got = counterText("<p>Any spell that targets you requires the caster to succeed at a counteract check against your spell DC, or it fails to affect you.</p>");
  assert.equal(got.opposed, true);
});

test("texts that only mention counteracting", () => {
  for (const text of ["", "<p>You heal 10.</p>", "<p>This effect can't be counteracted.</p>", "<p>The curse is permanent until counteracted.</p>"]) assert.equal(counterText(text), null, text);
});

test("Greater Mercy and Affliction Mercy add to Mercy", () => {
  assert.deepEqual(widenScope({ slugs: ["blinded"] }, "<p>Add Slowed and Stunned.</p>"), { slugs: ["blinded", "slowed", "stunned"] });
  assert.deepEqual(widenScope({ slugs: ["blinded"] }, "<p>counteract an affliction</p>").traits, ["curse", "disease", "poison"]);
});

// Recall Knowledge through PF2e Combater: its question, one secret roll and the GM's ruling, instead of a skill menu.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } }, data: { operators: {} } };
const { recallInCombater, recallKnowledge, recallSomethingElse } = await import("../scripts/foundry/use.js");
const { renderRecallCard } = await import("../scripts/ui/recall-card.js");
const { runUntracked } = await import("../scripts/foundry/untracked.js");
const { basicActionList, skillActionMap } = await import("../scripts/foundry/actor-data.js");
const { cardHtml, cardView } = await import("../scripts/ui/creature-card.js");

function target(id, name, { actor, hidden = false, playersCanSeeName = true } = {}) {
  const document = { uuid: `Scene.s.Token.${id}`, documentName: "Token", name, hidden, playersCanSeeName, actor };
  return { name, actor, document };
}

const token = target("ogre", "Ogre");
const en = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url))).PF2E_DOCKER;
const cardOf = (data) => data.flags["pf2e-docker"].recallCard;
const names = (html) => {
  const subjects = html.match(/<div class="rk-(?:subject|roster)">(.*?)<\/div>/)?.[1] ?? "";
  return [...subjects.matchAll(/<strong>(.*?)<\/strong>/g)].map(([, name]) => name).join(", ") || undefined;
};
const noGrades = /rk-dcs|rk-warning|rk-verdict|rk-guidance|rk-notes|rk-ref|If applicable|vs\. Attempt|<details/;
const degrees = (html) => [...html.matchAll(/data-degree="([^"]+)"/g)].map(([, degree]) => degree);
const verdictTips = (html) => [...html.matchAll(/<td class="rk-result"[^>]*data-tooltip-text="([^"]+)"/g)].map(([, tip]) => tip);

function render(data, isContentVisible = true) {
  const container = { firstElementChild: new EventTarget() };
  const mount = { remove: () => { mount.removed = true; } };
  const placeholder = "Native placeholder";
  const content = { innerHTML: placeholder, prepend: (el) => { content.innerHTML = el.innerHTML + content.innerHTML; } };
  renderRecallCard({ ...data, getFlag: (scope, key) => {
    assert.equal(isContentVisible, true, "check visibility before reading the flag");
    return data.flags[scope][key];
  }, isContentVisible }, {
    ownerDocument: { createElement: () => container },
    querySelector: (s) => ({ ".docker-recall-mount": mount, ".message-content": content })[s],
  });
  const html = content.innerHTML;
  const notes = html.match(/<aside class="rk-notes">.*?<\/aside>/)?.[0] ?? "";
  return { html, verdicts: degrees(html), notes, removed: mount.removed };
}

function setup({ offer = { blocked: false, attempts: 0, hint: "" }, rolled = true, api = true, settings = {} } = {}) {
  const asked = [];
  const spent = [];
  const state = { ownTurn: true, turnKey: "t1", total: 3, spent: 0, attacks: 0, reaction: {} };
  const turn = {
    state: () => ({ ...state }), spend: async (_id, n) => { spent.push(n); state.spent += n; },
    ...(api ? { recallOffer: () => offer, recall: async (...ids) => { asked.push(ids); if (rolled instanceof Error) throw rolled; return rolled; } } : {}),
  };
  const actor = { id: "hero", uuid: "Actor.hero", isOwner: true, conditions: { active: [] }, items: new Map(), system: { actions: [] } };
  const combatant = { id: "c1", actorId: "hero", actor, isOwner: true, getFlag: () => undefined, setFlag: async () => {} };
  const warnings = [];
  globalThis.Hooks = { callAll: () => {} };
  globalThis.ui = { notifications: { warn: (m) => warnings.push(m) } };
  globalThis.game = {
    user: { isGM: false, targets: new Set([token]) },
    i18n: {
      format: (key) => key,
      localize: (key) => key.startsWith("PF2E_DOCKER.RecallCard.") ? en.RecallCard[key.split(".").at(-1)] : key,
    },
    modules: { get: (id) => (id === "pf2e-combater" ? { active: true, api: { turn } } : null) }, settings: { get: (_m, k) => settings[k] ?? true },
    combat: { started: true, round: 1, turn: 0, turns: [combatant], combatants: [combatant], combatant },
  };
  return { actor, asked, spent, warnings };
}

test("with one creature targeted Combater runs it, and it costs one action", async () => {
  const { actor, asked, spent } = setup();
  assert.equal(await recallInCombater(actor), true);
  assert.deepEqual(asked, [["Actor.hero", "Scene.s.Token.ogre"]]);
  assert.deepEqual(spent, [1]);
});

test("a question that was closed, or a roll that failed, costs nothing", async () => {
  for (const rolled of [false, new Error("no")]) {
    const { actor, spent } = setup({ rolled });
    assert.equal(await recallInCombater(actor), true);
    assert.deepEqual(spent, []);
  }
});

test("after a failed check nothing is rolled: it says why", async () => {
  const { actor, asked, warnings } = setup({ offer: { blocked: true, attempts: 1, hint: "Already failed" } });
  assert.equal(await recallInCombater(actor), true);
  assert.deepEqual(asked, []);
  assert.deepEqual(warnings, ["Already failed"]);
});

test("Recall Knowledge is one button, not one per skill", () => {
  const recall = { slug: "recall-knowledge", name: "Recall Knowledge", cost: 1, statistic: ["arcana", "nature"], traits: [] };
  const trip = { slug: "trip", name: "Trip", cost: 1, statistic: "athletics", traits: [] };
  assert.deepEqual(basicActionList([recall, trip]).map((a) => a.slug), ["recall-knowledge"]);
  assert.deepEqual(Object.keys(skillActionMap([recall, trip])), ["athletics"]);
});

test("without Combater's offer: one secret d20 for every knowledge skill and lore, for one action", async () => {
  const { actor, spent, asked } = setup({ offer: null });
  const posted = [];
  const skill = (label, mod, extra = {}) => ({ label, mod, rank: 1, ...extra });
  actor.name = "Kael";
  actor.skills = { arcana: skill("Arcana", 3), nature: skill("Nature <b>", 9), athletics: skill("Athletics", 14), "ale-lore": skill("Ale Lore", 5, { lore: true }) };
  game.pf2e = { actions: new Map([["recall-knowledge", { name: "Recall Knowledge", statistic: ["arcana", "nature"] }]]) };
  foundry.utils = { fromUuidSync: (uuid) => uuid === token.document.uuid ? token.document : null };
  const thrown = [];
  globalThis.Roll = class { constructor(formula) { this.formula = formula; } async evaluate({ allowInteractive = true } = {}) { thrown.push(allowInteractive); this.total = 12; return this; } };
  globalThis.ChatMessage = { implementation: {
    getSpeaker: () => ({}), getSpeakerActor: () => null, getWhisperRecipients: () => [{ id: "gm" }],
    create: async (data) => { posted.push(data); return data; },
  } };
  game.user.targets.clear();
  await recallKnowledge(actor);
  assert.equal(posted.length, 1);
  assert.deepEqual(thrown, [false], "a player who throws real dice, or types them in, would see the secret result");
  const [card] = posted;
  assert.deepEqual([card.blind, card.whisper, card.rolls.map((r) => r.formula)], [true, ["gm"], ["1d20"]]);
  const ungraded = render(card).html;
  assert.match(ungraded, /fa-lock" aria-hidden="true"><\/i> Secret/);
  assert.equal(names(ungraded), undefined);
  assert.match(ungraded, /Nature &lt;b&gt;.*rk-total">21<.*Arcana.*rk-total">15<.*Ale Lore.*rk-total">17</);
  assert.doesNotMatch(ungraded, /Nature <b>|Athletics/);
  assert.deepEqual(asked, []);
  assert.deepEqual(spent, [1]);
  game.user.isGM = true;
  game.user.targets.add(token);
  await recallKnowledge(actor);
  assert.equal(names(render(posted[1]).html), "Ogre", "the GM sees a non-gradeable name on a secret roll");
  assert.doesNotMatch(render(posted[1]).html, noGrades);
  await recallSomethingElse(actor);
  assert.deepEqual(cardOf(posted[2]), cardOf(card), "Something Else ignores selection");
  game.pf2e.settings = { metagame: { secretChecks: true } };
  game.user.isGM = false;
  await recallKnowledge(actor);
  assert.deepEqual([posted[3].blind, posted[3].whisper, thrown[3]], [undefined, undefined, true], "everyone's to see, so thrown like any other roll");
  assert.equal(names(render(posted[3]).html), "Ogre", "players see a non-gradeable name on a public roll");
  const spentBefore = spent.length;
  ui.notifications.info = () => {};
  await runUntracked(actor, () => recallKnowledge(actor));
  assert.equal(posted.length, 5, "untracked still posts the same roll");
  assert.equal(spent.length, spentBefore, "untracked spends no additional action");
});

const gm = { id: "gm", isGM: true };
const otherGM = { id: "otherGM", isGM: true };
const player = { id: "player", isGM: false };
const observer = { id: "observer", isGM: false };
const privateData = /GM-only-|Private|Scout|Guide|Base NPC name|Hidden name|\b(?:23|37|41|27|31|39)\b|tracks|verdict|relevant|dubious|unmistakable|Give (?:a|no|one) /i;
const escapedName = "Private &lt;Scout&gt; &amp; &quot;Guide&quot;";
const caption = `<p class="rk-warning" tabindex="0" data-tooltip-text="${en.RecallCard.ReferenceHint}">${en.RecallCard.Reference}</p>`;

function assertTotals(html) {
  assert.doesNotMatch(html, noGrades);
  assert.match(html, /Arcana.*rk-total">22<.*Nature.*rk-total">20<.*Sailing Lore.*rk-total">21</);
}

function cardSetup() {
  const settings = { rollNeededShared: false, secretRolls: [] };
  const { actor, spent } = setup({ offer: null, settings });
  const dice = [], options = [], resolved = [];
  let posted;
  const skill = (label, mod, lore = false) => ({ label, mod, lore, rank: 1, withRollOptions: (args) => {
    options.push([label, args]);
    return { check: { mod: mod + (args.target && label === "Nature" ? 1 : 0) } };
  } });
  actor.skills = { nature: skill("Nature", 9), arcana: skill("Arcana", 12), "sailing-lore": skill("Sailing Lore", 11, true) };
  const identificationDCs = {
    skills: ["nature"], standard: { progression: [23, 37] },
    lore: [{ progression: [41] }, { progression: [27, 31, 39] }],
  };
  const npc = { name: "Base NPC name", type: "npc", identificationDCs };
  const ogre = target("ogre", 'Private <Scout> & "Guide"', { actor: npc, playersCanSeeName: false });
  ogre.document.texture = { src: "tokens/GM-only-placed.webp" };
  npc.img = "actors/GM-only-portrait.webp";
  const ally = target("ally", "Ally <Alias>", { actor: { type: "character" } });
  const hidden = target("hidden", "Hidden name", { hidden: true });
  Object.defineProperty(ally.document, "texture", { get: () => {
    assert.ok(game.user.isGM, "the card must not even read placed token art for a player");
    return { src: "tokens/GM-only-ally.webp" };
  } });
  const documents = new Map([ogre, ally, hidden].map(({ document }) => [document.uuid, document]));
  const speaker = { scene: "s", token: "roller", actor: "base" };
  actor.token = { id: speaker.token };
  actor.itemTypes = { feat: [{ slug: "dubious-knowledge" }, { slug: "unmistakable-lore" }] };
  actor.synthetics = { tokenMarks: new Map([[ogre.document.uuid, new Set(["marked"])]]) };
  game.pf2e = { actions: new Map([["recall-knowledge", { name: "Recall Knowledge", statistic: ["arcana", "nature"] }]]),
    settings: { metagame: { secretChecks: true }, tokens: { nameVisibility: true } } };
  game.i18n.format = (key, values) => game.i18n.localize(key).replace(/\{(\w+)\}/g, (_, name) => values[name]);
  foundry.utils = { fromUuidSync: (uuid) => { resolved.push(uuid); return documents.get(uuid); } };
  foundry.helpers = { media: { ImageHelper: { hasImageExtension: (path) => path.endsWith(".webp") } } };
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate({ allowInteractive }) {
      dice.push(allowInteractive);
      game.user.targets = new Set([ally]);
      this.total = 10;
      return this;
    }
  };
  globalThis.ChatMessage = { implementation: {
    getSpeaker: ({ actor: source, token }) => { assert.equal(source, actor); assert.equal(token, actor.token); return speaker; },
    getSpeakerActor: (source) => { assert.ok(game.user.isGM); assert.deepEqual(source, speaker); return actor; },
    getWhisperRecipients: () => [gm, otherGM],
    create: async (data) => { posted = JSON.stringify(data); return data; },
  } };
  const roll = async (author, targets, use = recallKnowledge) => {
    game.user = { ...author, targets: new Set(targets) };
    posted = undefined;
    await use(actor);
    assert.ok(posted, "missing chat message");
    return JSON.parse(posted);
  };
  return { actor, npc, ogre, ally, hidden, documents, settings, roll, options, dice, resolved, spent };
}

function view(user, data) {
  game.user = { ...user, targets: new Set(), character: { itemTypes: { feat: [] } } };
  return render(data, !data.blind || data.whisper.includes(user.id));
}

test("one roll uses the original target and stores no private creature data", async () => {
  const { ogre, npc, roll, options, dice, spent } = cardSetup();
  const data = await roll(player, [ogre]);
  assert.doesNotMatch(JSON.stringify(data), privateData);
  const { rows, ...card } = cardOf(data);
  assert.deepEqual(card, { label: "Recall Knowledge", secret: false, targets: [ogre.document.uuid] });
  assert.deepEqual(rows.toSorted((a, b) => a.slug.localeCompare(b.slug)), [
    { slug: "arcana", label: "Arcana", mod: 12, rank: 1, lore: false },
    { slug: "nature", label: "Nature", mod: 10, rank: 1, lore: false },
    { slug: "sailing-lore", label: "Sailing Lore", mod: 11, rank: 1, lore: true },
  ]);
  assert.deepEqual(dice, [true]);
  assert.deepEqual(spent, [1]);
  assert.ok(options.some(([label, args]) => label === "Nature" && args.target === npc &&
    args.extraRollOptions.includes("action:recall-knowledge:nature") && args.extraRollOptions.includes("target:mark:marked")));
});

test("GMs see the same verdicts and feat notes after reloading a message", async () => {
  const { roll, ogre } = cardSetup();
  const data = await roll(player, [ogre]);
  const original = JSON.stringify(data);
  const gmView = view(gm, data);
  assert.equal(names(gmView.html), escapedName);
  assert.match(gmView.html, /<img[^>]*src="tokens\/GM-only-placed\.webp"/);
  assert.doesNotMatch(gmView.html, /GM-only-portrait/);
  assert.ok(gmView.html.includes(caption));
  assert.match(gmView.html, /aria-label=".*Skill DC: 23.*Broad Lore: 41.*Specific Lore: 27/);
  assert.match(gmView.html, /aria-label="[^"]*Skill DC: —.*Specific Lore: 39/);
  assert.deepEqual(gmView.verdicts, ["failure", "failure", "failure"]);
  assert.match(gmView.html, /<div id="[^"]+" class="rk-matrix" hidden>/);
  assert.match(gmView.notes, /Dubious Knowledge.*Unmistakable Lore/);
  const tips = verdictTips(gmView.html);
  assert.match(tips[0], /Nature\n\nDubious Knowledge: Give one true and one false answer/);
  assert.match(tips[1], /Sailing Lore · Broad Lore\n\nPF2E\.Check\.Result\.Degree\.Check\.criticalFailure → PF2E\.Check\.Result\.Degree\.Check\.failure \(Unmistakable Lore\)\./);
  assert.doesNotMatch(tips[2], /Broad Lore|Unmistakable Lore|→/);
  const late = view(otherGM, JSON.parse(original));
  assert.equal(names(late.html), escapedName);
  assert.deepEqual([late.verdicts, late.notes, verdictTips(late.html)], [gmView.verdicts, gmView.notes, tips]);
  assert.equal(JSON.stringify(data), original);
});

test("public rolls follow each viewer’s current sharing permissions without exposing GM notes", async () => {
  const { roll, ogre, settings } = cardSetup();
  for (const author of [player, gm]) {
    const data = await roll(author, [ogre]);
    const original = JSON.stringify(data);
    for (const enabled of [false, true, false]) {
      settings.rollNeededShared = enabled;
      for (const user of [player, observer]) {
        const { html, verdicts, notes } = view(user, data);
        if (enabled) {
          assert.ok(html.includes(caption));
          assert.doesNotMatch(html, /rk-art|GM-only-|Private|Scout|Guide|Base NPC name|rk-ref|GM note|Dubious Knowledge|Unmistakable Lore|Give /i);
          assert.deepEqual(verdicts, ["failure", "criticalFailure", "failure"]);
          assert.deepEqual(verdictTips(html), [
            "PF2E.Check.Result.Degree.Check.failure\nNature",
            "PF2E.Check.Result.Degree.Check.criticalFailure\nSailing Lore · Broad Lore",
            "PF2E.Check.Result.Degree.Check.failure\nSailing Lore · Specific Lore",
          ]);
          assert.equal(notes, "");
        } else {
          assertTotals(html);
          assert.doesNotMatch(html, privateData);
        }
      }
      assert.equal(JSON.stringify(data), original);
    }
  }
});

test("blind rolls never resolve targets for players, even with DC sharing enabled", async () => {
  const { roll, ogre, settings, dice, resolved } = cardSetup();
  for (const override of [false, true]) {
    game.pf2e.settings.metagame.secretChecks = override;
    settings.secretRolls = override ? ["action:recall-knowledge"] : [];
    for (const author of [player, gm]) {
      const data = await roll(author, [ogre]);
      assert.deepEqual([data.blind, data.whisper, dice.at(-1)], [true, [gm.id, otherGM.id], false]);
      assert.doesNotMatch(JSON.stringify(data), privateData);
      resolved.length = 0;
      for (const shared of [false, true]) {
        settings.rollNeededShared = shared;
        for (const user of [player, observer]) {
          const { html, removed } = view(user, data);
          assert.equal(removed, true);
          assert.equal(html, "Native placeholder");
        }
      }
      assert.deepEqual(resolved, []);
      assert.match(view(gm, data).notes, /Dubious Knowledge/);
      assert.ok(view(otherGM, data).html.includes(caption));
    }
  }
});

test("rosters respect hidden tokens and changes to name visibility", async () => {
  const { roll, ogre, ally, hidden } = cardSetup();
  const multi = await roll(gm, [ally, hidden, ogre]);
  assert.doesNotMatch(JSON.stringify(multi), privateData);
  assert.equal(names(view(gm, multi).html), `Ally &lt;Alias&gt;, Hidden name, ${escapedName}`);
  const playerMulti = view(observer, multi).html;
  assert.equal(names(playerMulti), "Ally &lt;Alias&gt;");
  assert.match(playerMulti, /fa-crosshairs.*Multiple targets selected\./);
  assert.doesNotMatch(playerMulti, /GM-only-|<img|\+\d+ more/);
  assert.doesNotMatch(playerMulti, noGrades);
  const allWithheld = view(observer, await roll(player, [hidden, ogre])).html;
  assert.match(allWithheld, /Multiple targets selected\./);
  assert.doesNotMatch(allWithheld, /rk-roster|rk-art|\+\d+ more/);
  ogre.document.playersCanSeeName = true;
  assert.equal(names(view(observer, multi).html), `Ally &lt;Alias&gt;, ${escapedName}`);
  ogre.document.playersCanSeeName = false;
  game.pf2e.settings.tokens.nameVisibility = false;
  assert.equal(names(view(observer, multi).html), `Ally &lt;Alias&gt;, ${escapedName}`);
});

test("multiple targets stay ungraded after a token disappears", async () => {
  const { roll, ogre, npc, documents } = cardSetup();
  const second = target("second", "Second NPC", { actor: npc });
  documents.set(second.document.uuid, second.document);
  const data = await roll(gm, [ogre, second]);
  const twoNPCs = view(gm, data).html;
  assert.equal(names(twoNPCs), `${escapedName}, Second NPC`);
  assert.match(twoNPCs, /Multiple targets selected\./);
  assert.doesNotMatch(twoNPCs, noGrades);
  documents.delete(second.document.uuid);
  const oneLeft = view(gm, data).html;
  assert.equal(names(oneLeft), escapedName);
  assert.match(oneLeft, /Multiple targets selected\./);
  assert.doesNotMatch(oneLeft, noGrades);
  const missingSlot = await roll(player, [ogre, { document: {} }]);
  assert.deepEqual(cardOf(missingSlot).targets, [ogre.document.uuid, null]);
  const missing = view(gm, missingSlot).html;
  assert.match(missing, /Multiple targets selected\./);
  assert.doesNotMatch(missing, noGrades);
});

test("roster overflow counts only names visible to the viewer", async () => {
  const { roll, ally, hidden, ogre, documents } = cardSetup();
  const extra = Array.from({ length: 5 }, (_, i) => target(`extra${i}`, `Name ${i}`));
  for (const { document } of extra) documents.set(document.uuid, document);
  assert.doesNotMatch(view(gm, await roll(gm, [ally, ...extra.slice(0, 3)])).html, /\+\d+ more/);
  const many = await roll(gm, [ally, hidden, ogre, ...extra]);
  assert.match(view(gm, many).html, /\+4 more/);
  assert.match(view(observer, many).html, /\+2 more/);
  assert.equal(names(view(observer, many).html), "Ally &lt;Alias&gt;, Name 0, Name 1, Name 2, Name 3, Name 4");
});

test("a PC gets totals and a GM-only explanation", async () => {
  const { roll, ally } = cardSetup();
  const pc = await roll(gm, [ally]);
  const html = view(gm, pc).html;
  assert.match(html, /Skill totals only\.<\/b> This target is a player character\./);
  assert.doesNotMatch(view(player, pc).html, /player character|GM-only-|<img/);
  assert.doesNotMatch(html, noGrades);
});

test("Something Else ignores target bonuses and marks", async () => {
  const { roll, ogre, options } = cardSetup();
  const data = await roll(player, [ogre], recallSomethingElse);
  assert.deepEqual(cardOf(data).targets, []);
  assert.equal(cardOf(data).rows.find((row) => row.slug === "nature").mod, 9);
  for (const [, args] of options) {
    assert.equal(args.target, undefined);
    assert.deepEqual(args.extraRollOptions, ["action:recall-knowledge", "skill-check"]);
  }
  assert.doesNotMatch(view(gm, data).html, noGrades);
});

test("a missing speaker disables feat notes but not the comparison", async () => {
  const { roll, ogre } = cardSetup();
  const data = await roll(player, [ogre]);
  ChatMessage.implementation.getSpeakerActor = () => null;
  const { html, notes } = view(gm, data);
  assert.ok(html.includes(caption));
  assert.equal(notes, "");
  assert.equal(view(gm, { ...data, speaker: undefined }).notes, "");
});

test("token names and artwork reflect current permissions", async () => {
  const { roll, ogre, settings } = cardSetup();
  const data = await roll(player, [ogre]);
  ogre.document.name = "Renamed alias";
  assert.equal(names(view(gm, data).html), "Renamed alias");
  ogre.document.playersCanSeeName = true;
  const namedPlain = view(observer, data).html;
  assertTotals(namedPlain);
  assert.equal(names(namedPlain), "Renamed alias");
  assert.match(namedPlain, /fa-crosshairs/);
  assert.doesNotMatch(namedPlain, /<img|GM-only-/);
  settings.rollNeededShared = true;
  const shared = view(observer, data).html;
  assert.equal(names(shared), "Renamed alias");
  assert.ok(shared.includes(caption));
  assert.doesNotMatch(shared, /<img|GM-only-/);
  for (const src of ["unsupported.webm", "javascript:bad.webp", "http://[broken.webp", null]) {
    ogre.document.texture.src = src;
    const html = view(gm, data).html;
    assert.match(html, /fa-crosshairs/);
    assert.doesNotMatch(html, /<img|GM-only-portrait/);
  }
  ogre.document.hidden = true;
  assert.equal(names(view(observer, data).html), undefined);
});

test("an NPC with no usable DCs keeps its name and totals", async () => {
  const { roll, ogre, npc, settings } = cardSetup();
  const data = await roll(player, [ogre]);
  ogre.document.name = "Scout";
  ogre.document.playersCanSeeName = true;
  settings.rollNeededShared = true;
  npc.identificationDCs = { skills: ["nature"], standard: { progression: [null] } };
  const unresolved = view(observer, data).html;
  assertTotals(unresolved);
  assert.equal(names(unresolved), "Scout");
  assert.doesNotMatch(unresolved, /No identification DCs|Skill totals only/);
  const gmUnresolved = view(gm, data).html;
  assertTotals(gmUnresolved);
  assert.equal(names(gmUnresolved), "Scout");
  assert.match(gmUnresolved, /No identification DCs available for these skills/);
});

test("only posted skills with usable tracks enable target options, including Starfinder Computers", async () => {
  const { actor, npc, ogre, roll, options } = cardSetup();
  actor.skills.computers = { label: "Computers", mod: 6, rank: 1 };
  npc.identificationDCs = { skills: ["computers"], standard: { progression: [23, null] } };

  for (const [system, progression, graded] of [["pf2e", [23, null], false], ["sf2e", [null], false], ["sf2e", [23, null], true]]) {
    game.system = { id: system };
    npc.identificationDCs.standard.progression = progression;
    options.length = 0;
    const data = await roll(player, [ogre]);
    for (const [, args] of options) {
      assert.equal(args.target, graded ? npc : undefined);
      assert.equal(args.extraRollOptions.includes("target:mark:marked"), graded);
    }
    const { html, verdicts } = view(gm, data);
    if (graded) {
      assert.deepEqual(verdicts, ["failure"]);
      assert.match(html, /rk-check" data-rk-row="0"><th scope="row">Computers/);
    } else {
      assert.doesNotMatch(html, noGrades);
      assert.match(html, /Nature.*rk-total">19</);
    }
  }
  const normal = await roll(player, []);
  assert.match(view(gm, normal).html, /<th scope="row">Computers<\/th>/);
});

test("deleted or inaccessible tokens fall back to totals", async () => {
  const { roll, ogre, documents, settings } = cardSetup();
  settings.rollNeededShared = true;
  const data = await roll(player, [ogre]);
  documents.set(ogre.document.uuid, { ...ogre.document, documentName: "Actor" });
  assertTotals(view(observer, data).html);
  documents.delete(ogre.document.uuid);
  for (const user of [gm, observer]) {
    const html = view(user, data).html;
    assertTotals(html);
    assert.equal(names(html), undefined);
  }
  foundry.utils.fromUuidSync = () => { throw new Error("Inaccessible document"); };
  const inaccessible = view(gm, data).html;
  assertTotals(inaccessible);
  assert.match(inaccessible, /original target is no longer available/);
});

test("old and invalid token references never reach the resolver", async () => {
  const { roll, ogre, resolved } = cardSetup();
  const data = await roll(player, [ogre]);
  const old = cardOf(data);
  delete old.targets;
  old.target = { name: "Old target", tracks: [[99]], key: "abcdefghijklmnop" };
  const legacy = view(gm, data).html;
  assertTotals(legacy);
  assert.equal(names(legacy), undefined);
  old.targets = ["Compendium.foo.bar", null, { uuid: ogre.document.uuid }];
  assertTotals(view(gm, data).html);
  assert.deepEqual(resolved, []);
});

test("malformed rows and invalid d20 totals leave native chat intact", async () => {
  const { roll, ogre, resolved } = cardSetup();
  const data = await roll(player, [ogre]);
  assert.equal(view(gm, { ...data, rolls: [] }).html, "Native placeholder");
  for (const total of [0, 21, 3.5, null, "10"]) {
    assert.equal(view(gm, { ...data, rolls: [{ total }] }).html, "Native placeholder");
  }
  const card = cardOf(data);
  const [row] = card.rows;
  for (const rows of [null, [null], [{ ...row, mod: NaN }], [{ ...row, label: 1 }], [{ ...row, lore: "false" }]]) {
    card.rows = rows;
    assert.equal(view(gm, data).html, "Native placeholder");
  }
  assert.deepEqual(resolved, []);
});

test("otherwise Docker rolls it itself", async () => {
  assert.equal(await recallInCombater(setup({ api: false }).actor), false, "an older Combater");
  assert.equal(await recallInCombater(setup({ offer: null }).actor), false, "not offered for this creature");
  assert.equal(await recallInCombater(setup({ settings: { targetIntelEnabled: false } }).actor), false);
  const { actor } = setup();
  game.user.targets = new Set([token, { document: { uuid: "x" } }]);
  assert.equal(await recallInCombater(actor), false, "about which of the two?");
});

test("the card's button is off once the creature can't be recalled any more", () => {
  setup({ api: false });
  const ogre = { name: "Ogre", visible: true, document: { playersCanSeeName: true }, actor: { type: "npc", system: { attributes: { hp: { value: 1, max: 2 } } }, conditions: { active: [] }, saves: {} } };
  const html = (recallBlocked) => cardHtml(cardView(ogre, { user: { isGM: false }, recall: true, recallBlocked }), (k) => k);
  assert.match(html("Already failed"), /data-card="recall"[^>]* disabled data-tooltip="Already failed"/);
  assert.doesNotMatch(html(""), /data-card="recall"[^>]*disabled/);
});

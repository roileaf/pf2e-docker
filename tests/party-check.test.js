// A secret party check must not show dice: no chat card per roll, and no thrown or typed-in dice.
import test from "node:test";
import assert from "node:assert/strict";
import { heroReroll, rollPartyCheck } from "../scripts/foundry/gm.js";

test("secret party checks roll blind, without cards, and whisper one result to the GMs", async () => {
  const asked = [];
  const cards = [];
  const member = { id: "ed", name: "Ed", system: { resources: { heroPoints: { value: 1, max: 3 } } }, perception: { label: "Perception", roll: async (options) => { asked.push(options); return { total: 17, dice: [{ total: 9 }], degreeOfSuccess: 2 }; } } };
  const users = [{ id: "gm", isGM: true }, { id: "p1", isGM: false }];
  globalThis.game = { i18n: { localize: (key) => key, format: (key) => key }, users };
  globalThis.ChatMessage = { create: async (data) => cards.push(data) };
  const results = await rollPartyCheck([member], "perception", { dc: 15 });
  assert.equal(asked[0].messageMode, "blind");
  assert.equal(asked[0].createMessage, false);
  assert.deepEqual(asked[0].dc, { value: 15 });
  assert.deepEqual(results, [{ actorId: "ed", name: "Ed", hero: true, mod: 8, total: 17, die: 9, degree: 2 }]);
  assert.equal(cards.length, 1);
  assert.match(cards[0].content, /<td class="docker-check-name">Ed<\/td><td class="docker-check-mod"><span>\+8<\/span><\/td>/, "each one's modifier beside the total");
  assert.match(cards[0].content, /<tr class="docker-success" data-actor="ed">[\s\S]*data-docker-hero="ed"/, "a hero point reroll for each one with hero points");
  assert.deepEqual(cards[0].flags["pf2e-docker"].partyCheck, { title: "PF2E_DOCKER.Gm.SecretCheck", slug: "perception", dc: 15, results });
  assert.deepEqual(cards[0].whisper, ["gm"]);
  assert.equal(cards[0].rolls, undefined);
});

test("a hero point rerolls one member's secret check: the point is spent, the new roll stands, once", async () => {
  const totals = [9, 23];
  const updates = [];
  const warned = [];
  const ed = { id: "ed", name: "Ed", system: { resources: { heroPoints: { value: 2, max: 3 } } }, perception: { label: "Perception", roll: async () => { const total = totals.shift(); return { total, dice: [{ total: total - 8 }], degreeOfSuccess: total >= 15 ? 2 : 1 }; } }, update: async (data) => updates.push(data) };
  const flat = { id: "flat", name: "Flat", system: { resources: { heroPoints: { value: 0, max: 3 } } } };
  globalThis.game = { user: { isGM: true }, i18n: { localize: (key) => key, format: (key) => key }, users: [], actors: new Map([["ed", ed], ["flat", flat]]) };
  globalThis.ui = { notifications: { warn: (text) => warned.push(text) } };
  const cards = [];
  globalThis.ChatMessage = { create: async (data) => cards.push(data) };
  await rollPartyCheck([ed], "perception", { dc: 15 });
  let flag = cards[0].flags["pf2e-docker"].partyCheck;
  const message = {
    id: "m1",
    getFlag: () => flag,
    update: async (data) => { flag = { ...flag, results: data["flags.pf2e-docker.partyCheck.results"] }; message.content = data.content; },
  };
  await heroReroll(message, "ed");
  assert.deepEqual(updates, [{ "system.resources.heroPoints.value": 1 }]);
  assert.equal(flag.results[0].total, 23);
  assert.equal(flag.results[0].was, 9);
  assert.equal(flag.results[0].rerolled, true);
  assert.match(message.content, /docker-check-rerolled[\s\S]*<s>9<\/s>/);
  assert.doesNotMatch(message.content, /data-docker-hero/, "only once");
  await heroReroll(message, "ed");
  assert.equal(updates.length, 1, "no second reroll");
  flag = { ...flag, results: [...flag.results, { actorId: "flat", name: "Flat", hero: true, mod: 5, total: 12, die: 7, degree: 1 }] };
  await heroReroll(message, "flat");
  assert.deepEqual(warned, ["PF2E_DOCKER.Gm.NoHeroPoints"]);
  delete globalThis.ui;
});

test("with the eye open, a party check is asked for in the chat, for everyone, as an inline check to roll", async () => {
  const cards = [];
  const member = { name: "Ed", skills: { stealth: { label: "Stealth" } } };
  globalThis.game = { i18n: { localize: (key) => key, format: (key, data) => `${key}:${data.check}` }, users: [] };
  globalThis.ChatMessage = { create: async (data) => cards.push(data) };
  const { promptPartyCheck, partyPromptHtml } = await import("../scripts/foundry/gm.js");
  await promptPartyCheck([member], "stealth", { dc: 18 });
  assert.equal(cards.length, 1);
  assert.equal(cards[0].whisper, undefined, "everyone sees it");
  assert.match(cards[0].content, /@Check\[stealth\|dc:18\]/);
  assert.match(cards[0].content, /PromptCheck:Stealth/);
  assert.match(partyPromptHtml("Perception", "perception"), /@Check\[perception\]/, "no DC, none asked");
});

test("the eye on the strip is a button: crossed out for secret checks, open for a prompt in the chat", async () => {
  globalThis.foundry ??= { applications: { api: { ApplicationV2: class {} } } };
  const { checksHtml, lockHtml } = await import("../scripts/ui/party.js");
  const tr = (key) => key;
  assert.match(checksHtml(tr, {}, "xp", true), /<button type="button" class="docker-pc-mode" data-check-mode aria-pressed="true"[^>]*><i class="fa-solid fa-eye-slash"><\/i><\/button>/);
  const open = checksHtml(tr, {}, "xp", false);
  assert.match(open, /class="docker-pc docker-pc-prompt"/);
  assert.match(open, /<i class="fa-solid fa-eye"><\/i>/);
  // The eye says which way they roll; the checks themselves carry no tooltip that repeats it.
  assert.match(open, /data-check-mode[^>]*data-tooltip="PromptHint/);
  assert.match(open, /data-check="perception">/);
  assert.match(lockHtml(false, tr), /<button type="button" class="docker-party-lock" data-party-lock aria-pressed="false"[^>]*><i class="fa-solid fa-lock-open">/);
  assert.match(lockHtml(true, tr), /class="docker-party-lock" data-party-lock aria-pressed="true".*fa-lock"/);
  // The strip keeps its three rows: the lock is never one of its buttons.
  assert.doesNotMatch(checksHtml(tr, {}, "xp", true), /data-party-lock/);
});

test("the lock sits on the panel's corner, with or without the GM's strip", async () => {
  const { partyHtml } = await import("../scripts/ui/party.js");
  const tr = (key) => key;
  const member = { id: "a", name: "Ed", img: "", health: null, conditions: [], note: "", active: false, onScene: true, away: "", owner: false, own: false, stats: null };
  assert.match(partyHtml([member], tr, { lock: false }), /^<button[^>]*data-party-lock/);
  assert.match(partyHtml([member], tr, { lock: true, checks: true }), /^<button[^>]*data-party-lock[^>]*>.*?<\/button><div class="docker-pc/s);
  assert.match(partyHtml([], tr, { lock: false, checks: true, hidden: true }), /^<button[^>]*data-party-lock[\s\S]*docker-pc/);
  assert.doesNotMatch(partyHtml([member], tr, {}), /data-party-lock/);
});

test("beside the dock the frames hide their lock, over the rule that draws it", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
  // The lock is drawn by an id rule; a class-only rule would lose to it and the lock would stay.
  assert.match(css, /#pf2e-docker-party \.docker-party-lock \{[^}]*display: grid/);
  assert.match(css, /#pf2e-docker-party\.docker-beside-dock \.docker-party-lock \{ display: none; \}/);
});

// A secret party check must not show dice: no chat card per roll, and no thrown or typed-in dice.
import test from "node:test";
import assert from "node:assert/strict";
import { rollPartyCheck } from "../scripts/foundry/gm.js";

test("secret party checks roll blind, without cards, and whisper one result to the GMs", async () => {
  const asked = [];
  const cards = [];
  const member = { name: "Ed", perception: { label: "Perception", roll: async (options) => { asked.push(options); return { total: 17, dice: [{ total: 9 }], degreeOfSuccess: 2 }; } } };
  const users = [{ id: "gm", isGM: true }, { id: "p1", isGM: false }];
  globalThis.game = { i18n: { localize: (key) => key, format: (key) => key }, users };
  globalThis.ChatMessage = { create: async (data) => cards.push(data) };
  const results = await rollPartyCheck([member], "perception", { dc: 15 });
  assert.equal(asked[0].messageMode, "blind");
  assert.equal(asked[0].createMessage, false);
  assert.deepEqual(asked[0].dc, { value: 15 });
  assert.deepEqual(results, [{ name: "Ed", total: 17, die: 9, degree: 2 }]);
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0].whisper, ["gm"]);
  assert.equal(cards[0].rolls, undefined);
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
  const { checksHtml, partyHeadHtml } = await import("../scripts/ui/party.js");
  const tr = (key) => key;
  assert.match(checksHtml(tr, {}, "xp", true), /<button type="button" class="docker-pc-mode" data-check-mode aria-pressed="true"[^>]*><i class="fa-solid fa-eye-slash"><\/i><\/button>/);
  const open = checksHtml(tr, {}, "xp", false);
  assert.match(open, /class="docker-pc docker-pc-prompt"/);
  assert.match(open, /<i class="fa-solid fa-eye"><\/i>/);
  assert.match(open, /data-check="perception" data-tooltip="PromptHint"/);
  assert.match(partyHeadHtml(false, tr), /<span class="docker-party-grip"[^>]*><i class="fa-solid fa-grip-lines"><\/i><\/span><button type="button" class="docker-party-lock" data-party-lock aria-pressed="false"[^>]*><i class="fa-solid fa-lock-open">/);
  assert.match(partyHeadHtml(true, tr), /docker-party-head docker-locked.*fa-lock"/);
});

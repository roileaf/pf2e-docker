// Counteracting something already there, step by step: the player picks what on whom, the GM gives its rank and DC, and
// only then is the spell cast and the check rolled. For Dispel Magic, Cleanse Affliction, Clear Mind, Sound Body and Sure
// Footing from the dock, the Counteract button on the chat card of any spell, feat or item that counteracts, and anything
// else from the dock's search. Also the other way round: something that has to counteract what protects a creature.
import { I18N } from "../constants.js";
import { COUNTERACT_SPELLS, counterNumbers, counterScope, rankOfLevel } from "../domain/counter.js";
import { askGm } from "../foundry/counter.js";
import { counterChecks, counterDcs, counterSource, counterTargets, counterUse, rollAgainst, rollCounteract } from "../foundry/counteract.js";
import { signed } from "../foundry/actor-data.js";
import { askWhichSpell } from "./counter-window.js";
import { esc } from "./dock-view.js";
import { openWindow } from "./hero-windows.js";

const text = (group) => (key, data) => (data ? game.i18n.format(`${I18N}.${group}.${key}`, data) : game.i18n.localize(`${I18N}.${group}.${key}`));
const say = text("Counteract");
const common = text("Counter");
const icon = (name) => `<i class="fa-solid fa-${name}"></i>`;
const label = (words) => `<div class="docker-ha-bar"><span class="docker-ha-label">${esc(words)}</span></div>`;
const cancel = (words) => `<span class="docker-ha-grow"></span><button type="button" data-hc="close">${esc(words)}</button>`;
const hint = (words) => (words ? `<p class="docker-counter-hint">${esc(words)}</p>` : "");
const chip = (kind, key, on, name, { img = "", sign = "", small = "" } = {}) => `<button type="button" class="dmw-cond${on ? " docker-on" : ""}" data-hc="${kind}" data-key="${esc(key)}" aria-pressed="${on}">${img ? `<img src="${esc(img)}" alt="">` : sign ? icon(sign) : ""}<span>${esc(name)}${small ? `<small>${esc(small)}</small>` : ""}</span></button>`;
const RANKS = { min: 0, max: 13 };
const whole = (value) => (String(value ?? "").trim() === "" || !Number.isInteger(Number(value)) ? null : Number(value));

/** The GM's window: its rank and DC. Resolves to { name, rank, dc, worse }, or null when declined. */
function askWhatItIs(request) {
  const known = counterSource(request.uuid);
  const state = { name: known?.name ?? "", rank: String(known?.rank ?? ""), dc: String(known?.dc ?? "") };
  const numbers = () => counterNumbers(state.rank, state.dc, RANKS);
  // A condition was picked: the effect it comes from is news to the GM.
  const cause = known && request.what && known.name !== request.what ? known.name : "";
  const about = [cause, known?.from ? say("From", { name: known.from }) : ""].filter(Boolean).join(" · ");
  return new Promise((resolve) => {
    let answer = null;
    const win = openWindow(`counter-ask-${request.actor}`, {
      title: say("AskTitle", { name: request.name }),
      cls: "docker-counter-window",
      aside: true,
      draw: () => ({
        body: `${label(say("WhatIsIt"))}
          ${known ? `<div class="docker-counter-what"><b>${esc(request.what ?? known.name)}</b>${about ? `<small>${esc(about)}</small>` : ""}</div>` : `<div class="docker-counter-numbers docker-counter-one"><label>${esc(say("Name"))}<input type="text" name="name" value="${esc(state.name)}"></label></div>`}
          ${hint(say(request.who ? "AskWith" : "AskAlone", { by: request.by, rank: request.rank, who: request.who }))}
          <div class="docker-counter-numbers"><label>${esc(say("Rank"))}<input type="number" name="rank" min="${RANKS.min}" max="${RANKS.max}" value="${esc(state.rank)}"></label><label>${esc(say("Dc"))}<input type="number" name="dc" min="1" value="${esc(state.dc)}"></label></div>
          ${known?.worse ? `<p class="docker-ha-note">${esc(common("Worse"))}</p>` : ""}
          ${hint(`${say("LevelHint")} ${game.user.id === request.user ? "" : say("TheySee")}`.trim())}`,
        foot: `${cancel(common("Decline"))}<button type="button" class="docker-hc-go" data-hc="go"${numbers() ? "" : " disabled"}>${icon("check")}${esc(common("Allow"))}</button>`,
      }),
      onOpen: ({ box }, signal) => box.addEventListener("input", (event) => {
        state[event.target.name] = event.target.value;
        box.querySelector('[data-hc="go"]').disabled = !numbers();
      }, { signal }),
      onClick: () => {
        answer = { name: state.name.trim() || say("Something"), worse: Boolean(known?.worse), ...numbers() };
        win.close();
      },
      onClose: () => resolve(answer),
    });
  });
}

/** The GM's window for something that has to counteract what protects a creature: its rank and modifier. The GM rolls. */
function askWhatComes(request) {
  const state = { name: "", rank: "", mod: "" };
  const incoming = () => {
    const [rank, mod] = [whole(state.rank), whole(state.mod)];
    return rank === null || rank < RANKS.min || rank > RANKS.max || mod === null ? null : { name: state.name.trim() || say("TheEffect"), rank, mod };
  };
  return new Promise((resolve) => {
    let answer = null;
    const win = openWindow(`counter-ask-${request.actor}`, {
      title: say("AgainstAsk", { name: request.name }),
      cls: "docker-counter-window",
      aside: true,
      draw: () => ({
        body: `${label(say("WhatIsIt"))}
          <div class="docker-counter-numbers docker-counter-one"><label>${esc(say("Name"))}<input type="text" name="name" value="${esc(state.name)}"></label></div>
          ${hint(say("AgainstWith", { by: request.by, rank: request.rank, dc: request.dc }))}
          <div class="docker-counter-numbers"><label>${esc(say("Rank"))}<input type="number" name="rank" min="${RANKS.min}" max="${RANKS.max}" value="${esc(state.rank)}"></label><label>${esc(say("ItsModifier"))}<input type="number" name="mod" value="${esc(state.mod)}"></label></div>
          ${hint(`${say("LevelHint")} ${say("ModifierHint")}`)}`,
        foot: `${cancel(common("Decline"))}<button type="button" class="docker-hc-go" data-hc="go"${incoming() ? "" : " disabled"}>${icon("dice-d20")}${esc(say("Roll"))}</button>`,
      }),
      onOpen: ({ box }, signal) => box.addEventListener("input", (event) => {
        state[event.target.name] = event.target.value;
        box.querySelector('[data-hc="go"]').disabled = !incoming();
      }, { signal }),
      onClick: (_button, event) => {
        answer = { done: true };
        void rollAgainst(fromUuidSync(request.actor), request.name, incoming(), { by: request.by, rank: request.rank, dc: request.dc }, event);
        win.close();
      },
      onClose: () => resolve(answer),
    });
  });
}

/** The GM's side of all of it: which spell is countered, what something is up against, or what comes at a creature. */
export const askCounter = (request) => ({ effect: askWhatItIs, against: askWhatComes }[request.kind] ?? askWhichSpell)(request);

/** The player's window: what, on whom and, when `use` leaves it open, with what. Resolves to that, or null when closed. */
function pickWhat(actor, use) {
  const { scope } = use;
  const people = counterTargets(actor, scope);
  const checks = use.checks ?? [];
  const state = {
    who: (people.find((p) => p.things.length) ?? people[0])?.id ?? null,
    what: undefined,
    // Several at once, one check for each: what is left out. Else all there is.
    not: new Set(),
    check: checks[0]?.key ?? "number",
    rank: String(use.rank),
    mod: "",
  };
  const who = () => people.find((p) => p.id === state.who) ?? null;
  const things = () => who()?.things ?? [];
  // Undefined: not picked yet, so what set it off, or the first thing there is. Null: something else.
  const what = () => {
    if (state.what === null) return null;
    if (scope.cast && (state.what === undefined || state.what === "cast")) return TRIGGER;
    return things().find((_, i) => String(i) === state.what) ?? things()[0] ?? null;
  };
  const picked = () => {
    const several = use.repeat && state.what !== null && what() !== TRIGGER ? things().filter((_, i) => !state.not.has(String(i))) : [];
    return several.length ? several : [what()];
  };
  const source = () => {
    if (use.check) return { by: use.by, rank: use.rank, check: use.check, mod: use.check.mod };
    const rank = whole(state.rank);
    if (rank === null || rank < RANKS.min || rank > RANKS.max) return null;
    if (state.check !== "number") return { by: use.by, rank, ...checks.find((c) => c.key === state.check) };
    const mod = whole(state.mod);
    return mod === null ? null : { by: use.by, rank, mod, label: say("Modifier") };
  };
  const pick = (key) => {
    const listed = key !== "" && key !== "cast";
    // Coming back to the list from something else: as it was left.
    const back = state.what === null || what() === TRIGGER;
    if (use.repeat && listed && !back && things().length > 1) {
      if (state.not.has(key)) state.not.delete(key);
      else if (picked().length > 1) state.not.add(key);
    }
    state.what = key === "" ? null : key;
  };
  const go = () => `${icon("dice-d20")}${esc(say(use.cast ? (use.check ? "Cast" : "Use") : "Roll"))} ${source() ? esc(signed(source().mod)) : ""}`;
  return new Promise((resolve) => {
    let answer = null;
    const win = openWindow("counteract", {
      title: use.title,
      cls: "docker-counter-window",
      draw: () => {
        const at = who();
        const chosen = picked();
        const rows = things().map((thing, i) => chip("what", i, chosen.includes(thing), thing.name, { img: thing.img })).join("");
        const trigger = chosen[0] === TRIGGER;
        const about = trigger ? say("TriggerHint") : chosen[0] ? several(chosen) || (scope.kind === "condition" ? say("Natural") : "") : scope.kind === "spell" ? say("Item") : say("ElseHint");
        return {
          body: `${trigger && !people.length ? "" : people.length ? `${label(say("Who"))}<div class="dmw-conds">${people.map((p) => chip("who", p.id, p === at, p.name, { img: p.img })).join("")}</div>` : hint(say("Nobody"))}
            ${label(say("What"))}
            <div class="dmw-conds">${scope.cast ? chip("what", "cast", trigger, say("Trigger"), { sign: "bolt" }) : ""}${rows}${chip("what", "", !chosen[0], say(scope.kind === "spell" ? "ElseMagic" : "Else"), { sign: "question" })}</div>
            ${at && !trigger && !at.things.length ? hint(say("Nothing", { name: at.name })) : ""}${hint(about)}${use.stage ? hint(say("Stage")) : ""}
            ${use.check ? "" : `${label(say("With"))}<div class="dmw-conds">${checks.map((c) => chip("with", c.key, c.key === state.check, c.label, { small: signed(c.mod) })).join("")}${use.fixed ? "" : chip("with", "number", state.check === "number", say("OwnNumber"), { sign: "pen" })}</div>
            <div class="docker-counter-numbers"><label>${esc(say("OwnRank"))}<input type="number" name="rank" min="${RANKS.min}" max="${RANKS.max}" value="${esc(state.rank)}"></label>${state.check === "number" ? `<label>${esc(say("Modifier"))}<input type="number" name="mod" value="${esc(state.mod)}"></label>` : ""}</div>`}`,
          foot: `${cancel(common("Cancel"))}<button type="button" class="docker-hc-go" data-hc="go"${source() ? "" : " disabled"}>${go()}</button>`,
        };
      },
      onOpen: ({ box }, signal) => box.addEventListener("input", (event) => {
        state[event.target.name] = event.target.value;
        const button = box.querySelector('[data-hc="go"]');
        button.disabled = !source();
        button.innerHTML = go();
      }, { signal }),
      onClick: (button, event) => {
        const { hc, key } = button.dataset;
        if (hc === "go") {
          answer = { source: source(), who: who()?.name ?? "", whats: picked(), event };
          return win.close();
        }
        if (hc === "who") Object.assign(state, { who: key, what: state.what === "cast" ? "cast" : undefined, not: new Set() });
        else if (hc === "what") pick(key);
        else state.check = key;
        win.redraw();
      },
      onClose: () => resolve(answer),
    });
  });
}

// What set it off, a spell just cast most often, in place of something already on a creature.
const TRIGGER = { trigger: true };
const several = (chosen) => (chosen.length > 1 ? say("Each", { n: chosen.length }) : "");

// Who is waiting for the GM: a second click doesn't start again.
const waiting = new Set();

/**
 * Opens the window for `use`: { by, title, rank, scope, check | checks, fixed, stage, repeat, cast }. `cast()` runs once the GM
 * has answered, before the roll; null from it (no slot left) ends it there. False when there is no GM to ask.
 */
function openCounteract(actor, use, run = counteract) {
  if (!game.user.isGM && !game.users.activeGM) return false;
  if (!waiting.has(actor.uuid)) void run(actor, use);
  return true;
}

/** Asks the GM, one request after another. The answers to go on with; empty when declined or there is no GM any more. */
async function ask(actor, requests) {
  waiting.add(actor.uuid);
  const answers = [];
  const notice = game.user.isGM ? null : ui.notifications.info(say("Waiting"), { permanent: true });
  try {
    for (const request of requests) {
      const answer = await askGm({ actor: actor.uuid, user: game.user.id, name: actor.name, ...request }, askCounter);
      if (answer === undefined) {
        ui.notifications.warn(common("NoGM"));
        return [];
      }
      answers.push(answer);
    }
  } finally {
    waiting.delete(actor.uuid);
    if (notice) ui.notifications.remove(notice);
  }
  if (!answers.some(Boolean) && !game.user.isGM) ui.notifications.info(say("Declined"));
  return answers;
}

async function counteract(actor, use) {
  const picked = await pickWhat(actor, use);
  if (!picked) return;
  const { source, who, whats, event } = picked;
  const answers = await ask(actor, whats.map((what) => (what === TRIGGER
    ? { kind: "spell", plain: true }
    : { kind: "effect", by: source.by, rank: source.rank, who, what: what?.name ?? null, uuid: what?.uuid ?? null })));
  // Declined ones are left out; the others go on.
  const targets = answers.flatMap((answer, i) => (answer ? [{ what: whats[i], answer }] : []));
  if (!targets.length) return;
  if (use.cast && (await use.cast()) === null) return;
  for (const { what, answer } of targets) {
    if (what === TRIGGER) await rollCounteract(actor, source, answer.spell, { event });
    // The card keeps to what the player picked: they may not know what it comes from.
    else await rollCounteract(actor, source, { ...answer, name: what?.name ?? answer.name }, { on: who, uuid: what?.uuid ?? null, suppress: Boolean(use.scope.suppress), stage: use.stage, event });
  }
}

/** The player's window for what protects them: its rank and DC. Resolves to { rank, dc }, or null when closed. */
function pickGuard(actor, use) {
  const dcs = counterDcs(actor);
  const state = { rank: String(use.rank), dc: String(dcs[0]?.dc ?? "") };
  const guard = () => counterNumbers(state.rank, state.dc, RANKS);
  return new Promise((resolve) => {
    let answer = null;
    const win = openWindow("counteract", {
      title: use.title,
      cls: "docker-counter-window",
      draw: () => ({
        body: `${hint(say("AgainstHint"))}
          ${dcs.length ? `${label(say("AgainstDc"))}<div class="dmw-conds">${dcs.map((d) => chip("dc", d.dc, String(d.dc) === state.dc, d.label, { small: String(d.dc) })).join("")}</div>` : ""}
          <div class="docker-counter-numbers"><label>${esc(say("OwnRank"))}<input type="number" name="rank" min="${RANKS.min}" max="${RANKS.max}" value="${esc(state.rank)}"></label><label>${esc(say("Dc"))}<input type="number" name="dc" min="1" value="${esc(state.dc)}"></label></div>`,
        foot: `${cancel(common("Cancel"))}<button type="button" class="docker-hc-go" data-hc="go"${guard() ? "" : " disabled"}>${icon("shield-halved")}${esc(say("AgainstGo"))}</button>`,
      }),
      onOpen: ({ box }, signal) => box.addEventListener("input", (event) => {
        state[event.target.name] = event.target.value;
        box.querySelector('[data-hc="go"]').disabled = !guard();
      }, { signal }),
      onClick: (button) => {
        if (button.dataset.hc === "go") {
          answer = guard();
          return win.close();
        }
        state.dc = button.dataset.key;
        win.redraw();
      },
      onClose: () => resolve(answer),
    });
  });
}

/** Something has to counteract what protects `actor`: the GM rolls for it. */
async function withstand(actor, use) {
  const guard = await pickGuard(actor, use);
  if (guard) await ask(actor, [{ kind: "against", by: use.by, ...guard }]);
}

const slugOf = (item) => item?.slug ?? item?.system?.slug ?? "";

/** For `spell` at `rank`, rolled with its own counteract check. False: nothing to ask, so it is cast or rolled as usual. */
function forSpell(actor, spell, rank, check, cast) {
  const slug = slugOf(spell);
  // The dock's own list for the spells it knows; the spell's text for the others.
  const said = COUNTERACT_SPELLS.has(slug) ? null : counterUse(actor, spell);
  if (said?.opposed) return openUse(actor, spell, said);
  const scope = said?.scope ?? counterScope(slug, rank);
  if (!scope || !check) return false;
  return openCounteract(actor, { by: spell.name, title: say("Title", { name: spell.name }), rank: said?.rank ?? rank, repeat: said?.repeat, scope, check, stage: slug === "cleanse-affliction", cast });
}

/** A spell clicked in the dock. True when it is one cast to counteract something and the window has taken over. */
export const counteractWithSpell = (actor, spell, { rank, entry, cast }) => COUNTERACT_SPELLS.has(slugOf(spell)) && forSpell(actor, spell, rank, entry.counteraction?.check, cast);

/** Opens what a feat, spell or item says about counteracting (counterUse) for it, once it has been used. */
const openUse = (actor, item, said) => openCounteract(actor, { by: item.name, title: say(said.opposed ? "AgainstTitle" : "Title", { name: item.name }), ...said }, said.opposed ? withstand : counteract);

/** What a card is about. One that was used up is gone from its owner: then as it is in the compendium. */
async function itemOf(message, actor) {
  if (message.item) return message.item;
  const { uuid, sourceId } = message.flags?.[game.system.id]?.origin ?? {};
  const item = (uuid ? await fromUuid(uuid) : null) ?? (sourceId ? await fromUuid(sourceId) : null);
  return item && (!item.actor || item.actor === actor) ? item : null;
}

/** A Counteract button on the card of anything else whose text has such a check. */
async function addButton(message, html) {
  if (message.isRoll || !message.flags?.[game.system.id]?.origin) return;
  const actor = message.actor;
  if (!actor?.isOwner) return;
  const item = await itemOf(message, actor);
  const said = item && counterUse(actor, item);
  if (!said || html.querySelector(".docker-counteract")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "docker-counteract";
  button.innerHTML = `${icon(said.opposed ? "shield-halved" : "wand-sparkles")} ${esc(say(said.opposed ? "AgainstButton" : "Button"))}`;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    // Read again: the creature may have changed since.
    if (!openUse(actor, item, counterUse(actor, item) ?? said)) ui.notifications.warn(common("NoGM"));
  });
  (html.querySelector(".message-content") ?? html).append(button);
}

/**
 * The system's Counteract button on a spell's chat card opens the window, for whoever plays the caster. Other cards that
 * need one get one.
 */
export function attachCounteract(message, html) {
  if (!html.querySelector?.('[data-action="spell-counteract"]')) void addButton(message, html).catch((error) => console.error(error));
  for (const button of html.querySelectorAll?.('[data-action="spell-counteract"]') ?? []) {
    button.addEventListener("click", (event) => {
      const item = message.item;
      const spell = item?.type === "spell" ? item : item?.embeddedSpell;
      if (!spell?.actor?.isOwner) return;
      if (!counterScope(slugOf(spell), spell.rank)) ui.notifications.info(say("StageOnly"));
      // Not taken over: the system's own roll.
      else if (!forSpell(spell.actor, spell, spell.rank, spell.spellcasting?.counteraction?.check, null)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true });
  }
}

/** Feats that take a while to counteract a curse with a skill. */
export const CURSE_FEATS = new Set(["break-curse", "cursebreaker"]);

/** Break Curse and Cursebreaker: `cast` is the feat's ordinary use, which shows it and counts its use. */
export const counteractCurse = (actor, item, cast) => openCounteract(actor, {
  by: item.name, title: say("Title", { name: item.name }), rank: rankOfLevel(actor.level), scope: { kind: "affliction", traits: ["curse"] },
  checks: counterChecks(actor, ["occultism", "religion"]), fixed: true, cast,
});

/** Anything else: any effect, with a check, rank and modifier of the player's choice. */
export function counteractAnything(actor) {
  if (!openCounteract(actor, { by: say("Check"), title: say("Check"), rank: rankOfLevel(actor.level), scope: { kind: "any" }, checks: counterChecks(actor) })) ui.notifications.warn(common("NoGM"));
}

/** Something has to counteract what protects this creature, whatever it is. */
export function counteractAgainst(actor) {
  if (!openCounteract(actor, { by: say("AgainstOwn", { name: actor.name }), title: say("Against"), rank: rankOfLevel(actor.level) }, withstand)) ui.notifications.warn(common("NoGM"));
}

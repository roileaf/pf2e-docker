// Saves asked of targeted creatures, above the dock: a player rolls theirs and takes the damage; the GM sees who has
// rolled, rolls for the NPCs and reminds a player. Also hits a raised shield can block, spells to sustain, a dying
// character's recovery check, Escape, a prepared Aid, a readied action, and what the end of a turn leaves to do. What
// has to do with rolls follows from the chat (foundry/incoming.js).
import { I18N, MODULE_ID } from "../constants.js";
import { basicShare, blockedDamage, cardDone, dieNeeded, saveOf, stepOf, undecided } from "../domain/incoming.js";
import { leftToDo, lineStep } from "../domain/end-turn.js";
import { signed } from "../foundry/actor-data.js";
import { blockingShield, casterName, damageOf, damageRoller, incoming, keepTargets, reactionSpent, targetArea, readSaves, reroll, rerollsOf, rollDamage, rollSave, rollersOf, seesDc, seesDegree, shieldBlock, takeDamage } from "../foundry/incoming.js";
import { automated, calm, canBeHelped, noteTurnEnd, settleLine } from "../foundry/end-turn.js";
import { readPrompt } from "../foundry/afflictions.js";
import { letGo, noteSustained, sustain, sustainCard, sustainTurnOver } from "../foundry/sustain.js";
import { noteRecovery, noteRecoveryRoll } from "../foundry/recovery.js";
import { canUndo, lost, undoDamage } from "../foundry/dealt.js";
import { conditionsFor, giveCondition, openConditions, takeBackConditions } from "../foundry/save-results.js";
import { noteEscapeRoll } from "../foundry/escape.js";
import { registerSince } from "../foundry/since.js";
import { registerAid } from "../foundry/held-actions.js";
import { noteRepairRoll, registerRepair } from "../foundry/repair.js";
import { setting } from "../settings.js";
import { breakEntries } from "./break.js";
import { dealtCard, dealtState, dealtView } from "./dealt.js";
import { esc } from "./dock-view.js";
import { escapeEntries } from "./escape.js";
import { exploringEntries } from "./exploring.js";
import { hazardClick, hazardEntries, withdraw } from "./hazard.js";
import { aidEntries, readyEntries } from "./held-actions.js";
import { askEntries } from "./identify.js";
import { refocusEntries, repairEntries } from "./repair.js";
import { sinceEntries } from "./since.js";
import { recoveryClick, recoveryEntries } from "./recovery.js";
import { dismissLoot, lootClick, lootEntries } from "./loot.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Incoming.${key}`, data) : game.i18n.localize(`${I18N}.Incoming.${key}`));
const saveName = (type) => game.i18n.localize(CONFIG.PF2E.saves[type]);
const QUERY = `${MODULE_ID}.remind`;
const DISMISSED = `${MODULE_ID}.incomingDismissed`;
const LINGER = 6000;
// Damage applied stays longer: that is how long it can be taken back from here.
const UNDO_FOR = 20000;
const FOLLOW = 200;
const MAX_CARDS = 3;
const REMINDERS = ["Recovery", "Aid", "Ready", "Break", "Initiative"];
// How long another module gets to do its part before the card offers it.
const AUTOMATION = 5000;
const GAP = 8;
const SHARES = { 1: "Full", 0.5: "Half", 2: "Double" };
const REROLL_ICONS = { "hero-points": "hand-sparkles", "mythic-points": "star" };
const GOOD = new Set(["success", "criticalSuccess"]);

const icon = (name) => `<i class="fa-solid fa-${name}" inert></i>`;
const button = (action, text, { cls = "", attrs = "" } = {}) => `<button type="button" class="${cls}" data-in="${action}" ${attrs}>${text}</button>`;
const picture = (img) => (img ? `<img src="${esc(img)}" alt="">` : icon("burst"));
/** Beside a result that was rerolled: with a Hero Point, a Mythic Point or otherwise. */
const rerollMark = ({ rerolled, rerolledWith }) => (rerolled ? `<i class="fa-solid fa-${REROLL_ICONS[rerolledWith] ?? "dice"} docker-in-rerolled" role="img" aria-label="${esc(say(`Rerolled.${REROLL_ICONS[rerolledWith] ? rerolledWith : "other"}`))}" data-tooltip="${esc(say(`Rerolled.${REROLL_ICONS[rerolledWith] ? rerolledWith : "other"}`))}"></i>` : "");
const degree = (save, known) => `<b class="${known ? (GOOD.has(save.outcome) ? "docker-in-good" : "docker-in-bad") : ""}">${rerollMark(save)}${esc(save.total)}${known && save.outcome ? ` ${esc(say(`Degree.${save.outcome}`))}` : ""}</b>`;

/** The save a card asks for: "Reflex DC 24, basic", without the DC for those who may not know it. */
function asks(save, dc) {
  const text = dc ? say("Dc", { save: saveName(save.type), dc: save.dc }) : saveName(save.type);
  return save.basic ? say("Basic", { save: text }) : text;
}

const head = (card, about, side) => `<div class="docker-in-row">${picture(card.img)}<div class="docker-in-name"><b>${esc(card.name || say("ASave"))}</b><small>${esc(about)}</small></div>${side}${button("dismiss", icon("xmark"), { cls: "docker-in-x", attrs: `aria-label="${esc(say("Dismiss"))}" data-tooltip="${esc(say("DismissHint"))}"` })}</div>`;

const lastsText = (lasts) => (lasts ? say(`Lasts.${lasts.unit}.${lasts.value === 1 ? "One" : "Many"}`, { n: lasts.value }) : "");
const conditionText = ({ name, value, lasts }) => [[name, value].filter(Boolean).join(" "), lastsText(lasts)].filter(Boolean).join(" · ");

/** A creature's conditions: a button for each it can still get, and what became of the others. */
function conditionsHtml(conditions, actor) {
  const face = ({ img }) => `<img src="${esc(img)}" alt="">`;
  return conditions.map((entry) => {
    if (entry.state === "open") return button("give", `${face(entry)}${esc(conditionText(entry))}`, { cls: "docker-in-cond", attrs: `data-row="${esc(actor)}" data-slug="${esc(entry.slug)}"` });
    if (entry.state === "immune") return `<span class="docker-in-did">${face(entry)}${esc(say("Why.Immune", { what: entry.name }))}</span>`;
    return `<span class="docker-in-did">${face(entry)}${esc([entry.name, entry.value].filter(Boolean).join(" "))}${icon("check")}</span>`;
  }).join("");
}

const undoButton = (actor) => button("undoResult", icon("rotate-left"), { cls: "docker-in-small", attrs: `data-row="${esc(actor)}" aria-label="${esc(say("Undo"))}" data-tooltip="${esc(say("Undo"))}"` });
const tookHtml = (took) => (took === null ? "" : `<span class="docker-in-did">${esc(took ? say("TookOf", { n: took }) : say("TookNone"))}${icon("check")}</span>`);

/** A player's card for one of their creatures. `view`: { known, dc, need, amounts, rerolls, mods, conditions, undoable }. */
export function playerCard(card, row, view) {
  const step = stepOf(card, row);
  const save = saveOf(card, row);
  const about = view.caster ? say("At", { who: view.caster, target: view.name }) : view.name;
  let does;
  if (step === "roll") {
    does = card.saves.map((s, i) => button("roll", `${icon("dice-d20")}${esc(say("Roll", { save: saveName(s.type) }))} ${esc(view.mods[i] ?? "")}`, { cls: "docker-in-go", attrs: `data-save="${i}"` })).join("");
    if (view.need) does += `<span class="docker-in-good">${esc(say("Need", { n: view.need }))}</span>`;
  } else {
    const conditions = view.conditions ?? [];
    does = degree(row.save, view.known);
    if (step === "wait") does += `<small>${esc(say("Waiting"))}</small>`;
    if (step === "take") does += view.amounts.map(({ share, total }) => button("take", esc(say(`Take.${SHARES[share]}`, { n: total ?? "" })), { cls: "docker-in-go", attrs: `data-share="${share}"` })).join("");
    if (step === "done" && !conditions.length && !undecided(card, row, { rerolls: view.rerolls.length > 0, known: view.known })) does += `<small>${esc(view.stage || say(row.taken ? "Taken" : save.basic ? "Unharmed" : "Rolled"))}</small>`;
    const open = !conditions.length && undecided(card, row, { rerolls: view.rerolls.length > 0, known: view.known });
    const left = ({ resource, left: n }) => say(`Left.${resource}.${n === 1 ? "One" : "Many"}`, { n });
    if (!row.taken) does += view.rerolls.map((entry) => button("reroll", `${icon(REROLL_ICONS[entry.resource])}${esc(say(`Reroll.${entry.resource}`))}`, { cls: open ? "docker-in-go" : "", attrs: `data-resource="${esc(entry.resource)}" data-tooltip="${esc(left(entry))}"` })).join("");
    if (open) does += `${button("dismiss", esc(say("Keep")))}<small>${esc(view.rerolls.map(left).join(" · "))}</small>`;
    does += conditionsHtml(conditions, row.actor) + (view.undoable ? undoButton(row.actor) : "");
  }
  return `<article class="docker-in-card docker-in-mine" data-kind="save" data-card="${esc(card.id)}" data-actor="${esc(row.actor)}">${head(card, about, `<span class="docker-in-chip">${esc(asks(save, view.dc))}</span>`)}<div class="docker-in-row">${does}</div></article>`;
}

/** A hit that a raised shield can block. `view`: { caster, name, shield, spent }; no `shield` once it is taken. */
export function hitCard(hit, view) {
  let does = `<small>${esc(say("Taken"))}</small>`;
  if (!hit.taken) {
    const { left, shieldHp, fate } = blockedDamage(hit.total, view.shield);
    does = [
      button("block", `${icon("shield-halved")}${esc(say("Block", { n: left }))}`, { cls: "docker-in-go", attrs: `data-tooltip="${esc(say("BlockHint", { shield: view.shield.name }))}"` }),
      button("unblocked", esc(say("Take.Full", { n: hit.total }))),
      `<small>${esc(say("ShieldHp", { hardness: view.shield.hardness, from: view.shield.hp, to: shieldHp }))}</small>`,
      fate ? `<b class="docker-in-bad">${esc(say(`Shield${fate}`))}</b>` : "",
      view.spent ? `<em>${esc(say("ReactionSpent"))}</em>` : "",
    ].join("");
  }
  const about = view.caster ? say("At", { who: view.caster, target: view.name }) : view.name;
  return `<article class="docker-in-card docker-in-mine" data-kind="hit" data-card="${esc(hit.id)}" data-actor="${esc(hit.actor)}">${head({ ...hit, name: hit.name || say("AHit") }, about, `<span class="docker-in-chip">${esc(say("Damage", { n: hit.total }))}</span>`)}<div class="docker-in-row">${does}</div></article>`;
}

const TYPE_ICONS = { fire: "fire", bleed: "droplet", acid: "flask", cold: "snowflake", electricity: "bolt", poison: "skull-crossbones", mental: "brain", sonic: "volume-high", force: "sparkles", vitality: "sun", void: "skull", spirit: "ghost" };
const typeName = (type) => (CONFIG.PF2E.damageTypes?.[type] ? game.i18n.localize(CONFIG.PF2E.damageTypes[type]) : type ?? "");

/** One persistent damage: what is left of it, or how it went. `auto`: { damage, check } another module is about to do. */
function endLine(line, auto) {
  const step = lineStep(line);
  const name = `${esc(typeName(line.type))} ${esc(line.taken ? "" : line.formula)}`;
  const attrs = `data-line="${esc(line.id)}"`;
  const checks = !line.check && !line.gone;
  const notes = [line.taken ? say("Took", { n: line.total }) : "", step !== "done" && checks && line.dc ? say("FlatDc", { dc: line.dc }) : ""].filter(Boolean).join(" · ");
  const result = line.check ? `<b class="${GOOD.has(line.check.outcome) ? "docker-in-good" : "docker-in-bad"}">${esc(say(GOOD.has(line.check.outcome) ? "Ends" : "GoesOn", { n: line.check.total }))}</b>` : step === "done" ? `<b class="docker-in-good">${esc(say("Gone"))}</b>` : "";
  let does = "";
  if (step === "take" ? !auto.damage : step === "check" && !auto.check) {
    const text = step === "check" ? say("RollFlat") : checks ? say("TakeAndRoll", { n: line.total }) : say("Take.Full", { n: line.total });
    does = button("settle", `${checks ? icon("dice-d20") : ""}${esc(text)}`, { cls: "docker-in-go", attrs });
    if (checks && canBeHelped(line)) does += button("helped", esc(say("Helped")), { attrs: `${attrs} data-tooltip="${esc(say("HelpedHint"))}"` });
  }
  return `<div class="docker-in-row docker-in-line" data-type="${esc(line.type ?? "")}">${icon(TYPE_ICONS[line.type] ?? "burst")}<span>${name} <small>${esc(notes)}</small></span>${result}${does}</div>`;
}

/** What the end of a turn leaves to do. `view`: { name, auto, all }: `all` adds the GM's button for everything at once. */
export function endCard(card, view) {
  const { fright } = card;
  const lines = card.lines.map((line) => endLine(line, view.auto));
  if (fright) {
    const settled = fright.now !== undefined;
    const does = settled ? `<b class="docker-in-good">${esc(fright.now ? say("NowAt", { n: fright.now }) : say("Gone"))}</b>` : button("calm", esc(fright.to ? say("LowerTo", { n: fright.to }) : say("EndIt")));
    lines.push(`<div class="docker-in-row docker-in-line" data-type="frightened">${icon("ghost")}<span>${esc(game.i18n.localize("PF2E.ConditionTypeFrightened"))} ${settled ? "" : esc(fright.from)}</span>${does}</div>`);
  }
  const all = view.all && leftToDo(card) > 1 ? button("all", esc(say("DoAll")), { cls: "docker-in-go" }) : "";
  return `<article class="docker-in-card ${view.all ? "" : "docker-in-mine"}" data-kind="end" data-card="${esc(card.id)}" data-actor="${esc(card.actor)}">${head({ name: say("EndOfTurn"), img: card.token?.texture?.src ?? null }, view.name, all)}${lines.join("")}</article>`;
}

/** The spells a creature has to sustain on its turn. `view`: { name }. */
export function sustainHtml(card, view) {
  const lines = card.lines.map((line) => {
    const attrs = `data-line="${esc(line.id)}"`;
    const does = line.sustained ? `<b class="docker-in-good">${esc(say("Sustained"))}</b>`
      : `${button("sustain", `${icon("infinity")}${esc(say("Sustain"))}`, { cls: "docker-in-go", attrs: `${attrs} data-tooltip="${esc(say("SustainHint"))}"` })}${button("letgo", esc(say("LetGo")), { attrs })}`;
    return `<div class="docker-in-row docker-in-line">${picture(line.img)}<span>${esc(line.name)}</span>${does}</div>`;
  });
  return `<article class="docker-in-card docker-in-mine" data-kind="sustain" data-card="${esc(card.id)}" data-actor="${esc(card.actor)}">${head({ name: say("ToSustain"), img: card.token?.texture?.src ?? null }, view.name, "")}${lines.join("")}</article>`;
}

/** What is left for a creature on the GM's card: [the damage its save leaves, …its conditions]. */
const leftFor = (card, row, conditions = []) => [...(stepOf(card, row) === "take" && saveOf(card, row).basic ? ["damage"] : []), ...conditions.filter(({ state }) => state === "open")];

/** One creature that rolled, with what its result does. `about`: { img, conditions, amounts, took, undoable }. */
function resultRow(card, row, name, about) {
  const takes = stepOf(card, row) === "take" ? about.amounts.map(({ share, total }) => button("takeRow", esc(share === 1 || about.amounts.length === 1 ? say("Take.Full", { n: total ?? "" }) : say(share === 2 ? "DoubleOf" : "HalfOf", { n: total ?? "" })), { cls: "docker-in-go", attrs: `data-row="${esc(row.actor)}" data-share="${share}"` })).join("") : "";
  return `<div class="docker-in-row docker-in-who docker-in-result">${picture(about.img)}<span>${esc(name)}<small>${degree(row.save, true)}</small></span><div class="docker-in-does">${takes}${tookHtml(about.took)}${conditionsHtml(about.conditions, row.actor)}${about.undoable ? undoButton(row.actor) : ""}</div></div>`;
}

const FEW = 3;
/**
 * The GM's card: everyone it asks. `view`: { caster, names, npcs, waitingFor, about, roller }: actor uuids, players' names to
 * remind, what resultRow() needs by actor, and { formula } when the damage can be rolled from here.
 */
export function gmCard(card, view) {
  const rolled = card.rows.filter((row) => row.save).length;
  const about = view.about ?? {};
  const eventful = (row) => row.save && about[row.actor] && (card.rows.length <= FEW || row.taken || stepOf(card, row) === "take" || about[row.actor].conditions.length > 0);
  const results = card.rows.filter(eventful).map((row) => resultRow(card, row, view.names[row.actor], about[row.actor])).join("");
  const chips = card.rows.filter((row) => !eventful(row)).map((row) => `<span class="docker-in-chip">${esc(view.names[row.actor])} ${row.save ? degree(row.save, true) : `<em>${esc(say("Pending"))}</em>`}${row.taken ? icon("check") : ""}</span>`).join("");
  const npcs = card.rows.filter((row) => view.npcs.has(row.actor));
  const left = (rows) => rows.flatMap((row) => leftFor(card, row, about[row.actor]?.conditions));
  const [all, theirs] = [left(card.rows), left(npcs)];
  const does = [
    npcs.some((row) => !row.save) ? card.saves.map((save, i) => button("npcs", `${icon("dice-d20")}${esc(card.saves.length > 1 ? say("RollNpcsSave", { save: saveName(save.type) }) : say("RollNpcs"))}`, { cls: "docker-in-go", attrs: `data-save="${i}"` })).join("") : "",
    view.roller ? `${button("rollDamage", `${icon("dice-d20")}${esc(say("RollDamage"))}`, { cls: "docker-in-go" })}<small>${esc(view.roller.formula)}</small>` : "",
    all.length > 1 ? button("everyone", `${icon("check-double")}${esc(say("ApplyAll"))}`, { cls: "docker-in-go", attrs: `data-tooltip="${esc(say("ApplyAllHint"))}"` }) : "",
    theirs.length && theirs.length < all.length ? button("hurt", `${icon("burst")}${esc(say("ApplyNpcs"))}`, { attrs: `data-tooltip="${esc(say("HurtNpcsHint"))}"` }) : "",
    ...view.waitingFor.map(({ actor, name }) => button("remind", `${icon("bell")}${esc(say("Remind", { name }))}`, { attrs: `data-actor="${esc(actor)}"` })),
  ].join("");
  return `<article class="docker-in-card" data-kind="save" data-card="${esc(card.id)}">${head(card, [view.caster, card.saves.map((save) => asks(save, true)).join(" / ")].filter(Boolean).join(" · "), `<span class="docker-in-chip">${esc(card.damage && rolled === card.rows.length && view.total ? say("Damage", { n: view.total }) : say("Count", { n: rolled, all: card.rows.length }))}</span>`)}${results ? `<div class="docker-in-list">${results}</div>` : ""}${chips ? `<div class="docker-in-row">${chips}</div>` : ""}${does ? `<div class="docker-in-row">${does}</div>` : ""}</article>`;
}

function readDismissed() {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(DISMISSED) ?? "[]"));
  } catch {
    return new Set();
  }
}

class Incoming {
  box = null;
  timer = null;
  follow = null;
  dismissed = readDismissed();
  /** When each card was first seen done; those done before we looked are over. */
  done = new Map();
  started = false;
  busy = new Set();
  /** The hits that could be blocked when they came: a block can break the shield, and the card still says it's taken. */
  blockable = new Set();
  /** When each card that isn't in the chat was first shown. */
  seen = new Map();

  get on() {
    return Boolean(setting("incomingEnabled") && setting("incomingShow"));
  }

  scheduleRefresh() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.draw(), 50);
  }

  dismiss(key, away = true) {
    if (away) this.dismissed.add(key);
    else {
      this.dismissed.delete(key);
      this.done.delete(key);
    }
    try {
      sessionStorage.setItem(DISMISSED, JSON.stringify([...this.dismissed].slice(-50)));
    } catch {
      // storage unavailable; it lasts until reload
    }
  }

  /** Whether a card is still to be shown: until dismissed, and a moment after it is done. A new `mark` brings it back. */
  shows(key, isDone, mark = "", linger = LINGER) {
    if (this.dismissed.has(key)) return false;
    if (!isDone) {
      this.done.delete(key);
      return true;
    }
    if (this.done.get(key)?.mark !== mark) {
      this.done.set(key, { at: this.started ? Date.now() : 0, mark });
      if (this.started) setTimeout(() => this.draw(), linger + 50);
    }
    return Date.now() - this.done.get(key).at < linger;
  }

  /** [{ key, card, rows, html }], the newest last. */
  entries() {
    if (!this.on) return [];
    const { cards, hits, dealt, ends } = incoming();
    const at = ({ card }) => card.time ?? card.message.timestamp;
    const shows = (...args) => this.shows(...args);
    return [...this.saves(cards), ...this.hits(hits), ...this.dealt(dealt), ...this.ends(ends), ...this.sustains(), ...hazardEntries(shows), ...recoveryEntries(shows, answersFor, UNDO_FOR), ...escapeEntries(shows, answersFor, UNDO_FOR), ...aidEntries(shows, answersFor), ...readyEntries(shows, answersFor), ...breakEntries(shows, answersFor, UNDO_FOR), ...repairEntries(shows, UNDO_FOR), ...refocusEntries(shows, UNDO_FOR), ...exploringEntries(shows, answersFor), ...askEntries(shows, answersFor, UNDO_FOR), ...sinceEntries(shows, answersFor)].sort((a, b) => at(a) - at(b));
  }

  sustains() {
    const card = sustainCard(answersFor);
    const key = card && `sustain:${card.id}`;
    if (!card || !this.shows(key, card.lines.every((line) => line.sustained))) return [];
    if (!this.seen.has(key)) this.seen.set(key, Date.now());
    const shown = { ...card, time: this.seen.get(key) };
    return [{ key, card: shown, rows: [shown], html: sustainHtml(shown, { name: card.token.name }) }];
  }

  ends(ends) {
    return ends.filter((card) => answersFor(card.token.actor)).flatMap((card) => {
      // By the turn when there is one: the roll's message can go, and the card stays the same one.
      const key = `end:${card.fright?.id ?? card.id}`;
      if (!this.shows(key, !leftToDo(card))) return [];
      if (!this.seen.has(key)) this.seen.set(key, Date.now());
      const wait = this.seen.get(key) + AUTOMATION - Date.now();
      const auto = wait > 0 ? automated() : {};
      // It didn't do it after all: the buttons come.
      if (auto.damage) setTimeout(() => this.scheduleRefresh(), wait + 50);
      return [{ key, card, rows: [card], html: endCard(card, { name: card.token.name, auto, all: game.user.isGM }) }];
    });
  }

  hits(hits) {
    return hits.filter((hit) => answersFor(hit.token.actor)).flatMap((hit) => {
      const key = `${hit.id}:${hit.actor}`;
      const shield = blockingShield(hit.token.actor);
      if (shield && !hit.taken) this.blockable.add(key);
      if (!(hit.taken ? this.blockable.has(key) : shield) || !this.shows(key, hit.taken)) return [];
      return [{ key, card: hit, rows: [hit], html: hitCard(hit, { caster: casterName(hit), name: hit.token.name, shield, spent: reactionSpent(hit.token.actor) }) }];
    });
  }

  /** Attacks' damage, for the GM. After `hits`: one with a shield to raise has its card there. */
  dealt(cards) {
    if (!game.user.isGM || !setting("incomingDamage")) return [];
    return cards.flatMap((card) => {
      const rows = card.rows.filter((row) => !(this.blockable.has(`${card.id}:${row.actor}`) && answersFor(row.token.actor)));
      if (!rows.length) return [];
      const shown = { ...card, rows };
      const key = `dealt:${card.id}`;
      const { done, mark } = dealtState(shown);
      // Nobody took it, and those it was about are dead: there is nothing to undo.
      return this.shows(key, done, mark, rows.some((row) => row.taken) ? UNDO_FOR : 0) ? [{ key, card: shown, rows, settled: done, html: dealtCard(shown, dealtView(shown)) }] : [];
    });
  }

  saves(cards) {
    if (game.user.isGM) {
      return cards.flatMap((card) => {
        const view = gmView(card);
        const settled = cardDone(card) && card.rows.every((row) => !view.about[row.actor].conditions.some(({ state }) => state === "open"));
        const undoable = card.rows.some((row) => view.about[row.actor].undoable);
        return this.shows(card.id, settled, rolls(card), undoable ? UNDO_FOR : LINGER) ? [{ key: card.id, card, rows: card.rows, settled, html: gmCard(card, view) }] : [];
      });
    }
    return cards.flatMap((card) => card.rows.filter((row) => isMine(row.token.actor)).map((row) => ({ key: `${card.id}:${row.actor}`, card, rows: [row] })))
      .flatMap((entry) => {
        const { key, card, rows: [row] } = entry;
        const view = playerView(card, row);
        const open = view.conditions.length ? view.conditions.some(({ state }) => state === "open") : undecided(card, row, { rerolls: view.rerolls.length > 0, known: view.known });
        return this.shows(key, cardDone(card, [row]) && !open, rolls({ rows: [row] }), view.undoable ? UNDO_FOR : LINGER) ? [{ ...entry, html: playerCard(card, row, view) }] : [];
      });
  }

  /** What the GM hands out has a switch of its own, and isn't pushed out by the fight's cards. */
  loot() {
    return lootEntries((...args) => this.shows(...args));
  }

  draw() {
    const shown = [...this.loot(), ...foremost(this.entries())];
    this.started = true;
    this.shown = shown;
    if (!shown.length) {
      this.box?.remove();
      this.box = null;
      clearInterval(this.follow);
      this.follow = null;
      return;
    }
    if (!this.box) {
      this.box = document.createElement("section");
      this.box.id = "pf2e-docker-incoming";
      this.box.className = "docker-overlay docker-incoming";
      this.box.setAttribute("aria-live", "polite");
      this.box.addEventListener("click", (event) => this.click(event));
      document.body.append(this.box);
      // The dock moves, folds and opens its tabs: the cards stay right above it.
      this.follow = setInterval(() => this.place(), FOLLOW);
    }
    const html = shown.map((entry) => entry.html).join("");
    if (html !== this.html || !this.box.childElementCount) this.write(html);
    this.place();
  }

  /** Draws the cards, leaving a list scrolled to where it was and the keyboard on the button it was on. */
  write(html) {
    const lists = () => [...this.box.querySelectorAll(".docker-loot-list, .docker-in-list")];
    const idOf = (el) => el.closest("[data-card]").dataset.card;
    const scrolled = new Map(lists().map((list) => [idOf(list), list.scrollTop]));
    const at = this.box.contains(document.activeElement) ? document.activeElement : null;
    const { in: action, key = "", from = "" } = at?.dataset ?? {};
    const card = action ? idOf(at) : null;
    this.box.innerHTML = this.html = html;
    for (const list of lists()) list.scrollTop = scrolled.get(idOf(list)) ?? 0;
    for (const tick of this.box.querySelectorAll("[data-some]")) tick.indeterminate = true;
    if (action) [...this.box.querySelectorAll("[data-in]")].find((el) => el.dataset.in === action && (el.dataset.key ?? "") === key && (el.dataset.from ?? "") === from && idOf(el) === card)?.focus({ preventScroll: true });
  }

  /** A click on a loot card. Each item on its own: one on its way doesn't hold up the next. */
  async clickLoot(entry, target) {
    const { in: action, key = "", from = "" } = target.dataset;
    const doing = `${entry.key}:${key || action}`;
    if (this.busy.has(doing)) return;
    this.busy.add(doing);
    target.disabled = true;
    try {
      await lootClick(entry, { action, key, from });
    } finally {
      this.busy.delete(doing);
      // Drawn anew even when nothing came of it: a tick changes by itself.
      this.html = null;
      this.scheduleRefresh();
    }
  }

  place() {
    if (!this.box) return;
    const seen = (selector) => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      return rect?.width && rect.height ? rect : null;
    };
    const dock = seen("#pf2e-docker-dock .docker-wrap");
    const under = dock ?? seen("#hotbar");
    const size = this.box.getBoundingClientRect();
    const middle = under ? under.left + under.width / 2 : window.innerWidth / 2;
    const left = Math.max(GAP, Math.min(window.innerWidth - size.width - GAP, middle - size.width / 2));
    // An open tab can reach the top of the screen: then they lie over it.
    const top = Math.max(GAP, (under?.top ?? window.innerHeight) - size.height - GAP);
    this.box.style.left = `${Math.round(left)}px`;
    this.box.style.top = `${Math.round(top)}px`;
  }

  async click(event) {
    const target = event.target.closest("[data-in]");
    const at = target?.closest("[data-card]");
    if (!at) return;
    const entry = this.shown.find(({ card, rows }) => card.id === at.dataset.card && (!at.dataset.actor || rows[0].actor === at.dataset.actor));
    if (!entry) return;
    const { key, card, rows } = entry;
    const action = target.dataset.in;
    if (entry.pile && !(action === "dismiss" && !game.user.isGM)) return action === "dismiss" ? dismissLoot(entry) : this.clickLoot(entry, target);
    if (action === "dismiss") {
      if (entry.ask && (await withdraw(entry))) return;
      if (entry.close) return entry.close();
      this.dismiss(key);
      return this.draw();
    }
    // A second click while the first is under way would roll, or hurt, twice.
    if (this.busy.has(key)) return;
    const untracked = event.altKey;
    const line = card.lines?.find(({ id }) => id === target.dataset.line);
    this.busy.add(key);
    target.disabled = true;
    try {
      const npcs = rows.filter((row) => gmRolls(card, row));
      const save = card.saves?.[Number(target.dataset.save) || 0];
      const rowAt = () => rows.find((row) => row.actor === target.dataset.row);
      if (entry.recovers && action !== "remind") await recoveryClick(entry, action, event);
      else if (entry.does && action !== "remind") await entry.does(action, event, target);
      else if (entry.ask) await hazardClick(entry, action, event);
      else if (action === "settle" || action === "helped") await settleLine(line, { helped: action === "helped" });
      else if (action === "sustain") await sustain(card, line, { event, untracked });
      else if (action === "letgo") await letGo(card, line);
      else if (action === "calm") await calm(card.fright);
      else if (action === "all") {
        for (const left of card.lines.filter((l) => lineStep(l) !== "done")) await settleLine(left);
        if (card.fright && card.fright.now === undefined) await calm(card.fright);
      } else if (action === "block") await shieldBlock(card, { untracked });
      else if (action === "unblocked") await takeDamage(card, card, 1);
      else if (action === "apply") await applyTo(card, rowAt(), Number(target.dataset.share));
      else if (action === "applyAll") for (const row of rows.filter((r) => !r.taken && !r.token.actor.isDead)) await applyTo(card, row, 1);
      else if (action === "undo") await undoDamage(card.message, rowAt());
      else if (action === "roll") await rollSave(card, rows[0], save, { event });
      else if (action === "take") await takeDamage(card, rows[0], Number(target.dataset.share));
      else if (action === "reroll") await reroll(card, rows[0], target.dataset.resource);
      else if (action === "remind") await remind(card, rows.find((row) => row.actor === target.dataset.actor));
      else if (action === "npcs") for (const row of npcs.filter((r) => !r.save)) await rollSave(card, row, save, { quick: true });
      else if (action === "rollDamage") rollDamage(card, event.shiftKey);
      else if (action === "takeRow") await takeDamage(card, rowAt(), Number(target.dataset.share));
      else if (action === "give") await give(card, rowAt(), openConditions(card, rowAt()).filter(({ slug }) => slug === target.dataset.slug));
      else if (action === "undoResult") await undoResult(card, rowAt());
      else if (action === "hurt" || action === "everyone") {
        for (const row of (action === "hurt" ? npcs : rows).filter((r) => r.save)) {
          if (stepOf(card, row) === "take" && saveOf(card, row).basic) await takeDamage(card, row, basicShare(row.save.outcome, row.save));
          await give(card, row, openConditions(card, row));
        }
      }
    } finally {
      this.busy.delete(key);
      target.disabled = false;
      this.scheduleRefresh();
    }
  }

  /** The GM's reminder: the card comes back, and is marked for a moment. */
  remind(key) {
    this.dismiss(key, false);
    this.draw();
    const card = this.shown.findIndex((entry) => entry.key === key);
    this.box?.children[card]?.classList.add("docker-in-call");
  }
}

/** The cards there is room for, oldest first: those with nothing left to do but undo give way. */
export function foremost(entries) {
  const settled = entries.filter((entry) => entry.settled);
  const over = Math.min(settled.length, Math.max(0, entries.length - MAX_CARDS));
  const away = new Set(settled.slice(0, over));
  return entries.filter((entry) => !away.has(entry)).slice(-MAX_CARDS);
}

/** Every roll that is about a creature: the hit, or each kind of splash. */
async function applyTo(card, row, share) {
  for (const index of row.rolls) await takeDamage(card, row, share, { index });
}

async function give(card, row, conditions) {
  for (const entry of conditions) await giveCondition(card, row, entry, lastsText(entry.lasts));
}

async function undoResult(card, row) {
  if (row.takes?.length && card.damage) await undoDamage(card.damage.message, { ...row, taken: row.takes });
  if (conditionsFor(card, row).some(({ state }) => state === "given")) await takeBackConditions(card, row);
}

/** Whether this user can take back what came of a row: its damage, or what the card gave. */
const undoableFor = (row, conditions) => conditions.some(({ state }) => state === "given") || Boolean(row.takes?.length && canUndo(row.takes) && row.takes.every((message) => message.canUserModify(game.user, "update")));

/** What everyone on a card rolled: a late reroll changes it, and the GM sees the card again. */
const rolls = (card) => card.rows.map(({ save }) => `${save?.total}${save?.outcome}${Boolean(save?.rerolled)}`).join();
const isNpc = (actor) => !actor?.hasPlayerOwner;
/** Rolled by the GM: for an NPC, or in secret for anyone. */
const gmRolls = (card, row) => card.blind || isNpc(row.token.actor);
/** Whose hits this user answers for: a player's their own; the GM's all those without a player here. */
const answersFor = (actor) => (game.user.isGM ? !rollersOf(actor).length : isMine(actor));
const isMine = (actor) => Boolean(actor?.isOwner) && rollersOf(actor).includes(game.user);

function playerView(card, row) {
  const { actor } = row.token;
  const known = seesDegree();
  const dc = seesDc(card);
  const mods = card.saves.map((save) => actor.saves?.[save.type]?.mod);
  const conditions = known ? conditionsFor(card, row) : [];
  const own = known && row.save && saveOf(card, row).basic ? basicShare(row.save.outcome, row.save) : null;
  return {
    name: row.token.name,
    caster: casterName(card),
    known,
    dc,
    mods: mods.map((mod) => (Number.isFinite(mod) ? signed(mod) : "")),
    need: dc && card.saves.length === 1 ? dieNeeded(card.saves[0].dc, mods[0]) : null,
    // Not a basic save, or a degree they may not know: the text, or the GM, says how much.
    amounts: card.damage ? (own === null ? [1, 0.5, 2] : [own]).map((share) => ({ share, total: damageOf(card, share) })) : [],
    rerolls: rerollsOf(row),
    conditions,
    undoable: undoableFor(row, conditions),
    stage: card.now === "gone" ? say("Recovered") : card.now ? stageText(card.now) : "",
  };
}

/** Where an affliction stands: "stage 2 of 3", "onset" or "first save". */
export const stageText = ({ first, onset, stage, stages }) => (first ? say("FirstSave") : onset ? say("Onset") : say("Stage", { n: stage, all: stages }));

/** What the GM's card says of each creature, for resultRow(). */
function aboutOf(card, row) {
  const conditions = conditionsFor(card, row);
  const own = row.save && saveOf(card, row).basic ? basicShare(row.save.outcome, row.save) : null;
  return {
    img: row.token.texture?.src ?? row.token.actor?.img ?? null,
    conditions,
    amounts: card.damage ? (own === null ? [1, 0.5, 2] : [own]).map((share) => ({ share, total: damageOf(card, share) })) : [],
    took: row.takes?.length ? Math.max(0, lost(row.takes)) : null,
    undoable: undoableFor(row, conditions),
  };
}

function gmView(card) {
  const rolling = card.rows.every((row) => row.save) && card.rows.some((row) => stepOf(card, row) === "wait") && (!card.caster || answersFor(card.caster));
  return {
    about: Object.fromEntries(card.rows.map((row) => [row.actor, aboutOf(card, row)])),
    roller: rolling ? damageRoller(card) : null,
    total: card.damage ? damageOf(card, 1) : null,
    caster: casterName(card),
    names: Object.fromEntries(card.rows.map((row) => [row.actor, row.token.name])),
    npcs: new Set(card.rows.filter((row) => gmRolls(card, row)).map((row) => row.actor)),
    waitingFor: card.rows.filter((row) => !row.save && !gmRolls(card, row) && rollersOf(row.token.actor).length).map((row) => ({ actor: row.actor, name: row.token.name })),
  };
}

async function remind(card, row) {
  if (!row) return;
  const users = rollersOf(row.token.actor);
  await Promise.allSettled(users.map((user) => user.query(QUERY, { key: `${card.id}:${row.actor}`, name: row.token.name, what: card.what || card.name || say("ASave"), reminder: card.reminder ?? "" })));
  ui.notifications.info(say("Reminded", { name: row.token.name }));
}

let shownCards = null;

/** Asks before a turn ends with a spell nobody sustained. True: end it. */
export async function mayEndTurn() {
  const left = shownCards?.on ? sustainCard(answersFor)?.lines.filter((line) => !line.sustained) ?? [] : [];
  if (!left.length) return true;
  const answer = await foundry.applications.api.DialogV2.confirm({
    window: { title: say("EndAnyway") },
    content: `<p>${esc(say("EndAnywayText", { names: left.map(({ name }) => name).join(", ") }))}</p>`,
    yes: { label: say("EndTurn"), default: false },
    no: { label: say("StayOnTurn"), default: true },
    rejectClose: false,
  });
  return answer === true;
}

/** Watches the chat for saves. Before the chat is first drawn. */
export function registerIncoming() {
  const cards = new Incoming();
  shownCards = cards;
  registerAid();
  registerRepair();
  registerSince(answersFor);
  CONFIG.queries[QUERY] = ({ key, name, what, reminder }) => {
    if (!cards.on) return false;
    ui.notifications.info(say(`${REMINDERS.includes(reminder) ? reminder : ""}Reminder`, { name, what }));
    cards.remind(key);
    return true;
  };
  Hooks.on("preCreateChatMessage", (message) => {
    if (setting("incomingEnabled")) keepTargets(message);
  });
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const prompt = readPrompt(message, html);
    if (readSaves(message, html) || prompt) cards.scheduleRefresh();
  });
  for (const hook of ["createChatMessage", "updateChatMessage", "deleteChatMessage", "userConnected", "canvasReady"]) Hooks.on(hook, () => cards.scheduleRefresh());
  // Whoever places an area, or moves it, picks its targets.
  for (const hook of ["createRegion", "updateRegion"]) Hooks.on(hook, (region, ...rest) => {
    if (setting("incomingEnabled") && rest.at(-1) === game.user.id) void targetArea(region);
  });
  Hooks.on("createChatMessage", (message, _options, userId) => {
    if (setting("incomingEnabled") && userId === game.user.id) void noteSustained(message);
  });
  // The system says a turn starts on one computer.
  Hooks.on("pf2e.startTurn", (combatant, combat) => void noteRecovery(combatant, combat));
  Hooks.on("createChatMessage", (message, _options, userId) => void noteRecoveryRoll(message, userId));
  Hooks.on("createChatMessage", (message, _options, userId) => {
    if (!cards.on) return;
    void noteEscapeRoll(message, userId);
    void noteRepairRoll(message, userId);
  });
  for (const hook of ["createCombat", "updateCombat", "deleteCombat", "createCombatant", "deleteCombatant"]) Hooks.on(hook, () => cards.scheduleRefresh());
  Hooks.on("updateCombatant", (combatant, changes) => {
    void sustainTurnOver(combatant, changes).then((names) => names.length && ui.notifications.info(say("NotSustained", { names: names.join(", ") })));
    // What it has readied, or prepared, is kept on it.
    if (cards.on && (noteTurnEnd(combatant, changes, answersFor) || changes.flags || "initiative" in changes)) cards.scheduleRefresh();
  });
  // Afflictioner keeps an unlinked creature's stages on its token.
  // A hazard revealed or marked disabled is settled.
  Hooks.on("updateToken", (_token, change) => (change.flags || "hidden" in change) && cards.box && cards.scheduleRefresh());
  // Hero and Mythic Points left, whose creature it is, and where a recovery check stands.
  Hooks.on("updateActor", (_actor, change) => (cards.box || change.flags?.[MODULE_ID]) && cards.scheduleRefresh());
  // A shield raised or lowered is an effect; so is being grabbed, on one's own turn too.
  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, () => (cards.box || game.combat?.started) && cards.scheduleRefresh());
  Hooks.on(`${MODULE_ID}.recordChanged`, () => cards.box && cards.scheduleRefresh());
  for (const hook of ["loot", "cards"]) Hooks.on(`${MODULE_ID}.${hook}`, () => cards.scheduleRefresh());
  // Whose turn it is to take: the creature on the dock.
  Hooks.on("controlToken", () => cards.box && cards.scheduleRefresh());
  Hooks.on(`${MODULE_ID}.layout`, () => cards.place());
  return cards;
}

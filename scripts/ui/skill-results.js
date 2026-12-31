// The cards of what a roll or a spell does to someone, a click each: a skill action's result, what a monster may do after
// its Strike, critical specialization, a spell's effect, help against persistent damage. The GM's has everyone, a player's
// their own creatures and the reroll. With the others above the dock (ui/incoming.js).
import { I18N } from "../constants.js";
import { mainText } from "./dealt.js";
import { signed } from "../foundry/actor-data.js";
import { nameHidden } from "../foundry/creature.js";
import { rerollsOf, seesDc } from "../foundry/incoming.js";
import { burnText, typeName } from "../foundry/persistent-help.js";
import { besides, doPart, rerollable, rerollSkill, rowsOf, skillCards, takeBack } from "../foundry/skill-results.js";
import { nameLink, whose } from "./pointing.js";
import { esc, glyph, stillImage, tip, tipName } from "./dock-view.js";
import { openMenu, pickRow } from "./menu.js";
import { act, icon, inCards, result, since } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.SkillResult.${key}`, data) : game.i18n.localize(`${I18N}.SkillResult.${key}`));
const REROLL_ICONS = { "hero-points": "hand-sparkles", "mythic-points": "star" };
const conditionName = (slug) => game.i18n.localize(CONFIG.PF2E.conditionTypes?.[slug] ?? slug);
const PICTURED = { condition: (part) => part.slug, guard: (part) => part.slug, persistent: () => "persistent-damage" };
const pictureOf = (part, card) => part.img ?? (PICTURED[part.kind] ? game.pf2e.ConditionManager?.getCondition?.(PICTURED[part.kind](part))?.img : card.img) ?? card.img;
const lastsText = (lasts) => (lasts ? inCards(`Lasts.${lasts.unit}.${lasts.value === 1 ? "One" : "Many"}`, { n: lasts.value }) : "");
const more = (key, data) => (data ? game.i18n.format(`${I18N}.Help.${key}`, data) : game.i18n.localize(`${I18N}.Help.${key}`));
const saveName = (type) => game.i18n.localize(CONFIG.PF2E.saves[type]);
const actionName = (slug) => game.i18n.localize(game.pf2e.actions.get(slug)?.name ?? slug);
/** The persistent damage a row's check is about, beside its name. */
const noteOf = ({ parts }) => { const burn = parts.find((part) => part.burn && part.state === "open")?.burn; return burn ? burnText(burn) : ""; };
/** What a player's card has of a part: nothing they can't do that is still to do, nor how a save went where that is hidden. */
const seen = (part, known) => (part.kind === "follow" || part.kind === "keep" || part.kind === "cleave" ? part.can : part.kind === "flat" ? part.can || part.state !== "open" : known || !part.rolled);
// More rows than this scroll.
const MANY = 4;
const DOWN = { release: "Release", stable: "Stable", worse: "Worse" };

/** What a part's button says, and what its tooltip adds. `who`: { roller, other }: names this user may know. */
export function partText(part, who, done = false) {
  const { kind, slug, value, lasts } = part;
  if (kind === "condition") {
    const by = part.pick === "answer" ? who.other : who.roller;
    const until = lasts ? say(lasts.next ? (lasts.expiry === "turn-end" ? "UntilEnd" : "UntilStart") : "UntilNow", { name: by }) : "";
    return { text: [conditionName(slug), value].filter(Boolean).join(" "), hint: until };
  }
  if (kind === "immunity") return { text: done ? say("Immune") : `${say("Immune")} · ${inCards("Lasts.minutes.Many", { n: 10 })}`, hint: say("ImmuneHint", { name: who.roller }) };
  if (kind === "guard") {
    const by = part.on === "self" ? who.other : who.roller;
    if (done) return { text: conditionName(slug), hint: "" };
    return { text: say(part.once ? "ToNext" : "ToMelee", { condition: conditionName(slug), name: by }), hint: say(lasts.next ? "UntilEnd" : "UntilNow", { name: who.roller }) };
  }
  if (kind === "persistent") return { text: `${typeName(slug)} ${part.formula}`, hint: more("PersistentHint") };
  if (part.buff) return part.immunity ? { text: [say("Immune"), done ? "" : lastsText(part.lasting)].filter(Boolean).join(" · "), hint: "" } : { text: part.label, hint: lastsText(part.lasting) };
  if (kind === "drop") return { text: say(done ? "Dropped" : "Drops", { item: part.name }), hint: "" };
  if (DOWN[kind]) return { text: say(done ? `${DOWN[kind]}Done` : DOWN[kind]), hint: "" };
  if (kind === "effect") {
    const id = slug.split(".").at(-1);
    const words = { GoSls6SKCFmSoDxT: ["BonMot", { n: signed(part.choice) }], PuDS0DEq0CnaSIFV: ["WeakGrip"], wHWWHkjDXmJl4Ia6: ["Subsist"], "1FrAlPeNseApVrX3": ["NextPoison", { n: signed(part.choice ?? 0) }], TGGdM7XnjQkkijK7: ["NextDisease", { n: signed(part.choice ?? 0) }] }[id] ?? [part.label];
    return { text: [say(...words), part.name].filter(Boolean).join(" · "), hint: say(`${words[0]}Hint`) };
  }
  return { text: "", hint: "" };
}

function partHtml(card, row, part, view) {
  const { who } = view;
  const face = `<img src="${esc(pictureOf(part, card))}" alt="">`;
  const attrs = `data-row="${row.side}" data-key="${esc(part.key)}"`;
  const button = (words, cls = "docker-in-go", extra = "") => act("give", words, cls, `${attrs} ${extra}`);
  const did = (words, mark = true) => `<span class="docker-in-did">${words}${mark ? icon("check") : ""}</span>`;
  const rolled = part.rolled ? result(part.rolled) : "";
  if (part.kind === "follow") return part.can ? button(`${esc(actionName(part.action))} ${part.mod === null ? "" : signed(part.mod)}${glyph(part.cost ? "1" : "F")}`) : "";
  if (part.kind === "keep") return part.state === "given" ? did(esc(more("Kept"))) : part.can ? button(`${esc(more("Keep"))}${glyph("1")}`, "docker-in-go", tip(more("KeepHint"))) : "";
  if (part.kind === "cleave") return part.can ? button(`${icon("arrows-split-up-and-left")}${esc(more("Second"))}`, "docker-in-go", tip(more("SecondHint"))) : "";
  if (part.kind === "flat") {
    if (part.state !== "open") return `${rolled}${part.state === "given" ? did(esc(more("Ended", { what: typeName(part.slug) }))) : ""}`;
    if (!part.can) return "";
    const ways = part.dcs.map((dc) => button(`${icon("dice-d20")}${esc(more(part.ends ? "Dc" : "Flat", { dc }))}`, "docker-in-go", `data-way="${dc}" ${part.ends ? tip(more(dc > 10 ? "DcHint" : "EasyHint")) : ""}`));
    return `${ways.join("")}${part.ends ? button(esc(more("Ends")), "", `data-way="end" ${tip(more("EndsHint"))}`) : ""}`;
  }
  if (part.state === "save") return part.can ? button(`${icon("dice-d20")}${esc(inCards(view.dc ? "Dc" : "Roll", { save: saveName(part.save.type), dc: part.save.dc }))}`) : `<em>${esc(inCards("Pending"))}</em>`;
  if (part.state === "saved") return rolled;
  if (part.kind === "damage") {
    if (part.state === "given") return did(esc(part.total ? inCards("TookOf", { n: part.total }) : inCards("TookNone")));
    if (!part.can) return "";
    return part.state === "open" ? act("rollDamage", `${icon("dice-d20")}${esc(say("RollDamage", { formula: part.formula.replace(/^\(|\)?\[\w+\]$/g, "") }))}`, "docker-in-go", attrs) : act("takeRow", esc(mainText(part.total)), "docker-in-go", attrs);
  }
  if (part.state === "immune") return did(`${face}${esc(inCards("Why.Immune", { what: part.name ?? part.label ?? conditionName(part.slug) }))}`, false);
  const { text, hint } = partText(part, who, part.state !== "open");
  if (part.state !== "open") return `${rolled}${did(`${face}${esc(text)}`)}`;
  const asks = part.ask ? `<small>${esc(more(part.ask))}</small>` : "";
  return part.can ? `${rolled}${asks}${button(`${face}${esc(text)}`, "docker-in-cond", hint ? tip(hint) : "")}` : rolled;
}

const doable = (part) => part.can && ["open", "rolled", "save"].includes(part.state);
const ASKS = new Set(["follow", "keep", "cleave", "flat"]);
/** What one click can do at once: no choice between two, no question and no dice. */
const atOnce = (part) => doable(part) && part.state !== "save" && !part.pick && !part.ask && !ASKS.has(part.kind) && !(part.kind === "damage" && part.state === "open");

/** A card's id on the screen. The damage of a critical hit has a card of its own, from the same message. */
const shownAs = (card) => (card.kind === "skill" ? card.id : `${card.kind}:${card.id}`);

/** `view`: { gm, about, who, rerolls, chip, title, dc }. */
export function skillCard(card, rows, view) {
  const all = rows.flatMap(({ parts }) => parts).filter(atOnce).length > 1 ? act("everyone", icon("check-double"), "docker-in-go docker-in-small", tipName(say("DoAll"))) : "";
  const mark = card.rerolled ? `<i class="fa-solid fa-${REROLL_ICONS[card.rerolledWith] ?? "dice"} docker-in-rerolled" role="img" ${tipName(inCards(`Rerolled.${REROLL_ICONS[card.rerolledWith] ? card.rerolledWith : "other"}`))}></i>` : "";
  const lines = rows.map((row) => {
    const back = row.parts.some(({ state, can }) => state === "given" && can) ? act("undoResult", icon("rotate-left"), "docker-in-small", `data-row="${row.side}" ${tipName(inCards("Undo"))}`) : "";
    return `<div class="docker-in-row docker-in-who docker-in-result" ${whose(row.actor.uuid)}><img src="${esc(stillImage(row.token.texture?.src ?? row.actor.img))}" alt=""><span>${nameLink(row.name)}${row.note ? `<small>${esc(row.note)}</small>` : ""}</span><div class="docker-in-does">${row.parts.map((part) => partHtml(card, row, part, view)).join("")}${back}</div></div>`;
  }).join("");
  const left = ({ resource, left: n }) => inCards(`Left.${resource}.${n === 1 ? "One" : "Many"}`, { n });
  const again = view.rerolls.length ? `<div class="docker-in-row">${view.rerolls.map(({ resource }) => act("reroll", `${icon(REROLL_ICONS[resource])}${esc(inCards(`Reroll.${resource}`))}`, "docker-in-go", `data-resource="${esc(resource)}"`)).join("")}${rows.length ? "" : act("dismiss", esc(inCards("Keep")))}<small>${esc(view.rerolls.map(left).join(" · "))}</small></div>` : "";
  return `<article class="docker-in-card${view.gm ? "" : " docker-in-mine"}" data-kind="skill" data-card="${esc(shownAs(card))}"><div class="docker-in-row"><img src="${esc(stillImage(card.img))}" alt=""><div class="docker-in-name"><b>${esc(view.title ?? card.name)}</b><small>${esc(view.about)}</small></div>${all}${mark}${view.chip ? `<span class="docker-in-chip">${esc(view.chip)}</span>` : result(card)}${act("dismiss", icon("xmark"), "docker-in-x", tipName(inCards("Dismiss")))}</div>${rows.length > MANY ? `<div class="docker-in-list">${lines}</div>` : lines}${again}</article>`;
}

/** What each kind says at the top: { about, chip }. A skill action's chip is its result. */
function headOf(card, who, gm) {
  const both = card.sides.target ? inCards("At", { who: who.roller, target: who.other }) : who.roller;
  const join = (...words) => words.filter(Boolean).join(" · ");
  switch (card.kind) {
    case "follow": return { about: more("HitOn", { who: who.roller, what: card.what, target: who.other }), chip: more(card.outcome === "criticalSuccess" ? "CriticalHit" : "Hit") };
    case "hold": return { about: more("Holds", { who: who.roller, target: who.held }), chip: more("Holding") };
    case "crit": return { about: join(who.roller, more("Specialization")), chip: more("CriticalHit") };
    case "buff": return { about: join(who.roller, card.rank ? more("Rank", { n: card.rank }) : "", lastsText(card.lasts)), chip: more("Cast") };
    case "help": return { about: `${both} · ${more("Cost")}`, chip: card.what };
    default: return { about: gm ? join(who.roller, dcText(card)) : both, chip: "" };
  }
}

/** Whom an axe goes on to: a list to pick from. The GM sees who it misses. */
function secondMenu(anchor, card, onPick) {
  const list = besides(card);
  if (!list.length) return void ui.notifications.info(more("NobodyNear"));
  const gm = game.user.isGM;
  openMenu(anchor, {
    title: more("SecondTitle"), cls: "docker-ask-menu",
    body: () => list.map(({ name, img, ac, misses }, at) => pickRow({ value: String(at), img, name, end: gm && ac !== null ? inCards("Ac", { ac }) : "", disabled: gm && misses, hint: gm && misses ? more("TooHigh") : "" })).join(""),
    onPick: (value) => {
      const { token, name, misses } = list[Number(value)];
      return misses ? ui.notifications.info(more("Missed", { name })) : onPick(token.uuid);
    },
  });
}

function dcText({ dc }) {
  if (!Number.isFinite(dc?.value)) return "";
  const { saves } = CONFIG.PF2E;
  const what = saves[dc.slug] ? game.i18n.localize(saves[dc.slug]) : dc.slug === "perception" ? game.i18n.localize("PF2E.PerceptionLabel") : "";
  return what ? inCards("Dc", { save: what, dc: dc.value }) : say("Dc", { dc: dc.value });
}

/** `answers`: whether this user answers for an actor. `known`: they may see results. */
export function skillEntries(shows, answers, known) {
  const gm = game.user.isGM;
  return skillCards().flatMap((card) => {
    if (!known && card.kind === "skill") return [];
    const { self, target } = card.sides;
    const nameOf = (side) => (!side ? "" : gm || !nameHidden(side.token) ? side.token.name : "");
    const who = { roller: nameOf(self) || say("Someone"), other: nameOf(target) || say("Someone") };
    const rows = rowsOf(card).map((row) => ({ ...row, name: nameOf(card.sides[row.side]) || say("Someone"), note: noteOf(row) }))
      // A player's: their own creatures, and what their own roll gives them: its damage, an opening for their attacks.
      .map((row) => (gm || answers(row.actor) ? row : { ...row, parts: row.parts.filter(({ kind, can, state }) => can && (["guard", "follow", "keep", "cleave"].includes(kind) || (kind === "damage" && state === "open"))) }))
      .map((row) => ({ ...row, parts: row.parts.filter((part) => gm || seen(part, known)) })).filter(({ parts }) => parts.length);
    const rerolls = !gm && answers(self.actor) && rerollable(card) ? rerollsOf({ token: self, save: { message: card.message, rerolled: card.rerolled } }) : [];
    if (!rows.length && !rerolls.length) return [];
    const parts = rows.flatMap((row) => row.parts);
    const open = parts.some(doable) || rerolls.length > 0;
    if (!shows(`skill:${card.id}`, !open, parts.map(({ key, state, rolled }) => `${key}${state}${rolled?.total ?? ""}`).join())) return [];
    if (card.kind === "hold") who.held = rows.map(({ name }) => name).join(", ");
    const { about, chip } = headOf(card, who, gm);
    // A player learns the DC of their own creatures' saves only against another player's.
    const dc = seesDc({ caster: self.actor });
    const does = async (action, event, button) => {
      const row = rows.find(({ side }) => side === button.dataset.row);
      if (action === "reroll") return rerollSkill(card, button.dataset.resource);
      if (action === "undoResult") return takeBack(card, row);
      if (action === "everyone") {
        for (const each of rows) for (const part of each.parts.filter(atOnce)) await doPart(card, each, part, event);
        return undefined;
      }
      const part = row?.parts.find(({ key }) => key === button.dataset.key);
      if (part?.kind === "cleave") return secondMenu(button, card, (uuid) => doPart(card, row, part, event, uuid));
      return part ? doPart(card, row, part, event, button.dataset.way ?? null) : undefined;
    };
    const time = card.message ? undefined : since(card.id);
    return [{ key: `skill:${card.id}`, tells: parts.flatMap((part) => [part.message, part.rolled?.message]), card: { id: shownAs(card), message: card.message, time }, rows: rows.map((row) => ({ actor: row.actor.uuid, token: row.token.actor ? row.token : { actor: row.actor, name: row.name } })), does, settled: !open, html: skillCard(card, rows, { gm, about, chip, who, rerolls, dc }) }];
  });
}

// The card of an activity that is several Strikes: Flurry of Blows, Double Slice, Hunted Shot. A row for each Strike with
// its weapon, its target and its roll; then the damage of the hits, as one roll where the activity says so. It stands with
// the others above the dock (ui/incoming.js).
import { I18N } from "../constants.js";
import { isHit, missedBy } from "../domain/attacks.js";
import { costSpend } from "../domain/glyphs.js";
import { signed } from "../foundry/actor-data.js";
import { nameHidden } from "../foundry/creature.js";
import { countAnyway, rollFlat } from "../foundry/flat-check.js";
import { rerollsOf, seesDc, seesDegree } from "../foundry/incoming.js";
import { attacksBefore, closePair, lotsOf, mayAddMore, onlySpend, outcomeOf, pairs, pickTarget, pickWay, rollLot, rollNext, sayBefore, sayOutcome, strikesOf, toggleMore } from "../foundry/paired.js";
import { setting } from "../settings.js";
import { cardName } from "./dealt.js";
import { esc, stillImage, tip, tipName } from "./dock-view.js";
import { flatSay } from "./flat-check.js";
import { openMenu } from "./menu.js";
import { mustAsk, openTargets } from "./strike-target.js";
import { act, icon, inCards, row, turnCard } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Paired.${key}`, data) : game.i18n.localize(`${I18N}.Paired.${key}`));
const degreeName = (outcome) => game.i18n.localize(`PF2E.Check.Result.Degree.Attack.${outcome}`);
const REROLL_ICONS = { "hero-points": "hand-sparkles", "mythic-points": "star" };
const SAID = ["success", "criticalSuccess", "failure"];
const face = (img) => (img ? `<img src="${esc(stillImage(img))}" alt="">` : "");
const at = (n) => `data-n="${n}"`;
const line = (n, html) => `<div class="docker-in-row docker-pair-row"><small class="docker-pair-n">${esc(say(`Nth.${n + 1}`))}</small>${html}</div>`;
const grow = '<span class="docker-in-grow"></span>';
const arrow = '<i class="fa-solid fa-arrow-right docker-pair-to" inert></i>';
const picker = (action, n, img, name, one, hint) => (one ? `<span class="docker-pair-what">${face(img)}<span>${esc(name)}</span></span>`
  : `<button type="button" class="docker-pair-pick" data-in="${action}" ${at(n)} ${tip(hint)}>${face(img)}<span>${esc(name)}</span><i class="fa-solid fa-caret-down" inert></i></button>`);

/** A Strike still to be made. `strike`: { n, name, img, choices, target, targetImg, sameTarget, bonus, next, last }. */
function toRoll(strike) {
  const { n, name, img, choices, target, targetImg, sameTarget, bonus, next, last } = strike;
  const whom = sameTarget ? `<small>${esc(say("SameTarget"))}</small>` : `${arrow}${picker("target", n, targetImg, target || say("NoTarget"), false, say("PickTarget"))}`;
  const mod = bonus === null ? "" : signed(bonus);
  return line(n, `${picker("weapon", n, img, name, choices < 2, say("PickWeapon"))}${whom}${grow}${next ? act("strike", `${icon("dice-d20")}${esc(mod || say("Roll"))}`, last ? "docker-in-go" : "", `${at(n)} ${tipName(say("RollOne", { name }))}`) : `<span class="docker-pair-mod">${esc(mod)}</span>`}`);
}

/** One that was made. `strike`: also { outcome, asks, result, by, rerolls, lot, gm }: `asks`, the user has to say how it went; `lot`, whose damage its button rolls. */
function rolled(strike) {
  const { n, name, img, target, sameTarget, outcome, asks, result, by, rerolls, lot, gm } = strike;
  const { total, flat, rerolled: again, rerolledWith, said } = result;
  const mark = again ? `<i class="fa-solid fa-${REROLL_ICONS[rerolledWith] ?? "dice"} docker-in-rerolled" inert></i>` : "";
  const failed = flat?.state === "failed";
  const cls = failed ? "docker-in-void" : outcome && !asks ? `docker-in-${isHit(outcome) ? "good" : "bad"}` : "";
  const words = [`<b class="${cls}"${outcome && !asks && !failed ? ` data-degree="${outcome}"` : ""}>${mark}${esc(total ?? "")}${outcome && !asks && !failed ? ` ${esc(degreeName(outcome))}` : ""}</b>`];
  const under = [sameTarget ? "" : target, !failed && by ? say("MissedBy", { n: by }) : ""].filter(Boolean).join(" · ");
  if (flat?.state === "open" && (asks || isHit(outcome))) words.push(act("rollFlat", `${icon("dice-d20")}${esc(inCards("RollFlat"))}`, "", at(n)));
  if (failed) words.push(`<small ${tip(flatSay("Misses"))}>${esc(say("FlatFailed", { n: flat.total }))}</small>`, gm ? act("countAnyway", esc(flatSay("Count")), "", at(n)) : "");
  else if (asks) words.push(`<span class="docker-pair-seg">${SAID.map((one) => act("say", esc(degreeName(one)), "", `${at(n)} data-outcome="${one}" aria-pressed="${said === one}"`)).join("")}</span>`);
  words.push(...rerolls.map((entry) => act("reroll", `${icon(REROLL_ICONS[entry.resource])}${esc(say("Reroll"))}`, "", `${at(n)} data-resource="${esc(entry.resource)}" ${tip(inCards(`Left.${entry.resource}.${entry.left === 1 ? "One" : "Many"}`, { n: entry.left }))}`)));
  if (lot) words.push(act("damage", `${icon("dice-d20")}${esc(say("Damage"))}`, "docker-in-go", `data-lot="${lot.join()}"`));
  return line(n, `<span class="docker-pair-what">${face(img)}<span>${esc(name)}</span>${under ? `<small>${esc(under)}</small>` : ""}</span>${grow}${words.filter(Boolean).join("")}`);
}

/** `view`: { name, img, from, to, chip, tone, strikes, before, more, lot, note, mine, started, done }. */
export function pairCard(card, view) {
  const { strikes, before, more, lot, note, started, done } = view;
  const left = strikes.filter(({ result }) => !result).length;
  const rows = strikes.map((strike) => (strike.result ? rolled(strike) : toRoll({ ...strike, last: left === 1 })));
  // With one to go, its own button is all there is to press.
  if (!done && left > 1) {
    const seg = before === null || started ? "" : `<small>${esc(say("Before"))}</small><span class="docker-pair-seg">${["None", "One", "More"].map((key, n) => act("before", esc(say(`Attacks.${key}`)), "", `${at(n)} aria-pressed="${before === n}"`)).join("")}</span>`;
    const third = more === null ? "" : act("more", esc(say("Third")), "", `aria-pressed="${more}" ${tip(say("ThirdHint"))}`);
    const all = act("strikes", `${icon("dice-d20")}${esc(left === 2 && strikes.length === 2 ? say("RollBoth") : say("RollAll"))}`, "docker-in-go");
    rows.push(row(`${seg}${third}${grow}${all}`));
  } else if (done && (lot || note)) {
    rows.push(row(`${lot ? act("damage", `${icon("dice-d20")}${esc(lot.length > 1 ? say("Together") : inCards("RollDamage"))}`, "docker-in-go", `data-lot="${lot.join()}"`) : ""}${note ? `<small>${esc(note)}</small>` : ""}`));
  }
  const side = started ? "" : act("onlySpend", icon("comment"), "docker-in-x", tipName(say("OnlySpend")));
  return turnCard({ kind: "paired", card, img: view.img, title: view.name, about: view.to ? inCards("At", { who: view.from, target: view.to }) : view.from, chip: view.chip, mine: view.mine, tone: view.tone, side, rows });
}

const targetName = (token) => (!token ? "" : game.user.isGM || !nameHidden(token.document) ? cardName({ actor: token.actor, name: token.document.name }) : say("Someone"));

function viewOf(state, strikes, token) {
  const known = seesDegree();
  const mode = setting("strikeRerolls");
  const done = state.rolled >= strikes.length;
  const lots = lotsOf(state, strikes, known);
  const single = lots.length === 1;
  const aimed = [...new Set(strikes.map(({ target }) => target))];
  const shown = strikes.map((strike) => {
    const { n, way, choices, target, bonus } = strike;
    const result = strike.result?.message ? strike.result : null;
    const base = { n, name: way.name, img: way.img, choices: new Set(choices.map(({ key }) => key)).size, target: targetName(target), targetImg: target?.document.texture?.src ?? null, bonus, next: n === state.rolled, result };
    if (!result) return { ...base, sameTarget: state.rule.target === "same" && n > 0 };
    const outcome = outcomeOf(result, known);
    const mine = { token: { actor: state.makers[n] }, save: { message: result.message, rerolled: result.rerolled } };
    const open = mode !== "off" && result.message.isRerollable && result.flat?.state !== "failed" && (known && result.outcome ? !isHit(outcome) : mode === "always" && !isHit(outcome));
    return {
      ...base, sameTarget: aimed.length === 1, outcome, asks: !(known && result.outcome), gm: game.user.isGM,
      by: known && seesDc({ caster: target?.actor }) ? missedBy(result) : null, rerolls: open && !state.damaged.size ? rerollsOf(mine) : [],
      lot: single ? null : lots.find((lot) => lot.at(-1) === n) ?? null,
    };
  });
  const hits = shown.filter(({ outcome }) => isHit(outcome)).length;
  const told = done && shown.every(({ outcome }) => outcome);
  const cost = costSpend(state.cost).actions + (state.more ? state.rule.more.cost : 0);
  const { note } = state.rule;
  const names = [...new Set(aimed.filter(Boolean))];
  return {
    strikes: shown, done, lot: single ? lots[0] : null, started: state.paid, mine: !game.user.isGM, name: state.name, img: state.img, from: token.name,
    to: names.length === 1 ? targetName(names[0]) : names.length ? say("Creatures", { n: names.length }) : "",
    before: Array.isArray(state.rule.map) ? null : Math.min(2, attacksBefore(state)), more: mayAddMore(state) ? state.more : null,
    chip: told ? say(hits === 0 ? "Hits.None" : hits === 1 ? "Hits.One" : "Hits.Many", { n: hits }) : cost ? say(cost === 1 ? "Cost.One" : "Cost.Many", { n: cost }) : "",
    tone: told ? (hits ? "good" : "bad") : "",
    note: done && note && (["Recharge", "Parry"].includes(note) || hits === strikes.length) ? say(`Note.${note}`) : "",
    settled: done && !lots.length && told && !shown.some(({ rerolls }) => rerolls?.length),
  };
}

function weaponMenu(state, { n, way, choices }, anchor) {
  openMenu(anchor, {
    title: say("WeaponFor", { n: say(`Nth.${n + 1}`) }),
    items: choices.map(({ key, name, img, ranged, thrown }) => ({ value: key, label: thrown && ranged ? say("Thrown", { name }) : name, img, cls: key === way.key ? "docker-next" : "" })),
    onPick: (key) => pickWay(state, n, key),
  });
}

/** Asks whom a Strike is for. Resolves to whether one was picked, "nobody" too. */
function askTarget(state, { n, way }, anchor) {
  const taken = state.rule.target === "different" ? state.targets.filter((token, i) => i !== n && token) : [];
  return openTargets(anchor, { actor: state.makers[n], strike: way.strike, except: taken, onPick: (token) => pickTarget(state, n, token) });
}

/** Rolls the next Strike, after asking whom it is for when nothing says so. */
async function strikeOn(state, event, anchor) {
  const next = strikesOf(state)?.[state.rolled];
  if (!next) return false;
  if (!next.target && mustAsk(state.makers[next.n]) && !(await askTarget(state, next, anchor))) return false;
  return rollNext(state, event);
}

/** For the cards above the dock (ui/incoming.js). */
export function pairEntries(shows) {
  return pairs().flatMap((state) => {
    const strikes = strikesOf(state);
    // The weapon was put away: nothing to strike with.
    if (!strikes || strikes.some(({ way }) => !way)) return [];
    const { actor } = state;
    const token = actor.token ?? actor.getActiveTokens(true, true)[0] ?? { name: actor.name, texture: { src: actor.img } };
    const card = { id: `pair-${state.id}`, actor: actor.uuid, time: state.at, name: state.name };
    const view = viewOf(state, strikes, token);
    if (!shows(card.id, view.settled, strikes.map(({ result }) => `${result?.total}${result?.outcome}`).join())) return [];
    const does = async (action, event, button) => {
      const n = Number(button.dataset.n);
      const strike = strikes[n];
      // The button is drawn anew while a menu is open: the card stays where it is.
      const anchor = button.closest("article") ?? button;
      if (action === "weapon") return weaponMenu(state, strike, button);
      if (action === "target") return void askTarget(state, strike, button);
      if (action === "before") return sayBefore(state, n);
      if (action === "more") return toggleMore(state);
      if (action === "onlySpend") return onlySpend(state);
      if (action === "strike") return strikeOn(state, event, anchor);
      if (action === "strikes") {
        while (state.rolled < state.rule.strikes.length) if (!(await strikeOn(state, event, anchor))) return undefined;
        return undefined;
      }
      if (action === "say") return sayOutcome(state, n, button.dataset.outcome);
      if (action === "rollFlat") return rollFlat(strike.result.message);
      if (action === "countAnyway") return countAnyway(strike.result.flat.check);
      if (action === "reroll") return game.pf2e.Check.rerollFromMessage(strike.result.message, { resource: button.dataset.resource });
      return action === "damage" ? rollLot(state, button.dataset.lot.split(",").map(Number), event, seesDegree()) : undefined;
    };
    const also = [...new Set(state.targets.filter(Boolean))].map((target) => ({ actor: target.actor.uuid, token: target.document }));
    return [{ key: card.id, card, rows: [{ actor: actor.uuid, token }], also, does, close: () => closePair(state), tells: strikes.flatMap(({ result }) => [result?.message, result?.flat?.check]), settled: view.settled, stays: true, html: pairCard(card, view) }];
  });
}

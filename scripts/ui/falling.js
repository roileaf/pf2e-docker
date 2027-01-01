// The cards of a fall (foundry/falling.js): a flyer late in its turn that hasn't flown, then what the fall does, the
// reactions against it, and taking it back. The GM sets how far it is.
import { I18N } from "../constants.js";
import { aloft, callOff, catches, catchWith, falls, foreseeFall, helpsOf, hover, land, resultOf, saveWith, savesOf, setEdge, setFeet, staysUp, undoFall } from "../foundry/falling.js";
import { signed } from "../foundry/actor-data.js";
import { reactionSpent } from "../foundry/incoming.js";
import { chosen } from "../foundry/life.js";
import { STEP } from "../domain/falling.js";
import { forecast, mainText, over, overView } from "./dealt.js";
import { esc, tip, tipName } from "./dock-view.js";
import { act, icon, inCards, result, row, since, turnCard, undo } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Fall.${key}`, data) : game.i18n.localize(`${I18N}.Fall.${key}`));
const glyph = (text) => `<span class="docker-in-glyph" aria-hidden="true">${text}</span>`;
const actionName = (slug) => game.i18n.localize(game.pf2e.actions.get(slug)?.name ?? slug);
const damageText = (damage) => (damage ? say("Damage", { n: damage }) : say("NoDamage"));
const proneChip = () => `<span class="docker-in-lands"><img src="systems/${game.system.id}/icons/conditions/prone.webp" alt="">${esc(game.i18n.localize("PF2E.ConditionTypeProne"))}</span>`;
const stepper = (action, label, value) => `<span class="docker-in-step"><small>${esc(label)}</small>${act(`${action}Down`, icon("minus"), "", tipName(say("Less")))}<b>${esc(value)}</b>${act(`${action}Up`, icon("plus"), "", tipName(say("More")))}</span>`;

/** "Cat Fall: 25 feet shorter · Plumekith: half damage". */
const helpText = (helps) => helps.map(({ name, none, less, half, double, stands }) => say("Help", { name, what: [none ? say("HelpNone") : "", less ? say("HelpLess", { n: less }) : "", half ? say("HelpHalf") : "", double ? say("HelpDouble") : "", stands ? say("HelpStands") : ""].filter(Boolean).join(", ") })).join(" · ");

/** `view`: { own, name, img }. */
export const aloftCard = (card, { up }, { own, name, img }) => turnCard({
  kind: "aloft", card, img, mine: own, title: own && !game.user.isGM ? say("InAir") : say("TheirInAir", { name }), about: say("FlyOrFall"), chip: say("Up", { n: up }),
  rows: [row(`${act("hover", `${glyph("1")}${esc(say("Hover"))}`, "docker-in-go", tip(say("HoverHint")))}${act("staysUp", esc(say("StaysUp")), "", tip(say("StaysUpHint")))}`)],
});

/** `view`: { own, gm, name, img, what, soft, ways, saves, helps, spent, over }. `own`: who decides; the GM's card otherwise. */
export function fallCard(card, { record, result: comes }, view) {
  const { check, step } = record;
  const mine = view.own && !view.gm;
  const base = { kind: "fall", card, img: view.img, mine, chip: damageText(comes.damage), title: mine ? say("Falling") : say("TheirFalling", { name: view.name }), about: say(`Why.${record.why}`, { feet: say("Feet", { n: record.feet }) }) };
  if (step === "done") {
    const title = mine ? say(record.holds ? "HoldsOn" : "Landed") : say(record.holds ? "TheirHoldsOn" : "TheirLanded", { name: view.name });
    return turnCard({ ...base, title, tone: comes.damage ? "" : "good", rows: [view.over ? over(view.over).replace(/data-in="undo"/, 'data-in="undoFall"') : row(`<b class="docker-in-good">${esc(say("Unhurt"))}</b>${undo("undoFall")}`)] });
  }
  const said = check ? `${result(check)}<small>${esc(say(`Came.${check.slug}.${comes.holds || !comes.damage ? "good" : check.outcome === "criticalFailure" && check.slug === "grab-an-edge" ? "worst" : "bad"}`))}</small>` : "";
  const sets = view.gm ? row(`${stepper("feet", say("Fell"), say("Ft", { n: record.feet }))}${check ? "" : stepper("edge", say("EdgeDc"), record.dc)}`) : "";
  const helped = view.helps.length ? row(`<small>${esc(helpText(view.helps))}</small>`) : "";
  if (!view.own) return turnCard({ ...base, rows: [row(said), helped, sets, row(act("remind", `${icon("bell")}${esc(inCards("Remind", { name: view.name }))}`, "", `data-actor="${esc(card.actor)}"`))] });
  const change = view.what ? forecast(view.what, card.actor).replace(/<\/div>$/, `${comes.prone ? proneChip() : ""}</div>`) : "";
  const take = act(comes.damage ? "take" : "land", comes.damage ? `${icon("droplet")}${esc(mainText(view.what.total))}` : esc(say(comes.holds ? "Hold" : "Land")), "docker-in-go");
  const ways = (comes.damage ? view.ways : []).map(({ slug, mod }) => act("catch", `${glyph("R")}${esc(actionName(slug))}`, "", `data-slug="${esc(slug)}" ${tip(`${signed(mod)}`)}`)).join("");
  const saves = comes.damage ? view.saves.map(({ id, name, free }) => act("save", `${glyph(free ? "F" : "R")}${esc(name)}`, "", `data-item="${esc(id)}"`)).join("") : "";
  const soft = comes.damage && !comes.holds && view.soft !== null ? act("soft", esc(view.soft ? say("Soft", { n: view.soft }) : say("SoftNone")), "", tip(say("SoftHint"))) : "";
  const spent = (ways || saves) && view.spent ? `<em>${esc(inCards("ReactionSpent"))}</em>` : "";
  return turnCard({ ...base, rows: [row(said), helped, change, sets, row(`${take}${ways}${saves}${soft}${spent}`)] });
}

function aloftEntries(shows, answers) {
  const now = aloft();
  if (!now || !answers(now.actor)) return [];
  const { actor, token, combatant } = now;
  const id = `aloft-${combatant.id}-${game.combat.round}`;
  const key = `${id}:${actor.uuid}`;
  if (!shows(key, false)) return [];
  const card = { id, actor: actor.uuid, time: since(id) };
  const does = (action, event) => (action === "hover" ? hover(actor, event) : staysUp(now));
  return [{ key, card, rows: [{ actor: actor.uuid, token }], does, html: aloftCard(card, now, { own: true, name: token.name, img: token.texture?.src || actor.img }) }];
}

/** For the cards above the dock (ui/incoming.js). */
export function fallEntries(shows, answers) {
  return [...aloftEntries(shows, answers), ...falls().flatMap((fall) => {
    const { actor, token, record } = fall;
    const own = answers(actor);
    const { isGM } = game.user;
    if (!own && !isGM) return [];
    const done = record.step === "done";
    const id = `fall-${record.id}`;
    const key = `${id}:${actor.uuid}`;
    if (!shows(key, done, String(record.doneAt))) return [];
    const taken = game.messages.get(record.taken);
    const what = done || !fall.result.damage ? null : foreseeFall(actor, fall.result.damage);
    // Its resistance or immunity takes all of it.
    const unhurt = Boolean(what?.sure) && !what.total;
    const softly = done ? null : resultOf(actor, record, true).damage;
    const view = {
      own, gm: isGM, name: token.name, img: isGM ? token.texture?.src || actor.img : actor.img, ways: own && !done ? catches(actor, record) : [], spent: reactionSpent(actor), saves: own && !done ? savesOf(actor, record) : [], helps: done ? [] : helpsOf(actor, record),
      what: what && { ...what, life: chosen(what.life, id, actor.uuid) }, soft: softly && foreseeFall(actor, softly).total, over: taken ? overView({}, { actor: actor.uuid, token }, [taken]) : null,
    };
    const card = { id, actor: actor.uuid, time: record.at, name: say("Falling"), reminder: "Fall", message: { id } };
    const does = (action, event, button) => {
      if (action === "take" || action === "land" || action === "soft") return land(actor, token, { soft: action === "soft", mark: id });
      if (action === "catch") return catchWith(actor, button.dataset.slug, event);
      if (action === "save") return saveWith(actor, button.dataset.item, event);
      if (action === "undoFall") return undoFall(actor, token);
      const by = action.endsWith("Up") ? 1 : -1;
      return action.startsWith("feet") ? setFeet(actor, by * STEP) : action.startsWith("edge") ? setEdge(actor, by) : null;
    };
    // The GM closes it while it falls: it didn't.
    return [{ key, card, rows: [{ actor: actor.uuid, token }], does, tells: [record.check?.message], settled: done, ...(done || !isGM ? {} : { close: () => callOff(actor) }), html: fallCard(card, { ...fall, result: unhurt ? { ...fall.result, damage: 0, prone: false } : fall.result }, view) }];
  })];
}

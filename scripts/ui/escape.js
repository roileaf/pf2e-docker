// The card of a held creature's turn: who holds it, the ways out with the best first, and what the roll did. The GM is
// asked who it is only when nothing says so.
import { I18N } from "../constants.js";
import { signed } from "../foundry/actor-data.js";
import { candidates, escapeWith, heldNow, mayReroll, rerollEscape, tellHolder, undoEscape } from "../foundry/escape.js";
import { setting } from "../settings.js";
import { esc, tip } from "./dock-view.js";
import { act, icon, result, row, since, turnCard, undo } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Escape.${key}`, data) : game.i18n.localize(`${I18N}.Escape.${key}`));
const conditionName = (slug) => game.i18n.localize(`PF2E.ConditionType${slug.charAt(0).toUpperCase()}${slug.slice(1)}`);

/** Who may know what a roll needs: the GM, or all when the table shares it. */
const seesNeed = () => Boolean(game.user.isGM || setting("rollNeededShared") || game.pf2e.settings?.metagame?.dcs);
const need = (way, view) => (view.need && way.need ? ` · ${way.need}+` : "");

function waysHtml(held, view) {
  const { ways, record, map } = held;
  if (record) {
    const [best] = ways;
    return best ? act("escape", `${icon("dice-d20")}${esc(say("Again"))}${map ? ` ${signed(-5 * map)}` : ""}${esc(need(best, view))}`, "docker-in-go", `data-way="${esc(best.slug)}" ${tip(`${best.label} ${signed(best.mod)}`)}`) : "";
  }
  return ways.map((way, i) => act("escape", `${i ? "" : icon("dice-d20")}${esc(way.label)} ${signed(way.mod)}${esc(need(way, view))}`, i ? "" : "docker-in-go", `data-way="${esc(way.slug)}"`)).join("");
}

/** `view`: { own, gm, name, img, need, reroll, ask }. `own`: the one who rolls. `ask`: who it could be, for the GM. */
export function escapeCard(card, held, view) {
  const { record, holder, free, left } = held;
  const slug = held.hold?.slug ?? record.slug;
  const from = free ? { name: record.from, hidden: record.hidden } : holder;
  const by = from?.name && (view.gm || !from.hidden) ? from.name : "";
  const state = conditionName(slug);
  const who = view.own && !view.gm ? "Your" : "Their";
  const said = record ? result(record) : "";
  const base = { kind: "escape", card, img: view.img, mine: view.own };
  if (free) {
    return turnCard({ ...base, tone: "good", title: say(`${who}Free`, { name: view.name }), about: by ? say("From", { name: by }) : view.name, chip: say("Free"), rows: [row(`${said}<small>${esc(say("Removed", { state }))}</small>${undo("undoEscape")}`)] });
  }
  const title = say(`${who}${record ? "Still" : ""}Held`, { name: view.name, state: state.toLocaleLowerCase() });
  if (view.ask) {
    const picks = view.ask.map((one, i) => act("holder", esc(say("Pick", one)), "", `data-pick="${i}"`)).join("");
    return turnCard({ ...base, title: say("Who", { name: view.name }), about: state, chip: state, rows: [row(`${picks}${act("setDc", esc(say("SetDc")))}`)] });
  }
  const over = Boolean(record?.blocked);
  const can = view.own && !over && left;
  const about = [by ? say("By", { name: by }) : "", can ? say("Cost") : ""].filter(Boolean).join(" · ") || view.name;
  const reroll = view.own && view.reroll ? act("rerollEscape", `${icon("hand-sparkles")}${esc(say("Reroll"))}`) : "";
  let does;
  if (over) does = `${said}<small>${esc(say(`${who}Blocked`))}</small>${reroll}`;
  else if (!holder && view.own) does = `<em>${esc(say("Asking"))}</em>`;
  else does = `${said}${can ? waysHtml(held, view) : ""}${reroll}`;
  return turnCard({ ...base, tone: over ? "bad" : "", title, about, chip: state, rows: [row(does)] });
}

/** For the cards above the dock (ui/incoming.js). */
export function escapeEntries(shows, answers, undoFor) {
  const held = heldNow();
  if (!held) return [];
  const { actor, token, turn, record, holder, free, left } = held;
  const { isGM } = game.user;
  const own = answers(actor);
  const ask = isGM && !free && !holder;
  if (!own && !(isGM && (ask || record))) return [];
  if (!record && !left) return [];
  const reroll = own && mayReroll(actor, record);
  const card = { id: `escape-${turn}`, actor: actor.uuid, time: record?.at ?? since(`escape-${turn}`), name: say("Title") };
  const key = `${card.id}:${actor.uuid}`;
  const over = free || (Boolean(record) && !ask && !reroll && (!own || record.blocked || !left));
  if (!shows(key, over, `${record?.total}${record?.outcome}`, free ? undoFor : undefined)) return [];
  const view = { own, gm: isGM, name: token.name, img: actor.img, need: seesNeed(), reroll, ask: ask ? candidates(actor) : null };
  const does = (action, event, button) => {
    if (action === "escape") return escapeWith(actor, button.dataset.way, event);
    if (action === "rerollEscape") return rerollEscape(actor);
    if (action === "undoEscape") return undoEscape(actor);
    if (action === "holder") return tellHolder(actor, held.hold, view.ask[Number(button.dataset.pick)]);
    return action === "setDc" ? askDc(actor, held.hold) : null;
  };
  return [{ key, card, rows: [{ actor: actor.uuid, token }], does, settled: over, html: escapeCard(card, held, view) }];
}

async function askDc(actor, hold) {
  const dc = await foundry.applications.api.DialogV2.prompt({
    window: { title: say("DcTitle") },
    content: `<div class="form-group"><label>${esc(say("DcFor", { name: actor.name }))}</label><input type="number" name="dc" min="1" max="60" step="1" value="15" autofocus></div>`,
    ok: { label: say("DcSet"), callback: (_event, button) => button.form.elements.dc.valueAsNumber },
    rejectClose: false,
  });
  return Number.isFinite(dc) ? tellHolder(actor, hold, { dc }) : null;
}


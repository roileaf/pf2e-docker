// A player's turn is next: a line above the dock, in the order that player sees.
import { I18N, MODULE_ID } from "../constants.js";
import { nameHidden } from "../foundry/creature.js";
import { momentOf, upNext } from "../foundry/moment.js";
import { setting } from "../settings.js";
import { esc } from "./dock-view.js";
import { act, icon, since, turnCard } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Next.${key}`, data) : game.i18n.localize(`${I18N}.Next.${key}`));

/** The creature on the dock: its status row says it is next by itself. */
let onDock = null;

/** Told by the dock: whose uuid it shows, or null. */
export function dockShows(uuid) {
  if (uuid === onDock) return;
  onDock = uuid;
  Hooks.callAll(`${MODULE_ID}.dockShows`, uuid);
}

/** Monk's Combat Details says it too. */
function saidByMonk() {
  if (!game.modules.get("monks-combat-details")?.active) return false;
  try {
    return Boolean(game.settings.get("monks-combat-details", "shownextup"));
  } catch {
    return false;
  }
}

/** `view`: { name, img, after, several, dock }: `after` is whoever acts now, "" when that is hidden; `several`: this user has more creatures. */
export const nextCard = (card, { name, img, after, several, dock }) => turnCard({
  kind: "next", card, img, mine: true, title: several ? say("NameIsNext", { name }) : say("YouAreNext"), about: after ? say("After", { name: after }) : "", chip: "",
  rows: [dock ? `<div class="docker-in-row">${act("openActions", `${icon("list-check")}${esc(say("OpenActions"))}`, "docker-in-go")}</div>` : ""],
});

export function nextEntries(shows, answers) {
  const { combat } = game;
  if (game.user.isGM || !combat?.started || !setting("nextTurnShow") || saidByMonk()) return [];
  const mine = combat.turns.filter(({ actor, token }) => actor && token && answers(actor));
  const next = mine.find(({ actor }) => upNext(actor, combat));
  const acting = combat.combatant;
  if (!next || !acting || next === acting) return [];
  const { actor, token } = next;
  if (actor.uuid === onDock && momentOf(actor) === "wait") return [];
  const id = `next-${combat.id}-${combat.round}-${acting.id}`;
  const card = { id, actor: actor.uuid, time: since(id) };
  const key = `${id}:${actor.uuid}`;
  if (!shows(key, false)) return [];
  const after = acting.hidden || nameHidden(acting.token) ? "" : acting.token?.name ?? "";
  const dock = Boolean(setting("dockEnabled") && setting("dockShow"));
  const does = () => { Hooks.callAll(`${MODULE_ID}.openActions`, actor); };
  // The first to give way: it is news, nothing that waits.
  return [{ key, card, rows: [{ actor: actor.uuid, token }], does, settled: true, html: nextCard(card, { name: token.name, img: token.texture?.src || actor.img, after, several: mine.length > 1, dock }) }];
}

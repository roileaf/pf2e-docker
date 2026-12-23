// Poisons, diseases and curses as PF2e Afflictioner keeps them. It holds the stages, asks for the saves in the chat and
// works out what they do; the dock shows where each stands and presses its buttons.
import { SAVE_TYPES } from "../domain/incoming.js";
import { afflictionState, unnoticed } from "../domain/afflictions.js";

const AFFLICTIONER = "pf2e-afflictioner";
const PROMPT = ".affliction-roll-initial-save, .affliction-roll-save";

const active = () => Boolean(game.modules?.get?.(AFFLICTIONER)?.active);

function says(key) {
  try {
    return game.settings.get(AFFLICTIONER, key) === true;
  } catch {
    return false;
  }
}

/** It keeps them on the actor, or on the token of a creature that isn't linked. */
const listOf = (actor) => (actor?.token ?? actor)?.flags?.[AFFLICTIONER]?.afflictions ?? {};
const placed = (actor) => actor?.token?.object ?? actor?.getActiveTokens?.(true)[0] ?? null;
const stateOf = (affliction) => afflictionState(affliction, { round: game.combat?.started ? game.combat.round : null, time: game.time.worldTime });
/** What a player may not know: which affliction it is, where Afflictioner's own messages don't say. */
const nameless = () => !game.user.isGM && says("anonymizeSaveMessages");

/** A creature's afflictions for the dock: [{ id, name, type, stage, stages, onset, first, next, does, treated }]. Null name: not told. */
export function afflictionList(actor) {
  if (!active()) return [];
  const hidden = !game.user.isGM && says("gmRollMysteriousSaves");
  return Object.values(listOf(actor))
    // The GM rolls the first save of these in secret: they show once they do something.
    .filter((affliction) => !(hidden && unnoticed(affliction) && (affliction.needsInitialSave || affliction.inOnset)))
    .map((affliction) => ({ ...stateOf(affliction), id: affliction.id, name: nameless() ? null : affliction.name, type: affliction.type ?? "", treated: Boolean(affliction.treatedThisStage) }))
    .map((entry) => (entry.name === null ? { ...entry, does: "" } : entry));
}

// The saves Afflictioner asked for, by message: read off the page, where its buttons are.
const prompts = new Map();

/** Reads one of its requests off a message as it is drawn. True when it is one. */
export function readPrompt(message, html) {
  const button = active() ? html.querySelector?.(PROMPT) : null;
  if (!button) return prompts.delete(message.id);
  const { tokenId, actorId, afflictionId, dc, blindRoll } = button.dataset;
  const { stage, name, type } = prompts.get(message.id) ?? {};
  prompts.set(message.id, { stage, name, type, tokenId, actorId, afflictionId, dc: Number(dc), blind: blindRoll === "true" });
  return true;
}

/** A request as a card's fact for domain/incoming.js, or null. */
export function promptFact(message) {
  const prompt = prompts.get(message.id);
  if (!prompt) return null;
  const token = canvas.tokens?.get(prompt.tokenId)?.document ?? game.actors.get(prompt.actorId)?.getActiveTokens(true, true)[0] ?? null;
  const actor = token?.actor ?? game.actors.get(prompt.actorId);
  if (!actor) return null;
  const affliction = listOf(actor)[prompt.afflictionId];
  // Kept for once it is over; the stage it was at says whether the save has been settled.
  if (affliction) Object.assign(prompt, { stage: prompt.stage ?? affliction.currentStage, name: affliction.name, type: affliction.saveType });
  const settled = !says("requireSaveConfirmation") || !affliction || affliction.currentStage !== prompt.stage;
  const type = SAVE_TYPES.includes(prompt.type) ? prompt.type : "fortitude";
  return {
    kind: "card", id: message.id, message, item: null, name: nameless() ? "" : prompt.name ?? "", img: null, caster: null, casterToken: null,
    saves: [{ type, dc: Number(affliction?.dc) || prompt.dc, basic: false }], damaging: false,
    affliction: prompt.afflictionId, gone: !affliction, blind: prompt.blind,
    // Until the GM confirms the save, the stage is still the old one.
    now: !settled || nameless() ? null : affliction ? stateOf(affliction) : "gone",
    // It works out the new stage at once, so a reroll would come too late, unless the GM confirms first.
    targets: [{ actor: actor.uuid, token: token ?? { actor, name: actor.name }, save: null, fixed: settled }],
  };
}

/** Presses the request's own button, so Afflictioner rolls the save and takes it from there. */
export function pressPrompt(message, shiftKey = false) {
  for (const log of [ui.chat?.element, ui.chat?.popout?.element, document.querySelector("#chat-notifications")]) {
    const button = [...(log?.querySelectorAll(`[data-message-id="${message.id}"] :is(${PROMPT})`) ?? [])].find((b) => !b.disabled);
    if (button) return button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey }));
  }
  return false;
}

/** What can be done about one: "save" and "manage" are the GM's. */
export function afflictionChoices(actor, id) {
  const affliction = listOf(actor)[id];
  if (!affliction) return [];
  const here = Boolean(placed(actor));
  return [
    ...(game.user.isGM && here ? ["save"] : []),
    ...(here && !affliction.treatedThisStage && ["poison", "disease"].includes(affliction.type) ? ["treat"] : []),
    ...(game.user.isGM ? ["manage"] : []),
  ];
}

export function handleAffliction(actor, id, choice) {
  const { api } = game.modules.get(AFFLICTIONER);
  const affliction = listOf(actor)[id];
  const token = placed(actor);
  if (!affliction) return undefined;
  if (choice === "manage") return api.openManager(token ? { filterTokenId: token.id } : { filterActorId: actor.id });
  if (choice === "treat") return api.promptTreatment(token, affliction);
  return affliction.needsInitialSave ? askFirstSave(actor, affliction, token) : api.promptSave(token, affliction);
}

/** The first save was asked for as it was added; asked again, it must not be added a second time. */
function askFirstSave(actor, affliction) {
  const message = game.messages.contents.findLast((m) => prompts.get(m.id)?.afflictionId === affliction.id);
  if (message) return pressPrompt(message);
  return ui.notifications.warn(game.i18n.localize("PF2E_DOCKER.Dock.Affliction.NoPrompt"));
}

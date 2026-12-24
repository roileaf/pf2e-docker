// Recall Knowledge from a button that isn't about a creature: without one clear target, a list asks which one.
// PF2e Combater then asks its question about it. Without Combater there is nothing to choose: it is one secret roll.
import { I18N } from "../constants.js";
import { combaterRecallOffer } from "../foundry/combater.js";
import { namesakeNumbers, tokensSetNames } from "../foundry/creature.js";
import { encounterEntry } from "../foundry/moment.js";
import { recallKnowledge, recallSomethingElse } from "../foundry/use.js";
import { esc, stillImage } from "./dock-view.js";
import { openMenu, pickRow } from "./menu.js";
import { tokenFor } from "./overlay.js";
import { targetView } from "./target-card.js";

const OTHER = "other";
const inParty = (actor) => Boolean(actor?.hasPlayerOwner || actor?.alliance === "party");

/** The creatures in sight it can be about, targets first and then the nearest; null when there is nothing to ask. */
export function recallChoices(actor) {
  const targets = game.user?.targets ?? new Set();
  if (targets.size === 1 && !inParty([...targets][0].actor)) return null;
  const from = tokenFor(actor);
  const numbers = namesakeNumbers(game.combat, game.user, { tokenNames: tokensSetNames() });
  const choices = (canvas.tokens?.placeables ?? [])
    .filter((token) => token !== from && token.visible && token.actor && !inParty(token.actor))
    .flatMap((token) => {
      const offer = combaterRecallOffer(actor, token);
      const view = offer && targetView(token, { user: game.user, from });
      if (!view) return [];
      const number = numbers.get(encounterEntry(token.actor)?.id);
      return [{ token, targeted: targets.has(token), name: number ? `${view.name} ${number}` : view.name, distance: view.distance ?? "", img: token.document.texture?.src ?? "", blocked: offer.blocked ? offer.hint : "" }];
    })
    .map((choice) => ({ choice, order: [targets.has(choice.token) ? 0 : 1, Number.parseFloat(choice.distance) || 0] }))
    .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1])
    .map(({ choice }) => choice);
  return choices.length ? choices : null;
}

/** Opens the list at `anchor`. False when there is nothing to ask. `onUse` gets the promise of what was picked. */
export function recallMenu(anchor, actor, onUse) {
  const choices = recallChoices(actor);
  if (!choices) return false;
  const t = (key) => game.i18n.localize(`${I18N}.Dock.${key}`);
  openMenu(anchor, {
    title: t("RecallAbout"),
    cls: "docker-ask-menu",
    body: () => choices.map(({ token, name, distance, img, blocked, targeted }) => pickRow({
      value: token.id, img: stillImage(img), name, end: distance, hint: blocked, disabled: Boolean(blocked),
      tag: targeted ? `<small class="docker-ask-tag"><i class="fa-solid fa-crosshairs"></i> ${esc(t("RecallTarget"))}</small>` : undefined,
    })).join("") + pickRow({ value: OTHER, icon: "fa-solid fa-dice-d20", name: t("RecallOther"), hint: t("RecallOtherHint") }),
    onPick: (value) => {
      if (value === OTHER) return onUse(recallSomethingElse(actor));
      const token = choices.find((choice) => choice.token.id === value)?.token;
      if (!token || token.destroyed) return undefined;
      // Targeted, so Combater and the GM know who it is about.
      token.setTarget(true, { releaseOthers: true });
      return onUse(recallKnowledge(actor));
    },
  });
  return true;
}

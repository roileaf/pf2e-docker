// An attack with nobody targeted would roll at no one, and still cost the action. In a fight it first asks whom it is for.
import { I18N } from "../constants.js";
import { namesakeNumbers, tokensSetNames } from "../foundry/creature.js";
import { turnFor } from "../foundry/economy-store.js";
import { reaches, strikeName } from "../foundry/hits.js";
import { encounterEntry } from "../foundry/moment.js";
import { setting } from "../settings.js";
import { openMenu, pickDivider, pickRow } from "./menu.js";
import { tokenFor } from "./overlay.js";
import { targetView } from "./target-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.StrikeTarget.${key}`, data) : game.i18n.localize(`${I18N}.StrikeTarget.${key}`));
const NOBODY = "nobody";
// Further away than this many, they are quicker to click on the map.
const MOST = 8;

/** Confused, a creature has no allies: whoever it is to attack is as good a target as any. */
const isFriend = (from, token) => Boolean(!from.actor.hasCondition?.("confused") && from.actor.isAllyOf?.(token.actor));

/**
 * Whom an attack would go to as things stand: { dead, asks }. `dead`: targets that are down, to let go of. `asks`: none is
 * left, or the one left is an ally or out of reach, as after a monster's turn when the next one attacks.
 */
export function aimOf(from, targets, inReach) {
  const dead = targets.filter(({ actor }) => actor?.isDead);
  const [aimed] = targets.filter((token) => !dead.includes(token));
  return { dead, asks: !aimed || Boolean(aimed.actor && (isFriend(from, aimed) || !inReach(aimed))) };
}

/** The foes on the scene this user can see and whoever is targeted, those the attack reaches first, then by distance: [{ token, name, img, distance, near }]. */
function foesOf(from, strike, index) {
  const numbers = namesakeNumbers(game.combat, game.user, { tokenNames: tokensSetNames() });
  return canvas.tokens.placeables
    .filter((token) => token !== from && token.visible && !token.document.hidden && token.actor && !token.actor.isDead && (token.isTargeted || from.actor.hasCondition?.("confused") || from.actor.isEnemyOf?.(token.actor)))
    .map((token) => {
      const { name, distance } = targetView(token, { user: game.user, from });
      const number = numbers.get(encounterEntry(token.actor)?.id);
      return { token, name: number ? `${name} ${number}` : name, img: token.document.texture?.src || token.actor.img, distance: distance ?? "", near: Boolean(reaches(from, token, strike.item, index)), feet: from.distanceTo(token) };
    })
    .sort((a, b) => Number(b.near) - Number(a.near) || a.feet - b.feet)
    .slice(0, MOST);
}

/** The menu's rows: who is in reach, then the rest under one line, then rolling at nobody. */
export function targetRows(foes) {
  const line = ({ token, name, img, distance, near }) => pickRow({ value: token.id, img, name, end: distance, short: !near });
  const far = foes.filter(({ near }) => !near);
  return [
    ...foes.filter(({ near }) => near).map(line),
    ...(far.length ? [pickDivider(say("Far")), ...far.map(line)] : []),
    pickRow({ value: NOBODY, icon: "fa-solid fa-dice-d20", name: say("Nobody"), short: true }),
  ].join("");
}

/** A creature fell in a fight: nobody goes on aiming at it. Whoever wants to can target it again. */
export function letGoOfFallen(actor) {
  if (!game.combat?.started || !actor?.isDead || !setting("askTarget")) return;
  for (const token of [...game.user.targets]) if (token.actor === actor) token.setTarget(false, { releaseOthers: false });
}

/** A monster's turn is over: the GM's targets were for its attacks, not for the next one's. */
export function letGoOf(combat, prior) {
  const before = combat?.combatants.get(prior?.combatantId)?.actor;
  if (!game.user.isGM || combat !== game.combat || !before || before.hasPlayerOwner || !setting("askTarget")) return;
  for (const token of [...game.user.targets]) token.setTarget(false, { releaseOthers: false });
}

/** Whether an attack by this creature has to be asked whom it is for: in a fight, unless that is switched off. */
export const mustAsk = (actor) => Boolean(globalThis.canvas?.tokens && setting("askTarget") && game.combat?.started && turnFor(actor) && tokenFor(actor));

/** Lets the user pick whom a Strike is for: `onPick(token)`, null for nobody. Resolves to whether something was picked. */
export function openTargets(anchor, { actor, strike, except = [], onPick }) {
  const from = tokenFor(actor);
  const foes = from ? foesOf(from, strike).filter(({ token }) => !except.includes(token)) : [];
  if (!foes.length) return Promise.resolve(true);
  return new Promise((resolve) => {
    let picked = false;
    const open = openMenu(anchor, {
      title: say("Title", { name: strikeName(strike) }), cls: "docker-ask-menu", body: () => targetRows(foes),
      onPick: (id) => {
        picked = true;
        onPick(foes.find(({ token }) => token.id === id)?.token ?? null);
        resolve(true);
      },
      onClose: () => setTimeout(() => !picked && resolve(false)),
    });
    if (!open) resolve(false);
  });
}

/**
 * Runs `use` once it is known whom the attack is for: at once with a living foe targeted in reach, outside a fight or with nobody to pick from,
 * else after a menu at `anchor`. Null when the menu was closed: nothing was rolled.
 */
export function withTarget(actor, strike, { index, anchor = null }, use) {
  if (!globalThis.canvas?.tokens || !setting("askTarget") || !game.combat?.started || !turnFor(actor)) return use();
  const from = tokenFor(actor);
  if (!from) return use();
  const aim = aimOf(from, [...game.user.targets], (token) => reaches(from, token, strike.item, index));
  for (const token of aim.dead) token.setTarget(false, { releaseOthers: false });
  if (!aim.asks) return use();
  const foes = foesOf(from, strike, index);
  const place = anchor?.isConnected ? anchor : document.querySelector("#pf2e-docker-dock");
  if (!foes.length || !place) return use();
  return new Promise((resolve, reject) => {
    let answered = false;
    // The button may have been in a menu that is gone, or in the search.
    const open = openMenu(place, {
      title: say("Title", { name: strikeName(strike) }),
      cls: "docker-ask-menu",
      body: () => targetRows(foes),
      onPick: (id) => {
        answered = true;
        const found = foes.find(({ token }) => token.id === id)?.token;
        if (found) found.setTarget(true, { releaseOthers: true });
        else for (const token of [...game.user.targets]) token.setTarget(false, { releaseOthers: false });
        const used = Promise.resolve(use());
        used.then(resolve, reject);
        return used;
      },
      // A pick closes it first, and answers right after.
      onClose: () => setTimeout(() => !answered && resolve(null)),
    });
    if (!open) resolve(null);
  });
}

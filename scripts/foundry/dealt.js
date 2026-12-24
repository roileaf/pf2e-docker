// An attack's damage on its way to creatures, for the GM's card: whom it is about, what it would do to them, and taking
// it back. The card is in ui/dealt.js; the damage itself is applied as every other card does it, in foundry/incoming.js.
import { expectedLoss, hpAfter } from "./iwr.js";

const TOOLBELT = "pf2e-toolbelt";
// Splash reaches the creatures next to the target.
const SPLASH = 5;

/** Next to `token`, on the same scene. `token` and what comes back are documents. */
function beside(token) {
  const placed = token.object;
  if (!placed?.distanceTo) return [];
  return token.parent.tokens.filter((other) => other !== token && other.actor?.hitPoints?.max && !other.actor.isDead && other.object && placed.distanceTo(other.object) <= SPLASH);
}

/**
 * Whom an attack's damage is about: [{ actor, token, rolls, applied }]: `rolls` are the places of theirs in the message.
 * `targets`, `splashed` and `applied` ({ token id: { place: true } }) are as Toolbelt has them.
 */
export function struck(message, { target, targets = [], splashed = [], applied = {} }) {
  const splash = message.rolls.flatMap((roll, index) => (roll.options?.splashOnly ? [index] : []));
  // What splashes hits one creature; others targeted with it are only splashed.
  const main = target && (splash.length || !targets.length) ? [target] : targets;
  const seen = new Set();
  const rows = (tokens, rolls) => tokens.filter((token) => token.actor?.hitPoints && !seen.has(token.actor.uuid) && seen.add(token.actor.uuid))
    .map((token) => ({ actor: token.actor.uuid, token, rolls, applied: rolls.every((index) => applied?.[token.id]?.[index]) }));
  const hit = rows(main, [0]);
  // The first roll has the target's own share of the splash in it.
  return [...hit, ...(splash.length ? rows([...targets, ...(splashed.length ? splashed : main.flatMap(beside))], splash) : [])];
}

const damageRolls = (message, row) => row.rolls.map((index) => message.rolls[index]).filter((roll) => typeof roll?.alter === "function");

/** What `share` of the damage would do to a row's creature: { total, why: [{ kind, label }], sure, hp }. `options`: what it is applied with. */
export function outcomeOf(message, row, share, options) {
  const parts = damageRolls(message, row).map((roll) => expectedLoss(row.token.actor, roll.alter(share, 0), options));
  const total = parts.reduce((sum, part) => sum + part.total, 0);
  return { total, why: parts.flatMap((part) => part.why).filter((entry, at, all) => all.findIndex(({ kind, label }) => kind === entry.kind && label === entry.label) === at), sure: parts.every((part) => part.sure), hp: hpAfter(row.token.actor, total) };
}

/** What was rolled, by kind: "14 piercing + 1d6 persistent fire". */
export function rolledText(message, rolls, typeName) {
  return rolls.flatMap((index) => message.rolls[index]?.instances ?? []).filter((instance) => instance.persistent || instance.total > 0)
    .map((instance) => (instance.persistent ? instance.formula : `${instance.total} ${typeName(instance.type)}`)).join(" + ");
}

const appliedOf = (taken) => taken?.flags?.[game.system.id]?.appliedDamage ?? null;

/** What a creature lost, from the messages that say so. Healing counts as less than nothing. */
export const lost = (taken) => taken.reduce((sum, message) => sum + (appliedOf(message)?.updates ?? []).reduce((n, { value }) => n + value, 0), 0);

export const canUndo = (taken) => taken.some((message) => appliedOf(message) && !appliedOf(message).isReverted);

/** Takes the damage back, as the chat's own button does. The system stands a creature it felled up again. */
export async function undoDamage(damageMessage, row) {
  const { token } = row;
  const { actor } = token;
  if (!actor?.isOwner) return;
  for (const message of row.taken.filter((m) => appliedOf(m) && !appliedOf(m).isReverted).reverse()) {
    await actor.undoDamage(appliedOf(message));
    const box = document.createElement("template");
    box.innerHTML = message.content;
    box.content.querySelector("span.statements")?.classList.add("reverted");
    box.content.querySelector("[data-action=revertDamage]")?.remove();
    await message.update({ [`flags.${game.system.id}.appliedDamage.isReverted`]: true, content: box.innerHTML });
  }
  // Toolbelt marks its own rows as done.
  const done = damageMessage.flags?.[TOOLBELT]?.targetHelper?.applied?.[token.id];
  if (done) await damageMessage.update({ [`flags.${TOOLBELT}.targetHelper.applied.${token.id}`]: Object.fromEntries(Object.keys(done).map((index) => [index, false])) });
}

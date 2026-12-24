// A dying character's turn: the recovery check, what it does to the dying value, and Hero Points. The system rolls the
// check and only says what to do. It also takes Unconscious away together with Dying, and doesn't give Wounded: both are
// seen to here. What the turn has come to is kept on the actor, so the player and the GM see the same.
import { MODULE_ID } from "../constants.js";
import { outcomeOf, resultOf, waits } from "../domain/recovery.js";
import { setting } from "../settings.js";
import { moduleDoes, WORKBENCH } from "./end-turn.js";

const FLAG = "recovery";
const STATISTIC = "check:statistic:dying-recovery";
// How long Workbench gets to give Wounded. It may give none on purpose: Bounce Back, Numb to Death.
const OTHERS = 1500;
/** The actors whose check is rolled from here right now: its message is not news. */
const rolling = new Set();

const value = (actor, slug) => actor.getCondition?.(slug)?.value ?? 0;
const heroPoints = (actor) => actor.system?.resources?.heroPoints?.value ?? 0;

/** Whether Workbench does what a check rolled here says: the world setting says for whom, this computer's turns it on. */
function workbenchRecovers() {
  if (!moduleDoes(WORKBENCH, "handleDyingRecoveryRoll")) return false;
  const allowed = game.settings.get(WORKBENCH, "handleDyingRecoveryRollAllow");
  return allowed === "all" || allowed === (game.user.isGM ? "gm" : "players");
}

const contextOf = (message) => message?.flags?.[game.system.id]?.context;
const isRecovery = (message) => contextOf(message)?.type === "flat-check" && Boolean(contextOf(message).options?.includes(STATISTIC));
const lastRecovery = (actor) => game.messages.contents.findLast((message) => isRecovery(message) && message.actor === actor) ?? null;

/** What is known of a dying character: { dying, max, wounded, dc, heroPoints }. */
export function lifeOf(actor) {
  const { max = 4, recoveryDC = 10 } = actor.system?.attributes?.dying ?? {};
  const dying = value(actor, "dying");
  return { dying, max, wounded: value(actor, "wounded"), dc: recoveryDC + dying, heroPoints: heroPoints(actor) };
}

const recordOf = (actor) => actor.flags?.[MODULE_ID]?.[FLAG] ?? null;
const BLANK = { step: "roll", from: 0, to: null, ended: null, message: null, total: null, outcome: null, rerolled: false, hero: false };
const keep = (actor, record) => actor.setFlag(MODULE_ID, FLAG, { ...BLANK, ...record });

/** A turn starts: notes that a character has to roll. Runs where the system starts the turn. */
export async function noteRecovery(combatant, combat) {
  const { actor } = combatant;
  if (!setting("incomingEnabled") || actor?.type !== "character" || !actor.isOwner || !value(actor, "dying")) return;
  const turn = `${combatant.id}-${combat.round}`;
  if (recordOf(actor)?.turn !== turn) await keep(actor, { turn, combat: combat.id, at: Date.now() });
}

/** The characters with a recovery check on their turn: [{ actor, token, record, life }]. */
export function recoveries() {
  const found = new Map();
  for (const combat of game.combats.contents.filter(({ started }) => started)) {
    for (const { actor, token } of combat.combatants) {
      const record = actor?.type === "character" ? recordOf(actor) : null;
      if (record?.combat !== combat.id || !token || found.has(actor.uuid)) continue;
      const life = lifeOf(actor);
      // Healed, or changed by hand: the check is no longer this one's business.
      if (record.step === "roll" ? !life.dying || life.dying >= life.max : record.step === "held" && life.dying !== record.from) continue;
      found.set(actor.uuid, { actor, token, record, life });
    }
  }
  return [...found.values()];
}

/** Whether this user may roll it again with a Hero Point. */
export function canReroll(actor, record) {
  const message = record.message && game.messages.get(record.message);
  return Boolean(message && !record.rerolled && heroPoints(actor) > 0 && (message.isAuthor || game.user.isGM));
}

/** Sets a valued condition: the system only goes up and down. */
async function become(actor, slug, to) {
  const now = value(actor, slug);
  if (to === now) return;
  if (to <= 0) return void (await actor.decreaseCondition(slug, { forceRemove: true }));
  if (to > now) return void (await actor.increaseCondition(slug, { value: to - now }));
  for (let n = now; n > to; n--) await actor.decreaseCondition(slug);
}

/** Dying ends at 0 hit points: unconscious still, and more wounded unless `spared`. */
async function settleStable(actor, { spared = false } = {}) {
  const before = value(actor, "wounded");
  const workbench = moduleDoes(WORKBENCH, "giveWoundedWhenDyingRemoved");
  await become(actor, "dying", 0);
  if (workbench) {
    for (const until = Date.now() + OTHERS; value(actor, "wounded") === before && Date.now() < until;) await new Promise((done) => setTimeout(done, 100));
  }
  if (spared) await become(actor, "wounded", before);
  else if (!workbench) await become(actor, "wounded", Math.min(before + 1, actor.system.attributes.wounded?.max ?? 3));
  if ((actor.system.attributes.hp?.value ?? 0) <= 0 && !actor.hasCondition("unconscious")) await actor.increaseCondition("unconscious");
}

/** Does what a result says. Returns what to keep of it. */
async function apply(actor, outcome, from, max) {
  const { to, ended } = resultOf(outcome, { dying: from, max });
  // Workbench has already seen to it, by its own setting on this computer.
  if (!workbenchRecovers()) {
    if (ended === "stable") await settleStable(actor);
    else await become(actor, "dying", to);
  }
  return { to, ended };
}

/** A result is in: does what it says, or leaves it to the player who could still change it. */
async function settle(actor, { from, max, ...result }) {
  const record = recordOf(actor);
  const open = record && record.step !== "done" && game.combats.get(record.combat)?.started;
  const kept = open && { turn: record.turn, combat: record.combat, at: record.at, from, ...result };
  if (kept && setting("incomingEnabled") && setting("incomingShow") && waits(result.outcome, heroPoints(actor)) && !workbenchRecovers()) return keep(actor, { ...kept, step: "held" });
  const done = await apply(actor, result.outcome, from, max);
  if (kept) await keep(actor, { ...kept, ...done, step: "done" });
}

async function rollThen(actor, roll) {
  const { dying: from, max } = lifeOf(actor);
  if (!from || rolling.has(actor.uuid)) return;
  rolling.add(actor.uuid);
  try {
    const result = await roll();
    if (result?.outcome) await settle(actor, { from, max, ...result });
  } finally {
    rolling.delete(actor.uuid);
  }
}

/** Rolls the recovery check and does what it says; on the character's turn a failure first waits for Hero Points. */
export function rollRecoveryAndApply(actor, event) {
  if (!actor?.rollRecovery || !actor.hasCondition?.("dying")) return undefined;
  return rollThen(actor, async () => {
    const roll = await actor.rollRecovery(event);
    return { outcome: outcomeOf(roll?.degreeOfSuccess ?? roll?.options?.degreeOfSuccess), total: roll?.total ?? null, message: lastRecovery(actor)?.id ?? null };
  });
}

/** Rolls it again with a Hero Point; the new result counts. */
export function rerollRecovery(actor) {
  const old = game.messages.get(recordOf(actor)?.message);
  if (!old) return undefined;
  return rollThen(actor, async () => {
    await game.pf2e.Check.rerollFromMessage(old, { resource: "hero-points" });
    const message = lastRecovery(actor);
    if (!message || message === old || !contextOf(message).isReroll) return null;
    return { outcome: contextOf(message).outcome, total: message.rolls[0]?.total ?? null, message: message.id, rerolled: true };
  });
}

/** Takes the result as it is. */
export async function acceptRecovery(actor) {
  const record = recordOf(actor);
  if (record?.step !== "held" || value(actor, "dying") !== record.from) return;
  await keep(actor, { ...record, ...(await apply(actor, record.outcome, record.from, lifeOf(actor).max)), step: "done" });
}

/** Spends all Hero Points: no longer dying, still at 0 hit points, and no more wounded than before. */
export async function stabilize(actor) {
  const record = recordOf(actor);
  const { dying } = lifeOf(actor);
  if (!record || record.step === "done" || !dying || !heroPoints(actor)) return;
  await actor.update({ "system.resources.heroPoints.value": 0 });
  await settleStable(actor, { spared: true });
  await keep(actor, { ...record, step: "done", from: dying, to: 0, ended: "stable", hero: true });
}

/** Back to how it was before the check, for the GM. */
export async function undoRecovery(actor) {
  const record = recordOf(actor);
  if (record?.step !== "done" || record.ended !== "dead") return;
  await become(actor, "dying", record.from);
  await keep(actor, { ...record, step: "held", ended: null, to: null });
}

/** A check rolled elsewhere, on the sheet or from the chat's own reroll: the card takes it from there. */
export async function noteRecoveryRoll(message, userId) {
  const { actor } = message;
  if (userId !== game.user.id || !isRecovery(message) || !actor?.isOwner || rolling.has(actor.uuid)) return;
  const record = recordOf(actor);
  if (!record || record.step === "done" || !game.combats.get(record.combat)?.started) return;
  const { outcome, isReroll } = contextOf(message);
  if (!outcome || workbenchRecovers()) return;
  await keep(actor, { ...record, step: "held", from: value(actor, "dying"), outcome, total: message.rolls[0]?.total ?? null, message: message.id, rerolled: Boolean(isReroll) });
}

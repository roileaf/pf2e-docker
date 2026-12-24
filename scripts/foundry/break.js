// A 10-minute break: the GM starts it, each character does one thing in it, and the clock moves once for everyone. The
// break is a world setting; what a character did is kept on the character, so the GM and the player see the same.
import { MODULE_ID } from "../constants.js";
import { setting } from "../settings.js";
import { partyMembers } from "./members.js";

const FLAG = "break";
export const BREAK_SECONDS = 600;

const save = (value) => game.settings.set(MODULE_ID, "break", value);

/** The break under way, or null: { id, at, step: "open" | "over", members }. A fight puts it away until it is over. */
export function breakNow() {
  const now = setting("break");
  return now?.id && setting("incomingEnabled") && !globalThis.game?.combat?.started ? now : null;
}

const resting = () => partyMembers().filter((actor) => actor.type === "character" && !actor.isDead);

/** The characters in a break. */
export const membersOf = (now) => (now.members ?? []).map((uuid) => fromUuidSync(uuid, { strict: false })).filter(Boolean);

export const startBreak = () => save({ id: foundry.utils.randomID(), at: Date.now(), step: "open", members: resting().map(({ uuid }) => uuid) });
export const endBreak = () => save({});

/** The time passes, for everyone at once. */
export async function passBreak(now) {
  if (breakNow()?.id !== now.id || now.step !== "open") return;
  await save({ ...now, step: "over" });
  await game.time.advance(BREAK_SECONDS);
}

/** What a character did in this break, or null: { what, detail, total, outcome, gain, item }. `item`: what it identifies. */
export function choiceOf(actor, now) {
  const choice = actor.flags?.[MODULE_ID]?.[FLAG];
  return now && choice?.id === now.id ? choice : null;
}

/** Notes what a character does, wherever it was done from, when a break is on. */
export async function noteChoice(actor, what, { detail = "", total = null, outcome = null, gain = "", item = null } = {}) {
  const now = breakNow();
  if (now?.step !== "open" || !actor?.isOwner || !now.members.includes(actor.uuid)) return;
  await actor.setFlag(MODULE_ID, FLAG, { id: now.id, what, detail, total, outcome, gain, item });
}

/** It was taken back: the character can choose again. */
export async function forgetChoice(actor, what) {
  if (choiceOf(actor, breakNow())?.what === what) await actor.unsetFlag(MODULE_ID, FLAG);
}

// RP Frame's talking queue: who speaks, who waits, and the buttons to join in. When RP Frame is active the dock
// shows its scene on a strip and RP Frame's own banner steps aside. Uses only its `api` and `rpFrameStateChanged`.
import { setting } from "../settings.js";

const RP_ID = "rp-frame";

function rpApi() {
  const module = globalThis.game?.modules?.get?.(RP_ID);
  return module?.active ? module.api ?? null : null;
}

/** RP Frame's scene, or null when it isn't active or the dock leaves it out. */
export function rpScene() {
  if (!setting("rpFrameEnabled") || !setting("rpFrameShow")) return null;
  try {
    return rpApi()?.getState?.() ?? null;
  } catch (error) {
    console.warn("pf2e-docker | RP Frame state failed", error);
    return null;
  }
}

const person = (users, id) => {
  const user = users?.get?.(id);
  return { id, name: user?.character?.name || user?.name || "?", img: user?.character?.img || user?.avatar || "icons/svg/mystery-man.svg" };
};

/**
 * What the dock shows of a scene, for one user: { active, idle, isGM, me ("speaking", "waiting" or "out"), place,
 * speaker, next, queue: [{ id, name, img, place, urgent, hold }], asking, since, urgent, hold, offline, canTake }. `idle`
 * with no scene and nobody asking for one; `offline` for a player who lost the GM; `canTake` for the one first in line
 * while nobody speaks. Null without a state.
 */
export function rpView(state, { users, userId, isGM = false, connected = true } = {}) {
  if (!state) return null;
  const participants = state.participants ?? [];
  const urgent = state.urgent ?? [];
  const hold = state.hold ?? [];
  const active = Boolean(state.active);
  const speaker = active && participants.includes(state.speaker) ? state.speaker : null;
  // Urgent first, then everyone else in the order they joined, as RP Frame calls them.
  const waiting = participants.filter((id) => id !== speaker);
  const order = [...waiting.filter((id) => urgent.includes(id)), ...waiting.filter((id) => !urgent.includes(id))];
  const queue = order.map((id, i) => ({ ...person(users, id), place: i + 1, urgent: urgent.includes(id), hold: !urgent.includes(id) && hold.includes(id) }));
  const me = speaker === userId ? "speaking" : participants.includes(userId) ? "waiting" : "out";
  return {
    active,
    idle: !active && !participants.length,
    isGM: Boolean(isGM),
    me,
    place: me === "waiting" ? order.indexOf(userId) + 1 : null,
    speaker: speaker ? person(users, speaker) : null,
    next: queue[0]?.name ?? null,
    queue,
    asking: active ? 0 : participants.length,
    since: speaker && Number.isFinite(state.since) ? state.since : null,
    urgent: urgent.includes(userId),
    hold: hold.includes(userId),
    offline: !isGM && connected === false,
    canTake: active && !speaker && me === "waiting" && order[0] === userId,
  };
}

/** This user's view of the scene now, or null. */
export const rpNow = () => {
  const game = globalThis.game;
  let connected;
  try {
    connected = rpApi()?.isGmConnected?.() ?? true;
  } catch {
    connected = true;
  }
  return rpView(rpScene(), { users: game?.users, userId: game?.user?.id, isGM: game?.user?.isGM, connected });
};

/** Sends RP Frame a command: join, leave, urgent, hold, finish, delay, take; the GM's start, end, next, choose, remove. */
export async function rpCommand(type, userId) {
  try {
    await rpApi()?.command?.(type, userId);
  } catch (error) {
    globalThis.ui?.notifications?.warn?.(error?.message ?? String(error));
  }
}

/** Join when out, finish when speaking, leave the queue otherwise: one button, as RP Frame's own. */
export const joinCommand = (view) => (view?.me === "speaking" ? "finish" : view?.me === "waiting" ? "leave" : "join");

/** Runs `refresh` whenever the scene changes, or someone (the GM) comes or goes. */
export function onRpChange(refresh) {
  globalThis.Hooks?.on?.("rpFrameStateChanged", refresh);
  globalThis.Hooks?.on?.("userConnected", refresh);
}

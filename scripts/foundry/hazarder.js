// PF2e Hazarder, when it is there: which parts of a hazard are still working, what disables them, and its actions this
// turn. Everything is asked for with care: an older version has less, and an error there must not take the dock down.
const HAZARDER = "pf2e-hazarder";

export function hazarderApi() {
  const module = globalThis.game?.modules?.get?.(HAZARDER);
  const api = module?.active ? module.api : null;
  return typeof api?.hazard === "function" && api.runner ? api : null;
}

function ask(name, ...args) {
  const api = hazarderApi();
  if (typeof api?.[name] !== "function") return null;
  try {
    return api[name](...args) ?? null;
  } catch (error) {
    console.warn("pf2e-docker | PF2e Hazarder", error);
    return null;
  }
}

/** { status, disabled, options, started }, or null. A version without `peek` only knows a hazard once it is started. */
export function hazarderState(token) {
  const peek = ask("peek", token);
  if (peek) return peek;
  const state = ask("hazard", token);
  return state && { ...state, started: true };
}

/** The actions of the turn it is taking: { total, spent, left, canSpend }, or null. */
export const hazarderPool = (token) => ask("pool", token);

/** Whether a creature may try an option: false when Hazarder would refuse the roll. */
export const mayAttempt = (actor, option) => ask("canAttempt", actor, option)?.ok !== false;

/** Only the active GM's client writes a hazard's state. */
export const mayRun = () => {
  try {
    return hazarderApi()?.runner.isWriter() === true;
  } catch {
    return false;
  }
};

/** Has Hazarder do something to a hazard: "trigger", "undo", "reset" or "overridePip" (one more success). */
export async function runHazarder(what, token, ...args) {
  if (mayRun() && token) await hazarderApi().runner[what]?.(token, ...args);
}

/** The window for its plan; started when that is saved, as from Hazarder's own card. */
export const editPlan = (token) => void hazarderApi()?.openPlan?.(token.actor);

/** Spends actions up to the clicked one, or gives back from it on. */
export async function spendTo(token, index) {
  const pool = hazarderPool(token);
  if (!pool?.canSpend) return;
  await hazarderApi().spend(token, (index < pool.spent ? index : index + 1) - pool.spent);
}

export const rollDisable = (request) => hazarderApi()?.rollDisable(request) ?? null;

/** The roll option Hazarder puts on a disable check, which also tells whose ask it answers. */
export const disableTag = (tokenId, { instanceKey, disableId }) => `hazarder:instance:${tokenId}:${instanceKey}:${disableId}`;

/** Whether a token's change is Hazarder's. */
export const isHazarderChange = (change) => Boolean(change?.flags?.[HAZARDER]);

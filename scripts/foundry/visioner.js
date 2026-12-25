// PF2e Visioner, when it is active: Take Cover through its preview, and its rule for hidden creatures' health.
const VISIONER = "pf2e-visioner";

function visioner(call) {
  const module = globalThis.game?.modules?.get?.(VISIONER);
  return module?.active && typeof module.api?.[call] === "function" ? module.api : null;
}

const canvasToken = (actor) => globalThis.canvas?.tokens?.controlled?.find((token) => token.actor === actor) ?? actor?.getActiveTokens?.(true)?.[0] ?? null;

/** "handled", "active" (already in cover; Visioner said so) or "unavailable" (use the system's action). */
export async function takeCoverInVisioner(actor) {
  const api = visioner("takeCover");
  const token = api ? canvasToken(actor) : null;
  if (!token) return "unavailable";
  try {
    return await api.takeCover(token);
  } catch (error) {
    console.warn("pf2e-docker | Visioner's Take Cover failed", error);
    return "unavailable";
  }
}

/** Whether Visioner's "Hide Health Estimates on Hidden Tokens" applies to this token for this user. */
export function healthHidden(token) {
  if (!token) return false;
  try {
    return visioner("hidesHealthEstimate")?.hidesHealthEstimate(token) === true;
  } catch (error) {
    console.warn("pf2e-docker | Visioner's health rule failed", error);
    return false;
  }
}

/** "lesser", "standard" or "greater" cover the target has from this token, or null. */
export function coverFrom(from, target) {
  if (!from || !target || from === target) return null;
  try {
    const cover = visioner("getCover")?.getCover(from.id, target.id);
    return ["lesser", "standard", "greater"].includes(cover) ? cover : null;
  } catch (error) {
    console.warn("pf2e-docker | Visioner's cover failed", error);
    return null;
  }
}

/** Calls back when what Visioner hides may have changed. */
export function onVisionerChange(callback) {
  if (!globalThis.game?.modules?.get?.(VISIONER)?.active) return;
  for (const hook of ["pf2e-visioner.visibilityMapUpdated", "pf2e-visioner.visibilityChanged"]) Hooks.on(hook, () => void callback());
  for (const hook of ["createSetting", "updateSetting"]) {
    Hooks.on(hook, (changed) => {
      if (changed.key === `${VISIONER}.hideHiddenTokenHealthEstimates`) callback();
    });
  }
}

/** Whether Visioner hides this token from the creature: hidden, undetected or unnoticed. */
export function unseenBy(actor, token) {
  const from = canvasToken(actor);
  if (!from || !token) return false;
  try {
    const seen = visioner("getVisibility")?.getVisibility(from.id, token.id);
    return ["hidden", "undetected", "unnoticed"].includes(seen);
  } catch (error) {
    console.warn("pf2e-docker | Visioner's visibility failed", error);
    // Not known: as if it does.
    return true;
  }
}

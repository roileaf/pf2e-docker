import { DOCK_TYPES, I18N, MODULE_ID } from "../constants.js";
import { GROUP_NUMBERS, groupChips, groupsOn, nextInGroup, saveGroup } from "../domain/groups.js";
import { creatureHealth, ringOf } from "../foundry/creature.js";
import { crowdTokens } from "../foundry/crowd.js";
import { openMenu } from "./menu.js";
import { seenBy, tokenFor } from "./overlay.js";
import { pickActor } from "./dock.js";

/*
 * Control groups, as in strategy games: select tokens, save them under a number, select them again with one key or
 * the chip above the dock. Saved on the user, per scene.
 */

const FLAG = "groups";
const PAN_AGAIN = 400;
const tr = (key, data) => (data ? game.i18n.format(`${I18N}.Groups.${key}`, data) : game.i18n.localize(`${I18N}.Groups.${key}`));
const sceneId = () => globalThis.canvas?.scene?.id ?? null;
const flagOf = () => game.user?.getFlag?.(MODULE_ID, FLAG) ?? {};

/** A token this user may put in a group and select: any for the GM, their own (not hidden by the GM) for a player. */
const groupable = (token) => Boolean(token?.actor) && (game.user?.isGM || (token.document?.isOwner && seenBy(token)));

export const sceneGroups = () => (sceneId() ? groupsOn(flagOf(), sceneId()) : {});

/** The tokens of group `n` on this scene that are still here. */
function tokensOf(n) {
  return (sceneGroups()[n]?.ids ?? []).map((id) => canvas.tokens?.get(id)).filter(groupable);
}

async function writeScene(groups) {
  const { ForcedReplacement } = foundry.data.operators;
  await game.user.update({ flags: { [MODULE_ID]: { [FLAG]: { [sceneId()]: ForcedReplacement.create(groups) } } } });
}

async function writeGroup(n, ids, name) {
  const id = sceneId();
  if (!id) return;
  await writeScene(groupsOn(saveGroup(flagOf(), id, n, ids, name), id));
}

/** The selected tokens become group `n`; with nothing selected, the group is cleared. */
export async function saveSelection(n) {
  if (!sceneId()) return false;
  const ids = (canvas.tokens?.controlled ?? []).filter(groupable).map((token) => token.id);
  await writeGroup(n, ids);
  ui.notifications.info(ids.length ? tr("Saved", { n, count: ids.length }) : tr("Cleared", { n }));
  return true;
}

function panTo(tokens) {
  const x = tokens.reduce((sum, token) => sum + token.center.x, 0) / tokens.length;
  const y = tokens.reduce((sum, token) => sum + token.center.y, 0) / tokens.length;
  void canvas.animatePan?.({ x, y });
}

/**
 * Select group `n`; the dock shows them together, or its first creature when that view is off. `next`: when the group is selected already, the dock goes to
 * its next creature instead. `pan`: the view goes to the group.
 */
export function selectGroup(n, { dock = null, next = false, pan = false } = {}) {
  const tokens = tokensOf(n);
  if (!tokens.length) return false;
  const selected = canvas.tokens.controlled;
  const already = tokens.every((token) => token.controlled) && selected.length === tokens.length;
  const shows = (token) => DOCK_TYPES.includes(token.actor?.type);
  let lead = tokens.find(shows) ?? null;
  if (already && next) {
    const ids = tokens.filter(shows).map((token) => token.id);
    const now = tokenFor(dock?.actor)?.id ?? null;
    lead = canvas.tokens.get(nextInGroup(ids, now)) ?? lead;
  } else {
    // Selecting needs the token tools, as clicking a token does.
    if (canvas.activeLayer !== canvas.tokens) canvas.tokens.activate();
    canvas.tokens.releaseAll();
    for (const token of tokens) token.control({ releaseOthers: false });
  }
  // After the selection hooks, which end any pick.
  if (lead) {
    pickActor(!(already && next) && crowdTokens().length ? null : lead.actor);
    dock?.follow(lead.actor);
  }
  if (pan) panTo(tokens);
  dock?.scheduleRefresh();
  return true;
}

/** The chips above the dock: groups with tokens on this scene, only while no token is selected. */
export function groupChipsNow(dock) {
  if (!globalThis.canvas?.tokens || canvas.tokens.controlled?.length) return [];
  const groups = sceneGroups();
  if (!Object.keys(groups).length) return [];
  const tokens = new Map(canvas.tokens.placeables.filter(groupable).map((token) => {
    const health = creatureHealth(token.actor);
    return [token.id, { name: token.name, ring: health ? ringOf(health) : null, controlled: token.controlled }];
  }));
  const keys = (n) => {
    const binding = game.keybindings?.get(MODULE_ID, `group${n}`)?.[0];
    return binding ? foundry.applications.sidebar?.apps?.ControlsConfig?.humanizeBinding?.(binding) ?? "" : "";
  };
  return groupChips(groups, tokens, { shown: tokenFor(dock?.actor)?.id ?? null, tr }).map((chip) => ({ ...chip, hint: [keys(chip.n), tr("Hint")].filter(Boolean).join(" · ") }));
}

/** The actors in this scene's groups, so the chips redraw when one is hurt. */
export function groupActors() {
  return Object.values(sceneGroups()).flatMap((group) => group.ids).map((id) => globalThis.canvas?.tokens?.get(id)?.actor).filter(Boolean);
}

async function renameGroup(n) {
  const group = sceneGroups()[n];
  if (!group) return;
  const { DialogV2 } = foundry.applications.api;
  const input = document.createElement("input");
  input.type = "text";
  input.name = "name";
  input.value = group.name ?? "";
  input.placeholder = tr("Group", { n });
  const name = await DialogV2.prompt({
    window: { title: tr("Rename") },
    content: input.outerHTML,
    ok: { label: tr("Rename"), callback: (_event, button) => button.form.elements.name.value.trim() },
    rejectClose: false,
  });
  if (name === null || name === undefined) return;
  await writeGroup(n, group.ids, name);
}

/** Right-click on a chip: rename it, save the selection into it, or forget it. */
export function groupMenu(target, n) {
  openMenu(target, {
    title: tr("Group", { n }),
    items: [
      { value: "rename", label: tr("Rename"), icon: "fa-solid fa-pen" },
      { value: "save", label: tr("SaveHere"), icon: "fa-solid fa-object-group" },
      { value: "delete", label: tr("Delete"), icon: "fa-solid fa-trash" },
    ],
    onPick: (value) => {
      if (value === "rename") void renameGroup(n);
      else if (value === "save") void saveSelection(n);
      else if (value === "delete") void writeGroup(n, []);
    },
  });
}

/** Keys: one to save the selection as a group, one to select it (twice quickly: and go to it). */
export function registerGroupKeys(getDock) {
  let last = { n: null, at: 0 };
  for (const n of GROUP_NUMBERS) {
    game.keybindings.register(MODULE_ID, `groupSave${n}`, {
      name: `${I18N}.Groups.KeySave${n}`,
      editable: [{ key: `Digit${n}`, modifiers: ["Control", "Shift"] }],
      precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
      onDown: (context) => {
        if (context?.event?.repeat || !globalThis.canvas?.ready) return false;
        void saveSelection(n);
        return true;
      },
    });
    game.keybindings.register(MODULE_ID, `group${n}`, {
      name: `${I18N}.Groups.KeySelect${n}`,
      hint: `${I18N}.Groups.KeySelectHint`,
      editable: [{ key: `Digit${n}`, modifiers: ["Alt", "Shift"] }],
      precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
      onDown: (context) => {
        if (context?.event?.repeat || !globalThis.canvas?.ready) return false;
        const now = Date.now();
        const pan = last.n === n && now - last.at < PAN_AGAIN;
        last = { n, at: now };
        return selectGroup(n, { dock: getDock(), pan });
      },
    });
  }
}

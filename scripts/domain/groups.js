/**
 * Control groups, as in strategy games: tokens saved under a number (1–0) per scene, to select again with one key.
 * Kept on the user as `{ [sceneId]: { [n]: { ids: [tokenId…], name: "" } } }`. Plain data in, plain data out.
 */

export const GROUP_NUMBERS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

/** The groups saved for one scene. */
export const groupsOn = (flag, sceneId) => ({ ...(flag?.[sceneId] ?? {}) });

/** The flag with group `n` on a scene set to `ids` (no ids: the group is gone). A rename keeps the tokens. */
export function saveGroup(flag, sceneId, n, ids, name) {
  const scene = groupsOn(flag, sceneId);
  const kept = [...new Set(ids ?? [])];
  if (kept.length) scene[n] = { ids: kept, name: name ?? scene[n]?.name ?? "" };
  else delete scene[n];
  return { ...(flag ?? {}), [sceneId]: scene };
}

/** The same name with its number taken off: "Wolf 2" and "Wolf" are both wolves. */
const baseName = (name) => String(name ?? "").replace(/\s*\(?\d+\)?$/, "").trim();

/** What a group is called: its own name, the name its creatures share ("Wolf ×3"), the one creature's, or "Group n". */
export function groupName(group, names, n, tr) {
  if (group?.name) return group.name;
  if (names.length === 1) return names[0];
  const base = baseName(names[0]);
  if (base && names.every((name) => baseName(name) === base)) return `${base} ×${names.length}`;
  return tr("Group", { n });
}

/** Which creature comes after `current` in a group: tapping a group's chip again walks through it. */
export function nextInGroup(ids, current) {
  if (!ids.length) return null;
  const at = ids.indexOf(current);
  return ids[(at + 1) % ids.length];
}

/**
 * The chips: groups with at least one token here, in key order. `tokens` maps an id to `{ name, ring, controlled }`;
 * `shown` is the id of the token the dock shows.
 */
export function groupChips(groups, tokens, { shown = null, tr = (key) => key } = {}) {
  return GROUP_NUMBERS.flatMap((n) => {
    const group = groups[n];
    const ids = (group?.ids ?? []).filter((id) => tokens.has(id));
    if (!ids.length) return [];
    const members = ids.map((id) => tokens.get(id));
    const rings = members.map((m) => m.ring).filter(Boolean);
    const worst = rings.reduce((low, ring) => (!low || ring.ratio < low.ratio ? ring : low), null);
    const ratio = rings.length ? rings.reduce((sum, ring) => sum + ring.ratio, 0) / rings.length : null;
    const at = ids.indexOf(shown);
    return [{
      n,
      name: groupName(group, members.map((m) => m.name), n, tr),
      count: ids.length,
      ratio,
      tone: worst?.tone ?? "good",
      on: members.some((m) => m.controlled),
      place: at >= 0 && ids.length > 1 ? at + 1 : null,
    }];
  });
}

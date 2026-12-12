// The GM's popup from the party strip: award XP to the party, or, with milestones, take members up a level.
import { DEFAULT_AWARD, MAX_LEVEL, XP_PRESETS, levelUps, xpPreview, xpUpdates } from "../domain/xp.js";
import { esc } from "./dock-view.js";

const noteOf = (m, tr) => {
  const { value, up } = xpPreview(m.xp, m.max, m.add);
  return { text: up ? `${value} · ${tr("XP.LevelUp")}` : String(value), up };
};

const totalOf = (members) => members.reduce((sum, m) => sum + Math.max(0, Number(m.add) || 0), 0);

/**
 * The popup's insides. `mode`: "xp" or "milestone". `members`: { id, name, xp, max, level, add } for XP,
 * { id, name, level, picked } for milestones.
 */
export function xpAwardHtml({ mode, members }, tr = (key) => key) {
  if (mode === "milestone") {
    const rows = members.map((m) => {
      const top = m.level >= MAX_LEVEL;
      return `<label class="docker-xp-row"><input type="checkbox" data-xp-pick="${esc(m.id)}"${m.picked && !top ? " checked" : ""}${top ? " disabled" : ""}><span>${esc(m.name)}</span><small>${top ? m.level : `${m.level} → ${m.level + 1}`}</small></label>`;
    }).join("");
    return `<header>${esc(tr("XP.LevelTitle"))}</header><div class="docker-xp-rows">${rows}</div><button type="button" class="docker-xp-go" data-xp-award>${esc(tr("XP.LevelUpAll"))}</button>`;
  }
  const all = members.length && members.every((m) => m.add === members[0].add) ? members[0].add : "";
  const presets = XP_PRESETS.map(([key, value]) => `<button type="button" class="${value === all ? "docker-on" : ""}" data-xp-preset="${value}">${esc(tr(`XP.${key}`))} <b>${value}</b></button>`).join("");
  const rows = members.map((m) => {
    const note = noteOf(m, tr);
    return `<label class="docker-xp-row"><span>${esc(m.name)}</span><input type="number" step="1" data-xp-id="${esc(m.id)}" value="${m.add}"><small data-xp-note="${esc(m.id)}"${note.up ? ' class="docker-xp-up"' : ""}>${esc(note.text)}</small></label>`;
  }).join("");
  return `<header>${esc(tr("XP.Title"))}</header><div class="docker-xp-presets">${presets}</div>`
    + `<label class="docker-xp-row docker-xp-everyone"><span>${esc(tr("XP.Everyone"))}</span><input type="number" step="1" class="docker-xp-all" value="${all}"><small></small></label>`
    + `<div class="docker-xp-rows">${rows}</div><button type="button" class="docker-xp-go" data-xp-award>${esc(tr("XP.Award"))} ${totalOf(members)}</button>`;
}

/**
 * Opens the popup above `anchor` (the middle of the screen without one) for `actors`, each down for `amount`.
 * Awarding writes each member's XP (or level), then says so. Enter awards, Escape or a click elsewhere closes.
 */
export function openXpAward(anchor, actors, { mode = "xp", tr, amount = DEFAULT_AWARD }) {
  document.querySelector(".docker-menu")?.remove();
  const members = actors.map((actor) => {
    const xp = actor.system?.details?.xp ?? {};
    const level = Number(actor.level ?? actor.system?.details?.level?.value) || 0;
    return { id: actor.id, name: actor.name, xp: Number(xp.value) || 0, max: Number(xp.max) || 1000, level, add: amount, picked: true };
  });
  const box = document.createElement("div");
  box.className = "docker-menu docker-xp";
  box.innerHTML = xpAwardHtml({ mode, members }, tr);
  document.body.append(box);
  const size = box.getBoundingClientRect();
  const rect = anchor?.isConnected ? anchor.getBoundingClientRect() : null;
  box.style.left = `${rect ? Math.max(8, Math.min(window.innerWidth - size.width - 8, rect.left)) : Math.round((window.innerWidth - size.width) / 2)}px`;
  box.style.top = `${!rect ? Math.round((window.innerHeight - size.height) / 2) : rect.top - size.height - 6 > 8 ? rect.top - size.height - 6 : rect.bottom + 6}px`;
  const controller = new AbortController();
  const close = () => {
    box.remove();
    controller.abort();
  };
  const find = (id) => members.find((m) => m.id === id);
  // The notes and the total follow what is typed, without drawing the boxes again.
  const refresh = () => {
    for (const m of members) {
      const small = box.querySelector(`[data-xp-note="${CSS.escape(m.id)}"]`);
      if (!small) continue;
      const note = noteOf(m, tr);
      small.textContent = note.text;
      small.classList.toggle("docker-xp-up", note.up);
    }
    const go = box.querySelector("[data-xp-award]");
    if (mode !== "milestone" && go) go.textContent = `${tr("XP.Award")} ${totalOf(members)}`;
    for (const preset of box.querySelectorAll("[data-xp-preset]")) preset.classList.toggle("docker-on", members.every((m) => m.add === Number(preset.dataset.xpPreset)));
  };
  const setAll = (value) => {
    for (const m of members) m.add = value;
    for (const input of box.querySelectorAll("[data-xp-id]")) input.value = value;
    const all = box.querySelector(".docker-xp-all");
    if (all && Number(all.value) !== value) all.value = value;
    refresh();
  };
  const award = async () => {
    close();
    const byId = new Map(actors.map((actor) => [actor.id, actor]));
    if (mode === "milestone") {
      const ups = levelUps(members);
      await Promise.all(ups.map(({ id, level }) => byId.get(id)?.update({ "system.details.level.value": level })));
      if (ups.length) ui.notifications?.info(tr("XP.Leveled").replace("{names}", ups.map(({ id }) => byId.get(id)?.name).join(", ")));
      return;
    }
    const writes = xpUpdates(members);
    await Promise.all(writes.map(({ id, value }) => byId.get(id)?.update({ "system.details.xp.value": value })));
    if (writes.length) ui.notifications?.info(tr("XP.Awarded").replace("{names}", writes.map(({ id }) => `${byId.get(id)?.name} +${find(id).add}`).join(", ")));
  };
  box.addEventListener("click", (event) => {
    const preset = event.target.closest("[data-xp-preset]");
    if (preset) return setAll(Number(preset.dataset.xpPreset));
    if (event.target.closest("[data-xp-award]")) void award();
  }, { signal: controller.signal });
  box.addEventListener("input", (event) => {
    const input = event.target;
    if (input.matches(".docker-xp-all")) return setAll(Math.trunc(Number(input.value)) || 0);
    if (input.dataset.xpId) {
      find(input.dataset.xpId).add = Math.trunc(Number(input.value)) || 0;
      const all = box.querySelector(".docker-xp-all");
      if (all) all.value = members.every((m) => m.add === members[0].add) ? members[0].add : "";
      refresh();
    }
  }, { signal: controller.signal });
  box.addEventListener("change", (event) => {
    if (event.target.dataset.xpPick) find(event.target.dataset.xpPick).picked = event.target.checked;
  }, { signal: controller.signal });
  // Its keys stay its own: Foundry would read digits as hotbar keys.
  box.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Enter") void award();
    else if (event.key === "Escape") close();
  }, { signal: controller.signal });
  document.addEventListener("pointerdown", (event) => {
    if (!box.contains(event.target) && !anchor?.contains(event.target)) close();
  }, { capture: true, signal: controller.signal });
  (box.querySelector(".docker-xp-all") ?? box.querySelector("[data-xp-award]"))?.focus();
  return close;
}

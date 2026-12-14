// The GM's popup from the party strip: award XP to the party, or, with milestones, take members up a level.
import { DEFAULT_AWARD, MAX_LEVEL, XP_PRESETS, levelUps, xpPreview, xpUpdates } from "../domain/xp.js";
import { esc, face } from "./dock-view.js";
import { creatureHealth, ringOf } from "../foundry/creature.js";

const noteOf = (m, tr) => {
  const { value, up } = xpPreview(m.xp, m.max, m.add);
  if (up) return `<em class="docker-xp-tag">${esc(tr("XP.Level"))} ${m.level + 1}</em>`;
  return m.add ? `→ ${value}` : String(value);
};

/**
 * The card everyone sees in the chat once XP, levels or hero points are given. `lines`: { name, img, text } a member;
 * `icon`: the Font Awesome icon by the title. Pure.
 */
export function xpChatHtml(title, lines, icon = "star") {
  const rows = lines.map((l) => `<li><img src="${esc(l.img)}" alt=""><span>${esc(l.name)}</span><b>${esc(l.text)}</b></li>`).join("");
  return `<div class="docker-xp-card"><header><i class="fa-solid fa-${esc(icon)}"></i> <b>${esc(title)}</b></header><ul class="docker-xp-list">${rows}</ul></div>`;
}

/** Posts the card, as said by the GM. */
function announce(title, lines) {
  if (!lines.length) return;
  return ChatMessage.create({ content: xpChatHtml(title, lines), speaker: ChatMessage.getSpeaker?.({ user: game.user }) });
}

/** The line by the award button: how many get XP, and how much in all. */
export function xpSum(members, tr = (key) => key) {
  const given = members.filter((m) => Number(m.add) > 0);
  return tr("XP.Sum").replace("{n}", given.length).replace("{xp}", given.reduce((sum, m) => sum + Number(m.add), 0));
}

/** Which preset is lit: the one picked, while everyone still has its amount; else the first with that amount. */
function litKey(members, chosen) {
  const all = members.length && members.every((m) => m.add === members[0].add) ? members[0].add : null;
  const presets = XP_PRESETS.flatMap(([, list]) => list);
  if (presets.some(([key, value]) => key === chosen && value === all)) return chosen;
  return presets.find(([, value]) => value === all)?.[0] ?? null;
}

/** The presets, a row each for encounters and accomplishments, a word under each amount. */
function presetsHtml(members, chosen, tr) {
  const lit = litKey(members, chosen);
  return XP_PRESETS.map(([group, list]) => `<div class="docker-xp-group"><span class="docker-xp-group-name">${esc(tr(`XP.${group}`))}</span>`
    + `<div class="docker-xp-presets">${list.map(([key, value]) => `<button type="button" class="${key === lit ? "docker-on" : ""}" data-xp-preset="${value}" data-xp-key="${key}" aria-label="${esc(tr(`XP.${key}`))}">${value}</button>`).join("")}</div>`
    + `<div class="docker-xp-scale">${list.map(([key]) => `<span>${esc(tr(`XP.${key}`))}</span>`).join("")}</div></div>`).join("");
}

const row = (m, inner) => `<label class="docker-xp-row" data-xp-row="${esc(m.id)}">${inner}</label>`;

/**
 * The popup's insides, in the dock's style. `mode`: "xp" or "milestone". `encounter`: what the fight was worth, when
 * it opened after one. `members`: { id, name, img, ring, xp, max, level, add } for XP, { id, name, img, ring, level,
 * picked } for milestones.
 */
export function xpAwardHtml({ mode, members, encounter = null, chosen = null }, tr = (key) => key) {
  if (mode === "milestone") {
    const rows = members.map((m) => {
      const top = m.level >= MAX_LEVEL;
      return row(m, `<input type="checkbox" data-xp-pick="${esc(m.id)}"${m.picked && !top ? " checked" : ""}${top ? " disabled" : ""}>${face(m.img, m.ring)}<span class="docker-xp-name">${esc(m.name)}</span><small>${top ? m.level : `<em class="docker-xp-tag">${esc(tr("XP.Level"))} ${m.level} → ${m.level + 1}</em>`}</small>`);
    }).join("");
    return `<header>${esc(tr("XP.LevelTitle"))}</header><div class="docker-xp-rows docker-xp-picks">${rows}</div><footer><span></span><button type="button" class="docker-xp-go" data-xp-award>${esc(tr("XP.LevelUpAll"))}</button></footer>`;
  }
  const all = members.length && members.every((m) => m.add === members[0].add) ? members[0].add : "";
  const rows = members.map((m) => row(m, `${face(m.img, m.ring)}<span class="docker-xp-name">${esc(m.name)}</span><input type="number" step="1" data-xp-id="${esc(m.id)}" value="${m.add}" aria-label="${esc(tr("XP.Amount"))}: ${esc(m.name)}"><small data-xp-note="${esc(m.id)}">${noteOf(m, tr)}</small>`)).join("");
  return `<header>${esc(tr("XP.Title"))}${encounter ? `<b>${esc(tr("XP.Encounter"))} ${encounter}</b>` : ""}</header>`
    + presetsHtml(members, chosen, tr)
    + `<label class="docker-xp-row docker-xp-everyone"><span class="docker-xp-all-mark"><i class="fa-solid fa-users"></i></span><span class="docker-xp-name">${esc(tr("XP.Everyone"))}</span><input type="number" step="1" class="docker-xp-all" value="${all}" aria-label="${esc(tr("XP.Everyone"))}"><small></small></label>`
    + `<div class="docker-xp-rows">${rows}</div><footer><span data-xp-sum>${esc(xpSum(members, tr))}</span><button type="button" class="docker-xp-go" data-xp-award>${esc(tr("XP.Award"))}</button></footer>`;
}

/**
 * Opens the popup above `anchor` (the middle of the screen without one) for `actors`, each down for `amount`.
 * Awarding writes each member's XP (or level), then says so. Enter awards, Escape or a click elsewhere closes.
 */
export function openXpAward(anchor, actors, { mode = "xp", tr, amount = DEFAULT_AWARD, encounter = null }) {
  document.querySelector(".docker-menu")?.remove();
  const members = actors.map((actor) => {
    const xp = actor.system?.details?.xp ?? {};
    const level = Number(actor.level ?? actor.system?.details?.level?.value) || 0;
    return { id: actor.id, name: actor.name, img: actor.img, ring: ringOf(creatureHealth(actor, { reveal: true })), xp: Number(xp.value) || 0, max: Number(xp.max) || 1000, level, add: amount, picked: true };
  });
  const box = document.createElement("div");
  box.className = "docker-menu docker-xp";
  box.innerHTML = xpAwardHtml({ mode, members, encounter }, tr);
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
  // The preset picked last, which stays lit while its amount stands (80 is in both rows).
  let chosen = null;
  // The notes and the total follow what is typed, without drawing the boxes again.
  const refresh = () => {
    for (const m of members) {
      const small = box.querySelector(`[data-xp-note="${CSS.escape(m.id)}"]`);
      if (small) small.innerHTML = noteOf(m, tr);
    }
    const sum = box.querySelector("[data-xp-sum]");
    if (sum) sum.textContent = xpSum(members, tr);
    const lit = litKey(members, chosen);
    for (const preset of box.querySelectorAll("[data-xp-preset]")) preset.classList.toggle("docker-on", preset.dataset.xpKey === lit);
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
      await announce(tr("XP.Leveled"), ups.map(({ id, level }) => ({ name: byId.get(id)?.name, img: byId.get(id)?.img, text: `${tr("XP.Level")} ${level}` })));
      return;
    }
    const writes = xpUpdates(members);
    await Promise.all(writes.map(({ id, value }) => byId.get(id)?.update({ "system.details.xp.value": value })));
    await announce(tr("XP.Awarded"), writes.map(({ id }) => {
      const m = find(id);
      const { up } = xpPreview(m.xp, m.max, m.add);
      return { name: m.name, img: m.img, text: `+${m.add} XP${up ? ` · ${tr("XP.LevelReady")}` : ""}` };
    }));
  };
  box.addEventListener("click", (event) => {
    const preset = event.target.closest("[data-xp-preset]");
    if (preset) {
      chosen = preset.dataset.xpKey;
      return setAll(Number(preset.dataset.xpPreset));
    }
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

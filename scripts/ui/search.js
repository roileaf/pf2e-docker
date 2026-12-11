// Ctrl+K: type to find anything the dock can do (a strike, a spell, a skill action, an item) and press Enter.
import { I18N } from "../constants.js";
import { ownActions } from "../domain/bar.js";
import { dockData } from "../foundry/actor-data.js";
import { budgetFor, readRecord } from "../foundry/economy-store.js";
import { esc } from "./dock-view.js";
import { detailCard } from "./details.js";

const MAX_RESULTS = 12;
// Results without a picture of their own get an icon for their kind.
const ICONS = {
  skill: "dice-d20", perception: "eye", save: "shield-halved", basicAction: "person-running", itemAction: "hand-sparkles",
  damage: "burst", exploration: "compass", endTurn: "hourglass-end", openSheet: "id-card", consumable: "flask",
};
const t = (key) => game.i18n.localize(`${I18N}.Dock.${key}`);

/** Everything in the dock as runnable commands. Pure, so it can be tested. */
export function buildCommands(data, tr = (key) => key) {
  const out = [];
  const add = (label, sub, action, dataset = {}, extra = {}) => out.push({ label, sub, action, dataset, ...extra });
  for (const s of data.strikes ?? []) {
    for (const v of s.variants) add(`${s.label} ${v.label}`, tr("Tabs.strikes"), "strike", { index: s.index, variant: v.index, alt: "" }, { img: s.img, glyph: "1", detail: `strike:${s.index}` });
    if (s.hasDamage) {
      add(`${s.label} ${tr("Damage")}`, tr("Tabs.strikes"), "damage", { index: s.index, alt: "" }, { img: s.img, detail: `strike:${s.index}` });
      add(`${s.label} ${tr("Critical")}`, tr("Tabs.strikes"), "damage", { index: s.index, alt: "", critical: "1" }, { img: s.img });
    }
    for (const a of s.auxiliary ?? []) add(`${s.label}: ${a.label}`, tr("Tabs.strikes"), "auxiliary", { index: s.index, aux: a.index, selection: "" }, { img: s.img, glyph: a.glyph });
  }
  for (const b of (data.blasts ?? []).filter((x) => x.ready)) {
    for (const way of b.ways) {
      const at = { element: b.element, melee: way.ranged ? "" : "1" };
      for (const v of way.variants) add(`${b.label} (${way.label}) ${v.label}`, tr("Tabs.strikes"), "blast", { ...at, variant: v.index }, { img: b.img, glyph: b.glyph });
      add(`${b.label} (${way.label}) ${tr("Damage")}`, tr("Tabs.strikes"), "blastDamage", at, { img: b.img });
      add(`${b.label} (${way.label}) ${tr("Critical")}`, tr("Tabs.strikes"), "blastDamage", { ...at, critical: "1" }, { img: b.img });
    }
  }
  for (const a of ownActions(data)) add(a.name, tr("YourActions"), "itemAction", { id: a.id }, { img: a.img, glyph: a.glyph, detail: `item:${a.id}` });
  for (const a of data.basicActions ?? []) add(a.name, tr("BasicActions"), "basicAction", { slug: a.slug }, { glyph: a.glyph, detail: `action:${a.slug}` });
  add(tr("Perception"), tr("Tabs.skills"), "perception");
  for (const a of data.perceptionActions ?? []) add(a.name, tr("Perception"), "basicAction", { slug: a.slug, statistic: "perception" }, { glyph: a.glyph, detail: `action:${a.slug}` });
  for (const save of data.saves ?? []) add(save.label, tr("Save"), "save", { slug: save.slug });
  for (const skill of data.skills ?? []) {
    add(skill.label, tr("Tabs.skills"), "skill", { slug: skill.slug });
    for (const a of skill.actions ?? []) add(`${a.name}`, skill.label, "basicAction", { slug: a.slug, statistic: skill.slug }, { glyph: a.glyph, detail: `action:${a.slug}` });
  }
  for (const entry of data.spells ?? []) {
    for (const group of entry.groups) {
      for (const sp of group.spells) {
        if (sp.expended) continue;
        add(sp.name, `${entry.name} · ${group.label}`, "spell", {
          entry: entry.id, id: sp.id, rank: sp.rank ?? "", group: group.id, slot: sp.slot, prepared: sp.prepared ? "1" : "", expended: "",
        }, { img: sp.img, glyph: sp.cost ? sp.glyph : "", detail: `item:${sp.id}`, rank: group.id });
      }
    }
  }
  for (const i of data.inventory ?? []) add(i.name, tr("Tabs.inventory"), "consumable", { id: i.id }, { img: i.img, glyph: i.glyph, detail: `item:${i.id}` });
  for (const e of data.exploration ?? []) add(e.name, tr("Tabs.exploration"), "exploration", { id: e.id }, { img: e.img, detail: `item:${e.id}` });
  if (data.endTurn) add(tr("EndTurn"), "", "endTurn");
  add(tr("OpenSheet"), "", "openSheet");
  return out;
}

/** Matches every word of the query; names that start with it rank first. */
export function searchCommands(commands, query, limit = MAX_RESULTS) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return commands
    .map((command) => {
      const hay = `${command.label} ${command.sub}`.toLowerCase();
      if (!words.every((word) => hay.includes(word))) return null;
      // Name starts with it, then a word of the name, then a word of the subtitle ("Athletics"), then mid-word.
      const label = command.label.toLowerCase();
      const startsWord = (text) => text.split(/[\s:(),·-]+/).some((w) => w.startsWith(words[0]));
      const rank = label.startsWith(words[0]) ? 0 : startsWord(label) ? 1 : startsWord(command.sub.toLowerCase()) ? 2 : label.includes(words[0]) ? 3 : 4;
      const score = rank + label.length / 1000;
      return { command, score };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    // Mid-word hits ("can-trip" for "trip") only show when nothing starts with the query.
    .filter((entry, _i, all) => entry.score < 3 || all[0].score >= 3)
    .slice(0, limit)
    .map((entry) => entry.command);
}

let open = null;

/** The function, deaf to further calls until the one under way is done. */
export function once(fn) {
  let busy = false;
  return async (...args) => {
    if (busy) return;
    busy = true;
    try {
      await fn(...args);
    } finally {
      busy = false;
    }
  };
}

// Collecting the commands takes a moment; a second press in it must not open a second box.
export const openSearch = once(async (dock) => {
  if (!dock?.actor) return;
  if (open) {
    open.input.focus();
    return;
  }
  const actor = dock.actor;
  const data = await dockData(actor, { record: readRecord(actor), budget: budgetFor(actor), trackActions: true });
  const commands = buildCommands(data, t);

  const root = document.createElement("div");
  root.className = "docker-search";
  root.innerHTML = `<div class="docker-search-wrap"><aside class="docker-detail docker-search-detail" hidden></aside><div class="docker-search-box">
    <div class="docker-search-head"><i class="fa-solid fa-magnifying-glass"></i><input type="text" placeholder="${esc(game.i18n.format(`${I18N}.Dock.SearchPlaceholder`, { name: actor.name }))}" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div>
    <ol class="docker-search-results"></ol>
  </div></div>`;
  document.body.append(root);
  const input = root.querySelector("input");
  const list = root.querySelector("ol");
  const panel = root.querySelector(".docker-search-detail");
  let shown = null;
  // The highlighted result's card, left of the box. Skills and saves have none, so the panel hides.
  const showDetail = async () => {
    const command = results[active];
    const key = command?.detail ? `${command.detail}|${command.rank ?? ""}` : null;
    if (key === shown) return;
    shown = key;
    let html = null;
    if (key) {
      try {
        html = await detailCard(actor, command.detail, Number(command.rank) || null);
      } catch (error) {
        console.error("PF2e Docker | search detail failed", command.detail, error);
      }
    }
    if (shown !== key) return;
    panel.hidden = !html;
    panel.innerHTML = html ?? "";
  };
  let results = [];
  let active = 0;

  const draw = () => {
    list.innerHTML = results.map((c, i) => `<li class="${i === active ? "docker-on" : ""}" data-index="${i}">
      ${c.img ? `<img src="${esc(c.img)}" alt="">` : `<i class="fa-solid fa-${ICONS[c.action] ?? "bolt"}"></i>`}
      <span><b>${esc(c.label)}</b>${c.sub ? `<small>${esc(c.sub)}</small>` : ""}</span>
      ${c.glyph ? `<span class="action-glyph">${esc(c.glyph)}</span>` : ""}</li>`).join("")
      || (input.value.trim() ? `<li class="docker-search-none">${esc(t("SearchNone"))}</li>` : "");
    void showDetail();
  };
  const step = (to) => {
    active = Math.max(0, Math.min(results.length - 1, to));
    draw();
    list.querySelector(".docker-on")?.scrollIntoView({ block: "nearest" });
  };
  const close = () => {
    root.remove();
    open = null;
  };
  const run = (index, event) => {
    const command = results[index];
    close();
    if (command) dock.runAction(command.action, Object.fromEntries(Object.entries(command.dataset).map(([k, v]) => [k, String(v)])), event);
  };

  input.addEventListener("input", () => {
    results = searchCommands(commands, input.value);
    active = 0;
    draw();
  });
  input.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") close();
    else if (event.key === "ArrowDown") { step(active + 1); event.preventDefault(); }
    else if (event.key === "ArrowUp") { step(active - 1); event.preventDefault(); }
    else if (event.key === "Enter") run(active, event);
  });
  list.addEventListener("pointermove", (event) => {
    // The list scrolling under a resting pointer isn't a choice.
    if (!event.movementX && !event.movementY) return;
    const index = Number(event.target.closest("[data-index]")?.dataset.index);
    if (Number.isInteger(index) && index !== active) {
      active = index;
      draw();
    }
  });
  list.addEventListener("click", (event) => {
    const item = event.target.closest("[data-index]");
    if (item) run(Number(item.dataset.index), event);
  });
  root.addEventListener("pointerdown", (event) => {
    if (event.target === root || event.target.classList.contains("docker-search-wrap")) close();
  });
  open = { root, input };
  input.focus();
});

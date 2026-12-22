// Ctrl+K: type to find anything the dock can do (a strike, a spell, a skill action, an item) and press Enter.
import { I18N } from "../constants.js";
import { acAgainst, attackChoices, exploreShown, ownActions } from "../domain/bar.js";
import { readyingIndex } from "../domain/weapon.js";
import { dockData } from "../foundry/actor-data.js";
import { budgetFor, readRecord } from "../foundry/economy-store.js";
import { momentOf } from "../foundry/moment.js";
import { CONDITION_DURATIONS } from "../foundry/use.js";
import { DEAD } from "./condition-menu.js";
import { esc } from "./dock-view.js";
import { detailCard } from "./details.js";

const MAX_RESULTS = 12;
// Results without a picture of their own get an icon for their kind.
const ICONS = {
  skill: "dice-d20", perception: "eye", save: "shield-halved", basicAction: "person-running", itemAction: "hand-sparkles",
  damage: "burst", exploration: "compass", endTurn: "hourglass-end", openSheet: "id-card", consumable: "flask",
  conditionSet: "circle-half-stroke", counteract: "wand-sparkles", counteractAgainst: "shield-halved",
};
const t = (key) => game.i18n.localize(`${I18N}.Dock.${key}`);

/** A weapon's attacks as choices, the turn's next one marked, each with the roll that hits the target. */
function attacks(variants, ranged, data, tr, action, dataset, extra) {
  return attackChoices(variants, { ac: acAgainst(data.target, ranged), attacks: data.economy?.attacks ?? null }, tr)
    .map((choice, i) => ({ label: choice.label, action, dataset: { ...dataset, variant: variants[i].index }, next: Boolean(choice.cls), ...extra }));
}

/** What can be done with a strike. One that isn't in hand has to get there first. */
function strikeChoices(s, data, tr) {
  const extra = { img: s.img, detail: `strike:${s.index}` };
  const at = { index: s.index, alt: "" };
  const unready = s.ready === false && s.auxiliary?.length;
  const ready = unready ? readyingIndex(s.auxiliary, s.hands) : -1;
  return [
    ...(unready ? [] : s.area
      ? s.variants.map((v) => ({ label: `${s.area.label} ${v.label}`, action: "strike", dataset: { ...at, variant: v.index }, next: false, ...extra, glyph: String(s.area.cost) }))
      : attacks(s.variants, s.ranged, data, tr, "strike", at, { ...extra, glyph: "1" })),
    ...(unready || !s.hasDamage ? [] : [
      { label: tr("Damage"), action: "damage", dataset: at, ...extra },
      { label: tr("Critical"), action: "damage", dataset: { ...at, critical: "1" }, ...extra },
    ]),
    ...(s.auxiliary ?? []).map((a, i) => ({ label: a.label, action: "auxiliary", dataset: { index: s.index, aux: a.index, selection: "" }, next: i === ready, ...extra, glyph: a.glyph })),
  ];
}

function blastChoices(b, data, tr) {
  return b.ways.flatMap((way) => {
    const at = { element: b.element, melee: way.ranged ? "" : "1" };
    return [
      ...attacks(way.variants, way.ranged, data, tr, "blast", at, { img: b.img, glyph: b.glyph }),
      { label: tr("Damage"), action: "blastDamage", dataset: at, img: b.img },
      { label: tr("Critical"), action: "blastDamage", dataset: { ...at, critical: "1" }, img: b.img },
    ].map((choice) => ({ ...choice, label: `${way.label} · ${choice.label}` }));
  });
}

/**
 * Everything in the dock as runnable commands. One with `choices` (a strike, a blast) is a single result whose
 * choices are offered once it is picked. Pure, so it can be tested.
 */
export function buildCommands(data, tr = (key) => key) {
  const out = [];
  const add = (label, sub, action, dataset = {}, extra = {}) => out.push({ label, sub, action, dataset, ...extra });
  for (const s of data.strikes ?? []) add(s.label, tr("Tabs.strikes"), "strike", {}, { img: s.img, detail: `strike:${s.index}`, choices: strikeChoices(s, data, tr) });
  for (const b of (data.blasts ?? []).filter((x) => x.ready)) add(b.label, tr("Tabs.strikes"), "blast", {}, { img: b.img, choices: blastChoices(b, data, tr) });
  for (const a of ownActions(data)) add(a.name, tr("YourActions"), "itemAction", { id: a.id }, { img: a.img, glyph: a.glyph, detail: `item:${a.id}` });
  for (const p of data.passives ?? []) add(p.name, tr("Groups.Passives"), "itemAction", { id: p.id }, { img: p.img, detail: `item:${p.id}` });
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
  for (const e of exploreShown(data) ? data.exploration ?? [] : []) add(e.name, tr("Tabs.exploration"), "exploration", { id: e.id }, { img: e.img, detail: `item:${e.id}` });
  add(tr("SearchCounteract"), tr("SearchCounteractSub"), "counteract");
  add(tr("SearchCounteractAgainst"), tr("SearchCounteractAgainstSub"), "counteractAgainst");
  if (data.endTurn) add(tr("EndTurn"), "", "endTurn");
  add(tr("OpenSheet"), "", "openSheet");
  return out;
}

/**
 * The conditions as commands, from the condition menu's rows: add it (or raise it, lower it, take it away), or add it
 * for a set time. `system` says whose condition icons to show. Pure, so it can be tested.
 */
export function conditionCommands(rows, tr = (key) => key, system = "pf2e") {
  const fill = (key, values) => Object.entries(values).reduce((text, [k, v]) => text.replace(`{${k}}`, v), tr(key));
  return rows.map((c) => {
    const set = (label, raise, extra = {}) => ({ label, action: "conditionSet", dataset: { slug: c.slug, raise: raise ? "1" : "", ...extra } });
    const value = Number(c.value) || 0;
    const several = c.slug === "persistent-damage";
    const now = [
      // Not on yet, or one that can be raised: adding comes first.
      ...(!c.on || c.valued || several ? [{ ...set(c.on && c.valued ? fill("SearchConditionRaise", { value: value + 1 }) : tr("SearchConditionAdd"), true), next: !c.on || c.valued }] : []),
      ...(c.on ? [{ ...set(c.valued && value > 1 ? fill("SearchConditionLower", { value: value - 1 }) : tr("SearchConditionRemove"), false), next: !c.valued && !several }] : []),
    ];
    // A timed one is an effect that grants it; Dead and persistent damage keep their own ways.
    const timed = c.slug === DEAD || several ? [] : CONDITION_DURATIONS.map(({ value: duration, key }) => {
      const time = tr(`Duration.${key}`);
      return set(fill("SearchConditionFor", { time }), true, { duration, durationLabel: time });
    });
    return {
      label: c.label,
      sub: c.on ? `${tr("SearchCondition")} · ${tr("SearchConditionOn")}${value ? ` ${value}` : ""}` : tr("SearchCondition"),
      action: "conditionSet",
      dataset: {},
      img: c.img ?? `systems/${system}/icons/conditions/${c.slug}.webp`,
      choices: [...now, ...timed],
    };
  });
}

const wordsOf = (query) => query.toLowerCase().split(/\s+/).filter(Boolean);

/** The choice to start on: the one the query names beyond the strike ("kris dam"), else the turn's next attack. */
export function firstChoice(command, query) {
  const name = `${command.label} ${command.sub}`.toLowerCase();
  const rest = wordsOf(query).filter((word) => !name.includes(word));
  const named = rest.length ? command.choices.findIndex((c) => rest.every((word) => c.label.toLowerCase().includes(word))) : -1;
  return Math.max(0, named >= 0 ? named : command.choices.findIndex((c) => c.next));
}

/** Matches every word of the query; names that start with it rank first. */
export function searchCommands(commands, query, limit = MAX_RESULTS) {
  const words = wordsOf(query);
  if (!words.length) return [];
  return commands
    .map((command) => {
      const hay = `${command.label} ${command.sub ?? ""}`.toLowerCase();
      const rest = words.filter((word) => !hay.includes(word));
      const inside = rest.length > 0 && (command.choices ?? []).some((c) => rest.every((word) => c.label.toLowerCase().includes(word)));
      if (rest.length && !inside) return null;
      // Name starts with it, then a word of the name, then a word of the subtitle ("Athletics"), then mid-word.
      const label = command.label.toLowerCase();
      const startsWord = (text) => text.split(/[\s:(),·-]+/).some((w) => w.startsWith(words[0]));
      const rank = label.startsWith(words[0]) ? 0 : startsWord(label) ? 1 : startsWord((command.sub ?? "").toLowerCase()) || inside ? 2 : label.includes(words[0]) ? 3 : 4;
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
  data.moment = momentOf(actor);
  const commands = [...buildCommands(data, t), ...conditionCommands(dock.conditionRows?.() ?? [], t, game.system?.id)];

  const root = document.createElement("div");
  root.className = "docker-search";
  root.innerHTML = `<div class="docker-search-wrap"><aside class="docker-detail docker-search-detail" hidden></aside><div class="docker-search-box">
    <div class="docker-search-head"><i class="fa-solid fa-magnifying-glass"></i><button type="button" class="docker-search-back" aria-label="${esc(t("SearchBack"))}" hidden></button><input type="text" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div>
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
  // The strike whose choices are on show, with the query that led to it; null for the results.
  let picked = null;
  const back = root.querySelector(".docker-search-back");

  const listChoices = () => {
    const typed = input.value.trim();
    results = typed ? searchCommands(picked.command.choices, typed) : picked.command.choices;
    active = typed ? 0 : firstChoice(picked.command, picked.query);
  };
  const show = (command, query) => {
    picked = command && { command, query, active };
    back.hidden = !command;
    back.innerHTML = command ? `<i class="fa-solid fa-chevron-left"></i>${esc(command.label)}` : "";
    root.querySelector(".docker-search-head > i").hidden = Boolean(command);
    input.placeholder = command ? t("SearchChoice") : game.i18n.format(`${I18N}.Dock.SearchPlaceholder`, { name: actor.name });
    input.value = command ? "" : query;
    if (command) listChoices();
    else results = searchCommands(commands, query);
  };
  const goBack = () => {
    const { query, active: from } = picked;
    show(null, query);
    active = from;
    draw();
    input.focus();
  };

  const draw = () => {
    list.innerHTML = results.map((c, i) => `<li class="${i === active ? "docker-on" : ""}" data-index="${i}">
      ${c.img ? `<img src="${esc(c.img)}" alt="">` : `<i class="fa-solid fa-${ICONS[c.action] ?? "bolt"}"></i>`}
      <span><b>${esc(c.label)}</b>${c.sub ? `<small>${esc(c.sub)}</small>` : ""}</span>
      ${c.choices ? `<i class="docker-search-more fa-solid fa-chevron-right"></i>` : c.glyph ? `<span class="action-glyph">${esc(c.glyph)}</span>` : ""}</li>`).join("")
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
    // Nothing under the cursor: the box stays.
    if (!command) return;
    if (command.choices?.length > 1) {
      active = index;
      show(command, input.value);
      draw();
      list.querySelector(".docker-on")?.scrollIntoView({ block: "nearest" });
      input.focus();
      return;
    }
    close();
    const { action, dataset } = command.choices?.[0] ?? command;
    dock.runAction(action, Object.fromEntries(Object.entries(dataset).map(([k, v]) => [k, String(v)])), event);
  };

  input.addEventListener("input", () => {
    if (picked) listChoices();
    else {
      results = searchCommands(commands, input.value);
      active = 0;
    }
    draw();
  });
  input.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (picked && (event.key === "Escape" || (event.key === "Backspace" && !input.value))) { goBack(); event.preventDefault(); }
    else if (event.key === "Escape") close();
    else if (event.key === "ArrowDown") { step(active + 1); event.preventDefault(); }
    else if (event.key === "ArrowUp") { step(active - 1); event.preventDefault(); }
    // Kept from pressing the main button of a window it opens.
    else if (event.key === "Enter") { event.preventDefault(); void run(active, event); }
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
  back.addEventListener("click", goBack);
  open = { root, input };
  show(null, "");
  input.focus();
});

// The Skills tab at work: dragging an action moves it within its group or to another's name, right-click offers the other
// ways to roll it and hides it. Where things are is kept on the character; monsters of one kind share it.
import { I18N, MODULE_ID } from "../constants.js";
import { moveAction, rollChoices, skillGroups, skillSwapChoices, toggleExtraSkill, toggleHidden } from "../domain/skills.js";
import { useBasicAction } from "../foundry/use.js";
import { closeAfter, drawerOf } from "./drawer.js";
import { barOwner, dragShortcut } from "./hotbar.js";
import { openMenu } from "./menu.js";

const FLAG = "skills";
const GROUP = ".docker-skill-group";
const ACT = ".docker-skill-act";
const t = (key) => game.i18n.localize(`${I18N}.Dock.${key}`);

/** How this creature's tab was rearranged: { places, hidden }, or null. */
export const skillLayout = (actor) => barOwner(actor)?.getFlag?.(MODULE_ID, FLAG) ?? null;

/** Keep a layout, or with null go back to how everything was. */
export async function saveSkillLayout(actor, layout) {
  const owner = barOwner(actor);
  if (!owner?.isOwner) return;
  const { ForcedDeletion, ForcedReplacement } = foundry.data.operators;
  // Replaced whole; merging would bring back what was taken out.
  await owner.update({ flags: { [MODULE_ID]: { [FLAG]: layout ? ForcedReplacement.create(layout) : new ForcedDeletion() } } });
}

const signed = (n) => (Number.isFinite(n) ? (n >= 0 ? `+${n}` : `−${-n}`) : "");

/**
 * What right-click on an action offers: the ways to roll it, taking back a skill it was given, giving it another (a
 * feat may let it use one the system doesn't list), then hiding it or showing it again.
 */
export function skillMenu(dock, slug) {
  const layout = skillLayout(dock.actor);
  const hidden = Boolean(layout?.hidden?.includes(slug));
  const { added, others } = skillSwapChoices(slug, dock.data);
  const owner = Boolean(barOwner(dock.actor)?.isOwner);
  return [
    ...rollChoices(slug, dock.data, t),
    ...(owner ? added.map((s) => ({ value: `unswap:${s.slug}`, label: game.i18n.format(`${I18N}.Dock.SkillSwapStop`, { skill: s.label }), icon: "fa-solid fa-xmark" })) : []),
    ...(owner && others.length ? [{ value: "swap", label: t("SkillSwap"), icon: "fa-solid fa-right-left" }] : []),
    { value: "hide", label: t(hidden ? "ShowAction" : "HideAction"), icon: `fa-solid fa-eye${hidden ? "" : "-slash"}` },
  ];
}

/** The character's skills to give an action, the best first; the one picked is kept and rolled with. */
function openSwapMenu(dock, target, slug, label) {
  const { actor } = dock;
  const { others } = skillSwapChoices(slug, dock.data);
  openMenu(target, {
    title: game.i18n.format(`${I18N}.Dock.SkillSwapTitle`, { action: label }),
    note: t("SkillSwapNote"),
    items: [...others].sort((a, b) => (b.mod ?? -99) - (a.mod ?? -99)).map((s) => ({ value: s.slug, label: `${s.label} ${signed(s.mod)}`.trim() })),
    onPick: (skill) => void saveSkillLayout(actor, toggleExtraSkill(skillLayout(actor), slug, skill)),
  });
}

export function openSkillMenu(dock, target) {
  const { actor } = dock;
  const { slug, label } = target.dataset;
  const tab = drawerOf(dock, target);
  openMenu(target, {
    title: label,
    items: skillMenu(dock, slug),
    // A way to roll it, dragged onto the bar: a slot that rolls the action with that skill.
    onDrag: (value, event) => {
      const statistic = value.includes("|") ? value.split("|")[0] : null;
      const glyph = target.querySelector(".action-glyph")?.textContent ?? "";
      dragShortcut(dock, event, statistic ? { action: "basicAction", dataset: { slug, statistic }, label, img: null, icon: null, glyph } : null);
    },
    onPick: (value, event) => {
      if (value === "hide") return void saveSkillLayout(actor, toggleHidden(skillLayout(actor), slug));
      if (value === "swap") return void openSwapMenu(dock, target, slug, label);
      if (value.startsWith("unswap:")) return void saveSkillLayout(actor, toggleExtraSkill(skillLayout(actor), slug, value.slice(7)));
      const [statistic, lost] = value.split("|");
      return void closeAfter(dock, useBasicAction(actor, slug, event, statistic, lost === "" ? undefined : Number(lost)), tab);
    },
  });
}

/** Keep the skills to one line: what doesn't fit goes behind the button at its end, except the one the tab is filtered by. */
export function fitSkills(dock) {
  const strip = dock.element?.querySelector(".docker-skill-strip");
  dock.stripWatch?.disconnect();
  if (!strip) return;
  dock.stripWatch?.observe(strip);
  const line = strip.querySelector(".docker-skill-line");
  const rest = strip.querySelector("[data-action=\"untrained\"]");
  const chips = [...line.children];
  for (const chip of chips) chip.hidden = false;
  if (strip.classList.contains("docker-open")) return;
  // The button takes room too, so it is there while measuring.
  rest.hidden = false;
  const untrained = Number(rest.dataset.more);
  let away = 0;
  if (!untrained) rest.hidden = line.scrollWidth <= line.clientWidth;
  for (const chip of chips.reverse()) {
    if (rest.hidden || line.scrollWidth <= line.clientWidth) break;
    if (chip.classList.contains("docker-on")) continue;
    chip.hidden = true;
    away += 1;
  }
  rest.textContent = `+${untrained + away}`;
}

export function attachSkills(dock) {
  const root = dock.element;
  let dragged = null;
  // A drawer can be made wider or narrower without a redraw. Being watched counts as a change too, hence the width.
  let wide = 0;
  dock.stripWatch?.disconnect();
  if (globalThis.ResizeObserver) dock.stripWatch = new ResizeObserver(([{ target }]) => {
    if (target.clientWidth === wide) return;
    wide = target.clientWidth;
    fitSkills(dock);
  });

  const mark = (element) => {
    for (const marked of root.querySelectorAll(".docker-drop-here")) if (marked !== element) marked.classList.remove("docker-drop-here");
    element?.classList.add("docker-drop-here");
  };
  root.addEventListener("dragstart", (event) => {
    dragged = event.target.closest?.(ACT)?.dataset.slug ?? null;
  });
  root.addEventListener("dragover", (event) => {
    if (!dragged) return;
    const group = event.target.closest?.(GROUP);
    // From A to Z only the group can be chosen.
    mark(group ? (dock.ui.skillsAz ? null : event.target.closest(ACT)) ?? group : null);
    if (group) event.preventDefault();
  });
  root.addEventListener("dragend", () => {
    dragged = null;
    mark(null);
  });
  root.addEventListener("drop", async (event) => {
    const slug = dragged;
    const group = event.target.closest?.(GROUP);
    dragged = null;
    mark(null);
    if (!slug || !group || !dock.actor) return;
    event.preventDefault();
    const before = dock.ui.skillsAz ? null : event.target.closest(ACT)?.dataset.slug ?? null;
    const layout = moveAction(skillGroups(dock.data).order, skillLayout(dock.actor), slug, group.dataset.group, before);
    if (layout) await saveSkillLayout(dock.actor, layout);
  });
}

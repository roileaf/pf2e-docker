// The GM shows the players a button: pointing at it and pressing the key makes it glow on every player's dock. Nothing
// opens by itself there. What leads to the button glows first, so they learn the way.
import { I18N, MODULE_ID } from "../constants.js";
import { filterSkill, pickedFilter, skillGroups } from "../domain/skills.js";
import { pickedView, viewOf } from "../domain/spell-views.js";
import { setting } from "../settings.js";
import { DRAGGABLE, slotFromElement } from "./hotbar.js";

const QUERY = `${MODULE_ID}.show`;
const LASTS = 20000;
const GLOW = "docker-glow";
const MARK = "docker-shown";
// What belongs to one creature: other docks find it by its name, if they have it at all.
const OWN = new Set(["strike", "strikeAny", "damage", "itemAction", "spell", "consumable", "exploration", "auxiliary", "reload", "blast", "blastAny", "blastDamage", "versatile", "selectAmmo", "carry", "invest", "condition", "effect"]);
const t = (key) => game.i18n.localize(`${I18N}.Dock.Shown.${key}`);
const same = (a, b) => Boolean(a && b) && ["tab", "action", "slug", "name"].every((key) => a[key] === b[key]);
const isSkill = (kind) => kind === "perception" || kind === "skill";
const action = (name, rest = "") => `[data-action="${name}"]${rest}`;
const DRAGS = new Set([...DRAGGABLE.matchAll(/data-action="(\w+)"/g)].map((m) => m[1]));
// A thing on the bar, by what it does: where it lives in the drawer, and whether it is found by name there.
const BAR_HOME = {
  strike: ["strikes", "strike", true], strikeAny: ["strikes", "strike", true], blast: ["strikes", "blast", true], blastAny: ["strikes", "blast", true],
  spell: ["spells", "spell", true], consumable: ["inventory", "consumable", true], itemAction: ["actions", "itemAction", true],
  skill: ["skills", "skill", false], perception: ["skills", "perception", false], save: [null, "save", false],
};
// Other buttons, told apart by one of these marks.
const MARKS = ["slug", "mode", "group"];

/**
 * What a button on this dock is, in a form another dock can look for: { tab, action, slug, named, name }. Null for
 * what can't be shown, and for what would give away a monster's own abilities.
 */
export function thingAt(element, dock) {
  const at = element?.closest?.(`${DRAGGABLE}, [data-action], [data-hotbar]`);
  if (!at) return null;
  if (at.dataset.action === "dockTab") return { tab: at.dataset.tab, action: "dockTab", slug: null, named: false, name: at.textContent.trim() };
  if (at.dataset.hotbar !== undefined) {
    // A player's bar is their own; the tab has the same action for everyone.
    const home = BAR_HOME[at.dataset.does];
    if (home) {
      const [tab, kind, named] = home;
      if (named && !dock.actor?.hasPlayerOwner) return null;
      const slug = named ? null : at.dataset.detail?.split(":")[1] ?? null;
      if (kind === "skill" && dock.data?.skills?.find((s) => s.slug === slug)?.lore && !dock.actor?.hasPlayerOwner) return null;
      return { tab, action: kind, slug, named, name: at.getAttribute("aria-label") || at.textContent.trim() };
    }
    const slug = at.dataset.does === "basicAction" ? at.dataset.detail?.split(":")[1] : null;
    if (!slug) return null;
    const { groups } = skillGroups(dock.data, { all: true });
    return { tab: groups.some((g) => g.actions.some((a) => a.slug === slug)) ? "skills" : "actions", action: "basicAction", slug, named: false, name: at.getAttribute("aria-label") || at.textContent.trim() };
  }
  if (at.dataset.action && !DRAGS.has(at.dataset.action) && at.dataset.strikeDrag === undefined && at.dataset.blastDrag === undefined) return buttonAt(at, dock);
  const slot = slotFromElement(at);
  const kind = slot.action;
  const slug = at.dataset.slug ?? null;
  const named = OWN.has(kind);
  const lore = kind === "skill" && dock.data?.skills?.find((s) => s.slug === slug)?.lore;
  if ((named || lore) && !dock.actor?.hasPlayerOwner) return null;
  const tab = at.closest(".docker-pane") ? dock.element.querySelector(action("dockTab", "[aria-expanded=\"true\"]"))?.dataset.tab ?? null : null;
  return { tab, action: kind === "strikeAny" ? "strike" : kind === "blastAny" ? "blast" : kind, slug: named ? null : slug, named, name: slot.label };
}

/** Any other button on the dock, by its action and the mark that tells it from its neighbours. Null for one tied to this creature. */
function buttonAt(at, dock) {
  if (at.dataset.uuid !== undefined || at.dataset.id !== undefined) return null;
  const by = MARKS.find((key) => at.dataset[key]);
  const tab = at.closest(".docker-pane") ? dock.element.querySelector(action("dockTab", "[aria-expanded=\"true\"]"))?.dataset.tab ?? null : null;
  const name = at.getAttribute?.("aria-label") || at.textContent.trim() || at.dataset.action;
  return { tab, action: at.dataset.action, slug: by ? at.dataset[by] : null, ...(by && by !== "slug" ? { by } : {}), named: false, name };
}

/** What arrived, if it has the right shape: its parts end up in selectors. */
export function readWant(sent) {
  const word = (x) => typeof x === "string" && /^[\w-]{1,80}$/.test(x);
  if (!sent || !word(sent.action) || typeof sent.name !== "string") return null;
  if (![sent.tab, sent.slug].every((x) => x === null || word(x))) return null;
  if (sent.by !== undefined && !MARKS.includes(sent.by)) return null;
  return { tab: sent.tab, action: sent.action, slug: sent.slug, ...(sent.by ? { by: sent.by } : {}), named: sent.named === true, name: sent.name.slice(0, 80) };
}

/** In the Skills tab: what has to be opened before the wanted action or skill is there. */
function skillStep({ action: kind, slug }, data, ui) {
  if (isSkill(kind)) {
    if (kind === "skill" && !data.skills?.some((s) => s.slug === slug)) return null;
    return action(ui.hideSkillStrip ? "skillStrip" : "untrained");
  }
  const group = skillGroups(data, { all: true }).groups.find((g) => g.actions.some((a) => a.slug === slug))?.key;
  if (!group) return null;
  const filter = pickedFilter(ui.skillPick, data);
  return filter && (filterSkill(filter) || filter !== group) ? action("skillGroup", `[data-group="${group}"]`) : action("allSkills");
}

/**
 * The next thing to press on the way to what is shown: { at, last }, `last` when it is the thing itself. Null when
 * this dock doesn't have it. `find`: one(selector) and named(want), each an element or null.
 */
export function wayTo(want, find, data, ui) {
  const step = (selector, last = false) => {
    const at = selector && find.one(selector);
    return at ? { at, last } : null;
  };
  const fold = step(`.docker-folded ${action("collapse")}`);
  if (fold) return fold;
  const tab = action("dockTab", `[data-tab="${want.tab}"]`);
  if (want.action === "dockTab") return step(tab, true);
  if (want.tab && !find.one(`${tab}[aria-expanded="true"]`)) return step(tab);
  if (want.named) {
    const at = find.named(want);
    if (at) return { at, last: true };
    // In another of the tab's own tabs.
    if (want.tab === "inventory" && data.alchemy && ui.gearView === "alchemy") return step(action("gearView", '[data-group="items"]'));
    const view = want.tab === "spells" ? viewOf(want, data) : null;
    return view && view !== pickedView(ui.spellView, data)?.key ? step(action("spellView", `[data-group="${view}"]`)) : null;
  }
  const thing = action(want.action, want.slug ? `[data-${want.by ?? "slug"}="${want.slug}"]` : "");
  // One that didn't fit on the line of skills is there, but hidden.
  const place = want.tab === "skills" && isSkill(want.action) ? ".docker-pane .docker-skill:not([hidden])" : ".docker-pane ";
  const there = step(want.tab ? `${place}${thing}` : `${thing}:not(.docker-pane *)`, true);
  if (there) return there;
  if (want.tab === "skills") return step(skillStep(want, data, ui));
  return want.tab === "actions" && !ui.allBasics ? step(action("allBasics")) : null;
}

const finder = (root) => ({
  one: (selector) => root.querySelector(selector),
  named: (want) => [...root.querySelectorAll(`${want.tab ? ".docker-pane " : ""}${DRAGGABLE.split(",").join(want.tab ? ", .docker-pane " : ",")}`)].find((at) => same(thingOf(at, want), want)) ?? null,
});
const thingOf = (at, { tab }) => {
  const { action: kind, label } = slotFromElement(at);
  return { tab, action: kind === "strikeAny" ? "strike" : kind === "blastAny" ? "blast" : kind, slug: null, name: label };
};

/** The line over a player's dock that says what they are looking for. */
function note(dock, missing) {
  const root = dock.element;
  root.querySelector(".docker-note")?.remove();
  const wrap = dock.glowing && root.querySelector(".docker-wrap");
  if (!wrap) return;
  const [before, after] = t(missing ? "Missing" : "Note").split("{name}");
  const line = document.createElement("div");
  line.className = "docker-note";
  line.setAttribute("role", "status");
  line.innerHTML = `<i class="fa-solid fa-lightbulb"></i><span></span><button type="button"><i class="fa-solid fa-xmark"></i></button>`;
  const name = document.createElement("b");
  name.textContent = dock.glowing.name;
  line.querySelector("span").append(before, name, after ?? "");
  const button = line.querySelector("button");
  button.setAttribute("aria-label", t("Dismiss"));
  button.addEventListener("click", () => end(dock));
  wrap.prepend(line);
}

function end(dock) {
  clearTimeout(dock.glowTimer);
  dock.glowing = null;
  guide(dock);
}

/** After every redraw: put the glow on the next step, and the GM's mark on what they are showing. */
export function guide(dock) {
  const root = dock.element;
  if (!root) return;
  for (const old of root.querySelectorAll(`.${GLOW}, .${MARK}`)) old.classList.remove(GLOW, MARK);
  const way = (want) => (want && dock.data ? wayTo(want, finder(root), dock.data, dock.ui) : null);
  const mine = way(dock.showing);
  if (mine?.last) mine.at.classList.add(MARK);

  const next = way(dock.glowing);
  next?.at.classList.add(GLOW);
  const stage = dock.glowing ? JSON.stringify([dock.glowing, next?.last, next?.at.dataset?.action ?? null]) : null;
  if (stage !== dock.glowStage) {
    dock.glowStage = stage;
    clearTimeout(dock.glowTimer);
    if (stage) {
      next?.at.scrollIntoView?.({ block: "nearest" });
      dock.glowTimer = setTimeout(() => end(dock), LASTS);
      dock.glowTimer?.unref?.();
    }
  }
  dock.glowStep = next;
  note(dock, Boolean(dock.glowing) && !next);
}

export function attachShown(dock) {
  // Seen before the button does its work, which may redraw the dock.
  dock.element.addEventListener("click", (event) => {
    if (dock.glowing && dock.glowStep?.last && dock.glowStep.at.contains(event.target)) end(dock);
  }, { capture: true });
}

/** A player's side: show it, or stop. */
export function receiveShown(dock, sent) {
  if (!dock) return;
  const want = sent?.stop || !setting("gmGlowShow") ? null : readWant(sent);
  if (!want) {
    if (dock.glowing) end(dock);
    else dock.glowing = null;
    return;
  }
  dock.glowing = want;
  dock.glowStage = null;
  guide(dock);
}

/** The GM's side: show it to every player online, or stop when it is what they see now. */
export function sendShown(dock, want) {
  const players = [...game.users].filter((user) => user.active && !user.isGM);
  if (!players.length) {
    ui.notifications.warn(t("Nobody"));
    return;
  }
  const stop = same(want, dock.showing);
  // One that can't be reached (its page is loading, say) simply doesn't see it.
  for (const user of players) void user.query(QUERY, stop ? { stop: true } : want).catch(() => {});
  clearTimeout(dock.showingTimer);
  dock.showing = stop ? null : want;
  if (!stop) {
    dock.showingTimer = setTimeout(() => {
      dock.showing = null;
      guide(dock);
    }, LASTS);
    dock.showingTimer?.unref?.();
  }
  ui.notifications.info(t(stop ? "Stopped" : "Sent").replace("{name}", want.name));
  guide(dock);
}

/** The key: whatever the pointer is on, or the keyboard. False when that isn't something to show. */
export function showPointed(dock) {
  const root = dock?.element;
  if (!root || !dock.actor) return false;
  const at = [...root.querySelectorAll(":hover")].at(-1) ?? (root.contains(document.activeElement) ? document.activeElement : null);
  const want = thingAt(at, dock);
  if (!want) return false;
  sendShown(dock, want);
  return true;
}

/** For the info card, to GMs only: which key shows this to the players. */
export function showHint(dock, target) {
  if (!game.user?.isGM || !thingAt(target, dock)) return "";
  const binding = game.keybindings?.get(MODULE_ID, "showPlayers")?.[0];
  const key = binding && foundry.applications.sidebar?.apps?.ControlsConfig?.humanizeBinding?.(binding);
  return key ? t("Hint").replace("{key}", key) : "";
}

export function registerShown(getDock) {
  CONFIG.queries[QUERY] = async (sent) => receiveShown(getDock(), sent);
}

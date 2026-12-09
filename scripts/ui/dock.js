import { I18N, MODULE_ID } from "../constants.js";
import { setSpent } from "../domain/economy.js";
import { setting } from "../settings.js";
import { dockData, toggleList } from "../foundry/actor-data.js";
import { loadScaleTables, npcScale } from "../foundry/scale.js";
import { budgetFor, readRecord, writeRecord } from "../foundry/economy-store.js";
import {
  changeEffect, setRollToggle,
  castSpell, changeCondition, reloadWeapon, selectAmmo, setHeroPoints, setPreparedExpended, setSpellUses, setShieldHp, setVersatile, toggleExploration, toggleShield, unloadWeapon, useAuxiliary, rollDamage, rollPerception, rollSave, rollSkill, rollStrike, useBasicAction, useConsumable, useItemAction,
} from "../foundry/use.js";
import { dockHtml } from "./dock-view.js";
import { attachDetails } from "./details.js";
import { DRAGGABLE, attachHotbar } from "./hotbar.js";
import { openMenu } from "./menu.js";
import { openSearch } from "./search.js";

const REFRESH_DELAY = 60;
// The system's multipleAttackPenalty: a negative number is used as the penalty itself.
const MAP_OPTIONS = [["MapNone", 0], ["MapSecond", -5], ["MapThird", -10], ["MapAgileSecond", -4], ["MapAgileThird", -8]];
const t = (key) => game.i18n.localize(`${I18N}.Dock.${key}`);
const altIndex = (target) => (target.dataset.alt === "" || target.dataset.alt === undefined ? undefined : Number(target.dataset.alt));
const slotTarget =(target) => ({ entryId: target.dataset.entry, kind: target.dataset.kind, rank: Number(target.dataset.rank) });

/** The actor the dock follows: the first controlled token this user owns, else their assigned character. */
export function dockActor() {
  const token = canvas?.tokens?.controlled?.find((entry) => entry.actor?.isOwner && ["character", "npc"].includes(entry.actor.type));
  if (token) return token.actor;
  const character = game.user?.character;
  return character?.isOwner ? character : null;
}

export class Dock extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-dock`,
    classes: [MODULE_ID],
    tag: "section",
    window: { frame: false, positioned: false },
    actions: {
      // Not "tab": ApplicationV2 reserves that action name for its own tab groups.
      dockTab: Dock.#tab,
      collapse: Dock.#collapse,
      togglesMenu: function (_event, target) {
        this.togglesMenu(target);
      },
      rollToggle: (_event, target) => {
        const d = target.dataset;
        const on = target.closest(".docker-toggle")?.classList.contains("docker-on");
        return setRollToggle(Dock.instance?.actor, { domain: d.domain, option: d.option, itemId: d.item, value: !on });
      },
      untrained: function () {
        this.ui.untrained = !this.ui.untrained;
        void this.render();
      },
      glyph: Dock.#glyph,
      reaction: Dock.#reaction,
      perception: (event) => rollPerception(Dock.instance?.actor, event),
      save: (event, target) => rollSave(Dock.instance?.actor, target.dataset.slug, event),
      skill: (event, target) => rollSkill(Dock.instance?.actor, target.dataset.slug, event),
      strike: (event, target) => rollStrike(Dock.instance?.actor, Number(target.dataset.index), Number(target.dataset.variant), event, altIndex(target)),
      damage: (event, target) => rollDamage(Dock.instance?.actor, Number(target.dataset.index), Boolean(target.dataset.critical), event, altIndex(target)),
      auxiliary: (_event, target) => useAuxiliary(Dock.instance?.actor, Number(target.dataset.index), Number(target.dataset.aux), target.dataset.selection || null),
      versatile: (_event, target) => setVersatile(Dock.instance?.actor, Number(target.dataset.index), target.dataset.value),
      // Cycle the token's movement action through the movements this creature has.
      movement: async () => {
        const actor = Dock.instance?.actor;
        const token = canvas?.tokens?.controlled?.find((entry) => entry.actor === actor)?.document ?? actor?.getActiveTokens?.(false, true)?.[0];
        const options = (await dockData(actor, {})).movement?.options ?? [];
        if (!token || options.length < 2) return;
        const index = options.findIndex((option) => option.action === token.movementAction);
        await token.update({ movementAction: options[(index + 1) % options.length].action });
      },
      endTurn: () => game.combat?.nextTurn(),
      addCondition: Dock.#addCondition,
      search: () => openSearch(Dock.instance),
      openSheet: () => Dock.instance?.actor?.sheet?.render(true),
      shieldRaise: () => toggleShield(Dock.instance?.actor),
      exploration: (_event, target) => toggleExploration(Dock.instance?.actor, target.dataset.id),
      reload: (_event, target) => reloadWeapon(Dock.instance?.actor, Number(target.dataset.index), target.dataset.ammo),
      selectAmmo: (_event, target) => selectAmmo(Dock.instance?.actor, Number(target.dataset.index), target.dataset.ammo),
      // The loaded count only reacts to right-click (unload); a stray left-click does nothing.
      ammoLoaded: () => {},
      itemAction: (event, target) => useItemAction(Dock.instance?.actor, target.dataset.id, event),
      basicAction: (event, target) => useBasicAction(Dock.instance?.actor, target.dataset.slug, event, target.dataset.statistic),
      spell: (event, target) => castSpell(Dock.instance?.actor, target.dataset.entry, target.dataset.id, target.dataset.rank, target.dataset.slot, event),
      consumable: (_event, target) => useConsumable(Dock.instance?.actor, target.dataset.id),
      condition: (event, target) => changeCondition(Dock.instance?.actor, target.dataset.slug, !event.shiftKey),
      effect: (_event, target) => changeEffect(Dock.instance?.actor, target.dataset.id, 1),
      // Clicking the third point means "three"; clicking the last filled one takes it away.
      heroPoint: (_event, target) => {
        const actor = Dock.instance?.actor;
        const index = Number(target.dataset.index);
        const current = actor?.system?.resources?.heroPoints?.value ?? 0;
        return setHeroPoints(actor, current === index + 1 ? index : index + 1);
      },
      spellSlot: (_event, target) => {
        const index = Number(target.dataset.index);
        const current = Number(target.dataset.value);
        return setSpellUses(Dock.instance?.actor, { ...slotTarget(target), value: current === index + 1 ? index : index + 1 });
      },
    },
  };

  static instance = null;

  constructor(options = {}) {
    super(options);
    this.actor = null;
    this.ui = { tab: "strikes", collapsed: false };
    this.refreshTimer = null;
  }

  async _renderHTML() {
    if (!this.actor) return "";
    const record = readRecord(this.actor);
    const data = await dockData(this.actor, { record, budget: budgetFor(this.actor), trackActions: setting("actionTracker"), hotbar: setting("dockHotbar") && this.actor.type !== "npc" });
    if (setting("statScaleEnabled") && setting("statScaleShow") && (await loadScaleTables())) {
      data.statScale = npcScale(this.actor, data);
      for (const strike of data.strikes) strike.grade = data.statScale?.strikes?.[strike.index] ?? null;
    }
    return dockHtml(data, { ...this.ui, scale: setting("dockScale") }, t);
  }

  _replaceHTML(result, content) {
    const pane = content.querySelector(".docker-pane");
    const scroll = pane?.scrollTop ?? 0;
    content.innerHTML = result;
    for (const element of content.querySelectorAll(DRAGGABLE)) element.draggable = true;
    const next = content.querySelector(".docker-pane");
    if (next && this.lastTab === this.ui.tab) next.scrollTop = scroll;
    this.lastTab = this.ui.tab;
  }

  /** Drag the dock's top edge to make it taller or shorter; double-click the edge to go back to fitting its content. */
  attachResize() {
    const KEY = `${MODULE_ID}.dockHeight`;
    try {
      this.ui.height = Number(localStorage.getItem(KEY)) || null;
    } catch {
      this.ui.height = null;
    }
    let drag = null;
    this.element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !event.target.closest(".docker-resize")) return;
      const dock = this.element.querySelector(".docker-dock");
      if (!dock) return;
      const scale = Number(getComputedStyle(dock).getPropertyValue("--docker-scale")) || 1;
      drag = { dock, scale, y: event.clientY, h: dock.offsetHeight };
      event.preventDefault();
    });
    window.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const h = Math.max(150, Math.min(window.innerHeight * 0.85, drag.h + (drag.y - event.clientY) / drag.scale));
      drag.dock.style.height = `${Math.round(h)}px`;
      this.ui.height = h;
    });
    window.addEventListener("pointerup", () => {
      if (!drag) return;
      drag = null;
      try {
        localStorage.setItem(KEY, String(Math.round(this.ui.height)));
      } catch {
        // kept until reload
      }
    });
    this.element.addEventListener("dblclick", (event) => {
      if (!event.target.closest(".docker-resize")) return;
      this.ui.height = null;
      try {
        localStorage.removeItem(KEY);
      } catch {
        // nothing stored
      }
      void this.render();
    });
  }

  /** The sheet's checkboxes as a menu; it reopens after each tick so several can be set in a row. */
  togglesMenu(anchor) {
    const actor = this.actor;
    if (!actor) return;
    const items = toggleList(actor).flatMap((x) => {
      const key = [x.domain, x.option, x.itemId].join("|");
      if (!x.suboptions.length) return [{ value: `${key}|`, label: x.label, icon: `fa-${x.checked ? "solid fa-square-check" : "regular fa-square"}`, disabled: !x.enabled }];
      return x.suboptions.map((s) => ({ value: `${key}|${s.value}`, label: `${x.label}: ${s.label}`, icon: `fa-${x.checked && s.selected ? "solid fa-square-check" : "regular fa-square"}`, disabled: !x.enabled }));
    });
    openMenu(anchor, {
      title: t("Toggles"),
      items,
      cls: "docker-toggle-menu",
      onPick: async (value) => {
        const [domain, option, itemId, suboption] = value.split("|");
        const current = toggleList(actor).find((x) => x.domain === domain && x.option === option && x.itemId === itemId);
        const selected = current?.suboptions.find((s) => s.selected)?.value;
        // A choice turns the toggle on; picking the choice that's already on turns it off.
        const turnOn = suboption ? !(current?.checked && selected === suboption) : !current?.checked;
        await setRollToggle(actor, { domain, option, itemId, value: turnOn, suboption: suboption || null });
        setTimeout(() => {
          const fresh = this.element?.querySelector(".docker-toggles-btn");
          if (fresh) this.togglesMenu(fresh);
        }, 200);
      },
    });
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    this.attachResize();
    this.hideDetails = attachDetails(this.element, () => this.actor);
    attachHotbar(this);
    this.element.addEventListener("change", (event) => {
      if (event.target.matches?.(".docker-shield-hp")) void setShieldHp(this.actor, event.target.value);
      else if (event.target.matches?.(".docker-toggle-sub")) {
        const d = event.target.dataset;
        void setRollToggle(this.actor, { domain: d.domain, option: d.option, itemId: d.item, value: true, suboption: event.target.value });
      }
    });
    // Enter commits the shield HP without the dock grabbing other keys.
    this.element.addEventListener("keydown", (event) => {
      if (event.target.matches?.(".docker-shield-hp") && event.key === "Enter") event.target.blur();
    });
    // Right-click lowers a condition or refunds an action, the way Foundry's own HUDs use right-click.
    this.element.addEventListener("contextmenu", (event) => {
      const target = event.target.closest("[data-action]");
      if (!target || !this.actor) return;
      const kind = target.dataset.action;
      if (kind === "condition") changeCondition(this.actor, target.dataset.slug, false);
      else if (kind === "effect") void changeEffect(this.actor, target.dataset.id, -1);
      else if (kind === "basicAction" && target.dataset.attack) this.#mapMenu(target);
      else if (kind === "ammoLoaded") void unloadWeapon(this.actor, Number(target.dataset.index));
      else if (kind === "glyph") void this.#adjustSpent(-1);
      else if (kind === "reaction") void this.#setReaction(false);
      else if (kind === "spell" && target.dataset.prepared) {
        void setPreparedExpended(this.actor, {
          entryId: target.dataset.entry, rank: Number(target.dataset.group), slot: Number(target.dataset.slot), expended: !target.dataset.expended,
        });
      } else if (kind === "spellSlot") void setSpellUses(this.actor, { ...slotTarget(target), value: Number(target.dataset.value) - 1 });
      else if (kind === "heroPoint") void setHeroPoints(this.actor, (this.actor.system?.resources?.heroPoints?.value ?? 0) - 1);
      else return;
      event.preventDefault();
    });
  }

  /** Right-click an attack action: pick the multiple attack penalty to roll it with. */
  #mapMenu(target) {
    const { slug, statistic } = target.dataset;
    openMenu(target, {
      title: t("MapMenu"),
      items: MAP_OPTIONS.map(([key, map]) => ({ value: String(map), label: t(key) })),
      onPick: (value, event) => void useBasicAction(this.actor, slug, event, statistic, Number(value)),
    });
  }

  /** Replay a dock control from a hotbar slot or the search box, as if its button were clicked. */
  runAction(action, dataset = {}, event = new PointerEvent("click")) {
    const entry = this.options.actions?.[action];
    const handler = typeof entry === "function" ? entry : entry?.handler;
    if (!handler || !this.actor) return false;
    const target = document.createElement("button");
    for (const [key, value] of Object.entries(dataset ?? {})) target.dataset[key] = value;
    return handler.call(this, event, target) ?? true;
  }

  /** The + chip: pick a condition to add (or raise by one). */
  static #addCondition(_event, target) {
    const actor = this.actor;
    const types = CONFIG.PF2E?.conditionTypes ?? {};
    const items = Object.entries(types)
      .map(([slug, label]) => ({ value: slug, label: game.i18n.localize(label), img: `systems/pf2e/icons/conditions/${slug}.webp` }))
      .sort((x, y) => x.label.localeCompare(y.label));
    openMenu(target, { title: t("AddCondition"), items, cls: "docker-menu-grid", onPick: (slug) => void actor?.increaseCondition(slug) });
  }

  /** Follow a new actor, or hide when there is none. */
  follow(actor) {
    const changed = actor !== this.actor;
    this.actor = actor;
    document.body.classList.toggle("docker-hide-hotbar", Boolean(actor) && setting("dockHideHotbar"));
    if (!actor) {
      if (this.rendered) void this.close({ animate: false });
      return;
    }
    if (changed || !this.rendered) void this.render({ force: true });
    else this.scheduleRefresh();
  }

  scheduleRefresh() {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => {
      if (this.rendered && this.actor) void this.render();
    }, REFRESH_DELAY);
  }

  _onClose(options) {
    super._onClose(options);
    clearTimeout(this.refreshTimer);
    this.hideDetails?.();
  }

  static #tab(_event, target) {
    this.ui.tab = target.dataset.tab;
    this.ui.collapsed = false;
    void this.render();
  }

  static #collapse() {
    this.ui.collapsed = !this.ui.collapsed;
    void this.render();
  }

  /** Left-click a glyph to spend an action, right-click to give one back. */
  static async #glyph() {
    await this.#adjustSpent(1);
  }

  static async #reaction() {
    await this.#setReaction(true);
  }

  async #adjustSpent(delta) {
    if (!this.actor) return;
    const record = readRecord(this.actor);
    await writeRecord(this.actor, setSpent(record, record.spent + delta, budgetFor(this.actor)));
  }

  async #setReaction(used) {
    if (!this.actor) return;
    const record = readRecord(this.actor);
    if (record.reactionUsed !== used) await writeRecord(this.actor, { ...record, reactionUsed: used });
  }
}

export function registerDock() {
  const dock = new Dock();
  Dock.instance = dock;
  const refreshFor = (actor) => {
    if (!dock.actor || !actor) return;
    if (actor === dock.actor || actor.uuid === dock.actor.uuid) dock.scheduleRefresh();
  };
  const update = () => follow();
  const follow = () => dock.follow(setting("dockShow") ? dockActor() : null);

  Hooks.on("controlToken", () => setTimeout(update, 0));
  Hooks.on("updateActor", (actor) => refreshFor(actor));
  Hooks.on(`${MODULE_ID}.recordChanged`, (actor) => refreshFor(actor));
  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, (item) => refreshFor(item.parent));
  for (const hook of ["updateCombat", "deleteCombat", "createCombatant", "updateCombatant", "deleteCombatant"]) Hooks.on(hook, () => dock.scheduleRefresh());
  Hooks.on("canvasReady", update);
  Hooks.on("updateToken", (token, change) => {
    if ("movementAction" in change) refreshFor(token.actor);
  });
  follow();
  return dock;
}

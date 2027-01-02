// A small + on the dock's strikes, spells, items and actions that adds them to PF2e Combater's plan instead
// of using them now. One floating button serves them all, so the dock's own buttons keep their markup.
import { addCombaterStep, canPlanFromDock, combaterAddOptions } from "../foundry/combater.js";
import { strikeAuxiliaries, weaponBehind } from "../foundry/npc-weapons.js";
import { drawIndex } from "../foundry/use.js";
import { openMenu } from "./menu.js";
import { tipHtml } from "./dock-view.js";

const PLANNABLE = [
  ".docker-pane .docker-strike .docker-variants",
  ".docker-pane [data-action=\"auxiliary\"]",
  ".docker-pane .docker-card[data-detail]",
  ".docker-pane .docker-chip[data-detail]",
  ".docker-slots .docker-hb[data-detail]",
].join(",");
const WEAPON_STEPS = { draw: "draw", "pick-up": "pick-up", sheathe: "sheathe", drop: "release" };

/** "thrown" or "melee" for another way to use a weapon, null for its usual one. */
function altUsage(strike, alt) {
  const usage = alt === undefined || alt === "" ? null : [...(strike.altUsages ?? [])][Number(alt)];
  if (!usage) return null;
  return usage.item?.isRanged ? "thrown" : "melee";
}

/** The Combater button key of a dock control: { kind, itemId, slug, altUsage, rank }, or null. */
export function planKey(element, actor) {
  const strikes = actor?.system?.actions ?? [];
  if (element.matches(".docker-variants")) {
    const button = element.querySelector("button");
    const strike = strikes[Number(button?.dataset.index)];
    if (!strike?.item?.id) return null;
    return { kind: "strike", itemId: strike.item.id, slug: strike.slug, altUsage: altUsage(strike, button.dataset.alt) };
  }
  if (element.dataset.action === "auxiliary") {
    const strike = strikes[Number(element.dataset.index)];
    const slug = WEAPON_STEPS[strikeAuxiliaries(strike)[Number(element.dataset.aux)]?.annotation];
    return slug && strike.item?.id ? { kind: "weapon", itemId: weaponBehind(strike.item)?.id ?? strike.item.id, slug } : null;
  }
  // The Inventory tab is for handling gear; what can be used in a turn is planned from the bar.
  if (element.closest?.(".docker-item")) return null;
  const [kind, id] = String(element.dataset.detail ?? "").split(":");
  if (kind === "cast" && id) return { kind: "item", itemId: id, rank: null };
  if (kind === "item" && id) return { kind, itemId: id, rank: Number(element.dataset.group) || null };
  // A bar slot: its strike, or drawing the weapon or picking it up while it isn't in hand.
  if (kind === "strike" && element.dataset.does === "strikeAny") {
    const strike = strikes[Number(id)];
    if (!strike?.item?.id) return null;
    const ready = strikeAuxiliaries(strike)[drawIndex(strike)]?.annotation;
    return ["draw", "pick-up"].includes(ready) ? { kind: "weapon", itemId: weaponBehind(strike.item)?.id ?? strike.item.id, slug: ready } : { kind: "strike", itemId: strike.item.id, slug: strike.slug, altUsage: altUsage(strike, element.dataset.alt) };
  }
  return kind === "action" && id ? { kind, slug: id } : null;
}

/** Wire the + onto the dock. Returns a function that puts it away. */
export function attachPlanAdd(root, { actor, combatant, t }) {
  const plus = document.createElement("button");
  plus.type = "button";
  plus.className = "docker-plan-add";
  plus.innerHTML = `<i class="fa-solid fa-plus"></i>`;
  plus.dataset.tooltip = tipHtml(t("Plan.AddHint"));
  plus.setAttribute("aria-label", t("Plan.AddHint"));
  let current = null;
  let timer = null;

  const hide = () => {
    clearTimeout(timer);
    current = null;
    plus.remove();
  };
  const hideSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(hide, 200);
  };

  root.addEventListener("pointerover", (event) => {
    const target = event.target.closest?.(PLANNABLE);
    if (!target) return current && hideSoon();
    clearTimeout(timer);
    if (target === current?.target) return undefined;
    const key = planKey(target, actor());
    if (!key || !canPlanFromDock(combatant())) return hide();
    current = { target, key };
    document.body.append(plus);
    const rect = target.getBoundingClientRect();
    plus.style.left = `${Math.round(rect.right - 9)}px`;
    plus.style.top = `${Math.round(rect.bottom - 9)}px`;
    return undefined;
  });
  root.addEventListener("pointerleave", hideSoon);
  root.addEventListener("wheel", hide, { passive: true });
  root.addEventListener("dragstart", hide);
  plus.addEventListener("pointerenter", () => clearTimeout(timer));
  plus.addEventListener("pointerleave", hideSoon);
  plus.addEventListener("click", async (event) => {
    event.stopPropagation();
    if (!current) return;
    const { key } = current;
    const who = combatant();
    const place = plus.getBoundingClientRect();
    const options = await combaterAddOptions(who, key);
    if (!options.length) return void ui.notifications.info(t("Plan.CantAdd"));
    if (options.length === 1) return void addCombaterStep(who, options[0].id);
    hide();
    openMenu({ getBoundingClientRect: () => place }, {
      title: t("Plan.Add"),
      items: options.map((o) => ({ value: o.id, label: `${o.label} ${"◆".repeat(o.cost)}`, hint: o.hint, disabled: o.disabled })),
      onPick: (id) => void addCombaterStep(who, id),
    });
  });

  return hide;
}

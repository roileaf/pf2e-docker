// Click the HP number in the dock: type an amount, Enter deals damage, Shift+Enter heals. With a damage
// type the system applies immunities, weaknesses and resistances. It applies to every selected token
// when the dock's own token is among them, otherwise to the dock's creature alone.
import { I18N } from "../constants.js";
import { applyHp } from "../foundry/gm.js";
import { esc } from "./dock-view.js";

const t = (key) => game.i18n.localize(`${I18N}.Hp.${key}`);
const COMMON_TYPES = ["bludgeoning", "piercing", "slashing", "fire", "cold", "electricity", "acid", "sonic", "poison", "mental", "spirit", "vitality", "void", "force", "bleed"];

/** Tokens the change goes to. */
export function hpTargets(actor) {
  const controlled = canvas.tokens?.controlled ?? [];
  if (controlled.some((token) => token.actor === actor)) return controlled.filter((token) => token.actor?.isOwner);
  const own = actor?.getActiveTokens?.()?.[0];
  return own ? [own] : [];
}

let open = null;

export function openHpPopover(anchor, actor) {
  open?.();
  const targets = hpTargets(actor);
  if (!targets.length) return;
  const types = COMMON_TYPES.filter((type) => CONFIG.PF2E?.damageTypes?.[type]);
  const box = document.createElement("div");
  box.className = "docker-hp-pop";
  box.innerHTML = `<header>${esc(targets.length > 1 ? game.i18n.format(`${I18N}.Hp.Many`, { count: targets.length }) : targets[0].name)}</header>
    <div class="docker-hp-row"><input type="number" min="0" placeholder="${esc(t("Amount"))}">
      <select><option value="">${esc(t("Untyped"))}</option>${types.map((type) => `<option value="${type}">${esc(game.i18n.localize(CONFIG.PF2E.damageTypes[type]))}</option>`).join("")}</select></div>
    <div class="docker-hp-row"><button type="button" data-hp="damage"><i class="fa-solid fa-burst"></i> ${esc(t("Damage"))}</button><button type="button" data-hp="heal"><i class="fa-solid fa-heart"></i> ${esc(t("Heal"))}</button></div>
    <footer>${esc(t("Hint"))}</footer>`;
  document.body.append(box);
  const rect = anchor.getBoundingClientRect();
  const size = box.getBoundingClientRect();
  box.style.left = `${Math.max(8, Math.min(window.innerWidth - size.width - 8, rect.left))}px`;
  box.style.top = `${Math.max(8, rect.top - size.height - 6)}px`;

  const input = box.querySelector("input");
  const select = box.querySelector("select");
  const controller = new AbortController();
  const close = () => {
    box.remove();
    controller.abort();
    open = null;
  };
  const apply = async (heal) => {
    const amount = Math.abs(Math.trunc(Number(input.value)));
    if (!amount) return;
    close();
    await applyHp(targets, heal ? -amount : amount, heal ? "" : select.value);
  };
  box.addEventListener("click", (event) => {
    const button = event.target.closest("[data-hp]");
    if (button) void apply(button.dataset.hp === "heal");
  }, { signal: controller.signal });
  box.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") close();
    else if (event.key === "Enter") void apply(event.shiftKey);
  }, { signal: controller.signal });
  document.addEventListener("pointerdown", (event) => {
    if (!box.contains(event.target)) close();
  }, { capture: true, signal: controller.signal });
  open = close;
  input.focus();
}

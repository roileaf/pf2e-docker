// Click the HP number in the dock and type: 12 is damage, +12 (or Shift+Enter) heals, =40 sets. With a damage
// type the system applies immunities, weaknesses and resistances. It applies to every selected token
// when the dock's own token is among them, otherwise to the dock's creature alone.
import { I18N } from "../constants.js";
import { applyHp, setHp } from "../foundry/gm.js";
import { esc } from "./dock-view.js";
import { closedByPress, pressedAgain } from "./menu.js";

const t = (key) => game.i18n.localize(`${I18N}.Hp.${key}`);
const COMMON_TYPES = ["bludgeoning", "piercing", "slashing", "fire", "cold", "electricity", "acid", "sonic", "poison", "mental", "spirit", "vitality", "void", "force", "bleed"];

/** "-12" → damage, "+12" → heal, "=40" → set, "12" → `plain`; null for anything else. */
export function parseHp(text, plain = "damage") {
  const match = /^([-−+=]?)\s*(\d+)$/.exec(String(text).trim());
  if (!match) return null;
  const amount = Number(match[2]);
  const kind = { "+": "heal", "=": "set", "": plain }[match[1]] ?? "damage";
  return amount || kind === "set" ? { kind, amount } : null;
}

/** Tokens the change goes to; the creature by itself when it has none on this scene. */
export function hpTargets(actor) {
  const controlled = canvas.tokens?.controlled ?? [];
  if (controlled.some((token) => token.actor === actor)) return controlled.filter((token) => token.actor?.isOwner);
  const own = actor?.getActiveTokens?.()?.[0];
  return own ? [own] : actor ? [{ actor, name: actor.name }] : [];
}

/** Damage and Heal, or only the one that is wanted. */
export const hpButtons = (kind = null) => [["damage", "burst", "Damage"], ["heal", "heart", "Heal"]].filter(([id]) => !kind || id === kind)
  .map(([id, icon, key]) => `<button type="button" data-hp="${id}"><i class="fa-solid fa-${icon}"></i> ${esc(t(key))}</button>`).join("");

let open = null;

/**
 * `targets`: whom it goes to, when not the dock's creature and those selected with it. `kind`: "damage" or "heal" when
 * the button that opened it said which already; it then offers only that.
 */
export function openHpPopover(anchor, actor, { targets = hpTargets(actor), kind = null } = {}) {
  if (pressedAgain(anchor, "hp")) return;
  open?.();
  if (!targets.length) return;
  // Without a token there is nothing to check a damage type against.
  const types = kind === "heal" || targets.some((token) => !token.document) ? [] : COMMON_TYPES.filter((type) => CONFIG.PF2E?.damageTypes?.[type]);
  const box = document.createElement("div");
  box.className = "docker-hp-pop";
  box.innerHTML = `<header>${esc(targets.length > 1 ? game.i18n.format(`${I18N}.Hp.Many`, { count: targets.length }) : targets[0].name)}</header>
    <div class="docker-hp-row"><input type="text" inputmode="numeric" placeholder="${esc(t("Amount"))}" aria-label="${esc(t("Amount"))}">
      <select aria-label="${esc(t("Type"))}"${types.length ? "" : " hidden"}><option value="">${esc(t("Untyped"))}</option>${types.map((type) => `<option value="${type}">${esc(game.i18n.localize(CONFIG.PF2E.damageTypes[type]))}</option>`).join("")}</select></div>
    <div class="docker-hp-row">${hpButtons(kind)}</div>
    <footer>${esc(t({ damage: "HintDamage", heal: "HintHeal" }[kind] ?? "Hint"))}</footer>`;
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
  /** `button`: the button pressed, which wins over the sign typed. */
  const apply = async (button = null) => {
    const typed = parseHp(input.value, kind ?? "damage");
    if (!typed) {
      input.setAttribute("aria-invalid", "true");
      input.select();
      return;
    }
    const type = select.value;
    close();
    if (typed.kind === "set") return void (await setHp(targets, typed.amount));
    const heal = (button ?? typed.kind) === "heal";
    await applyHp(targets, heal ? -typed.amount : typed.amount, heal ? "" : type);
  };
  input.addEventListener("input", () => input.removeAttribute("aria-invalid"), { signal: controller.signal });
  box.addEventListener("click", (event) => {
    const button = event.target.closest("[data-hp]");
    if (button) void apply(button.dataset.hp);
  }, { signal: controller.signal });
  box.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") close();
    else if (event.key === "Enter" && event.target.tagName !== "BUTTON") void apply(event.shiftKey ? "heal" : null);
  }, { signal: controller.signal });
  document.addEventListener("pointerdown", (event) => {
    if (box.contains(event.target)) return;
    closedByPress(event, anchor, "hp");
    close();
  }, { capture: true, signal: controller.signal });
  open = close;
  input.focus();
}

// Right-click on a planned step: everything PF2e Combater offers for it. Where it recommends several spots (an area, the
// end of a Stride), arrows step through them while the menu stays open and the map shows each.
import { combaterPlanDetails, useCombaterStepTool } from "../foundry/combater.js";
import { esc } from "./dock-view.js";
import { itemHtml, openMenu } from "./menu.js";

const cycles = (tool) => tool?.choices?.total > 1;

export function stepMenuHtml(tools, t) {
  return tools.map((tool) => {
    const key = `Plan.Tool.${tool.id}`;
    const name = globalThis.game?.i18n?.has?.(`PF2E_DOCKER.Dock.${key}`) === false ? tool.tooltip : t(key);
    const item = { value: tool.id, icon: `fa-solid ${tool.icon}`, label: tool.text ? `${name}: ${tool.text}` : name, hint: tool.tooltip, disabled: tool.disabled, cls: tool.needed ? "docker-needs" : "" };
    if (!cycles(tool)) return itemHtml(item);
    const arrow = (way, text, icon) => `<button type="button" data-value="${way}:${esc(tool.id)}" aria-label="${esc(t(text))}"><i class="fa-solid fa-${icon}"></i></button>`;
    // What it catches stands under the name: a hint would lie over the menu, and wouldn't change with the spot.
    return `<div class="docker-menu-spots">${arrow("back", "Plan.Back", "chevron-left")}${itemHtml({ ...item, hint: "", note: tool.choices.detail })}${arrow("next", "Plan.Forward", "chevron-right")}</div>`;
  }).join("");
}

/** What a pick in the menu means: the tool, whether it goes back, and whether the menu stays open. */
export function stepPick(value, tools) {
  const [, way, id] = /^(?:(back|next):)?(.*)$/.exec(value);
  return { id, back: way === "back", stays: Boolean(way) || cycles(tools.find((tool) => tool.id === id)) };
}

const LINKS = (combatant) => ({
  details: () => combaterPlanDetails(combatant),
  use: (id, tool, event) => useCombaterStepTool(combatant, id, tool, event),
  open: openMenu,
});

/** `dock.hold(id)` keeps a step on the map, whatever the pointer is over; without an id it lets go. */
export async function openStepMenu(dock, anchor, id, t, links = LINKS(dock.combatant)) {
  const step = (dock.planDetails ??= await links.details())?.steps?.[id];
  if (!step?.tools.length) return;
  let { tools } = step;
  let open = true;
  const opened = links.open(typeof anchor === "function" ? anchor() : anchor, {
    title: step.title,
    body: () => stepMenuHtml(tools, t),
    stays: (value) => stepPick(value, tools).stays,
    onClose: () => {
      open = false;
      dock.hold(null);
    },
    onPick: async (value, event) => {
      const pick = stepPick(value, tools);
      if (!pick.stays) return void links.use(id, pick.id, event);
      await links.use(id, pick.id, { shiftKey: pick.back });
      const details = await links.details();
      // Closed meanwhile: the map is no longer this menu's.
      if (!open) return;
      dock.planDetails = details;
      tools = dock.planDetails?.steps?.[id]?.tools ?? tools;
      dock.hold(id);
    },
  });
  if (opened) dock.hold(id);
}

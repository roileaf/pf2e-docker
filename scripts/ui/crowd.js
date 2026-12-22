// The dock with several creatures selected: their faces, and buttons that act on all of them. What each does by itself
// (strikes, spells) stays on its own dock, one click on its face away.
import { commonConditions, sharedConditions } from "../domain/crowd.js";
import { conditionList } from "../foundry/actor-data.js";
import { crowdAdjust, crowdCondition, crowdDead, crowdHide, crowdInitiative, crowdLabels, crowdSide, crowdTokens } from "../foundry/crowd.js";
import { ringOf } from "../foundry/creature.js";
import { checkChoices, rollPartyCheck } from "../foundry/gm.js";
import { addTimedCondition } from "../foundry/use.js";
import { DEAD } from "./condition-menu.js";
import { ADJUST_ICONS, SIDE_ICONS, esc, face, shellHtml, stillImage, tip, tipName } from "./dock-view.js";
import { openHpPopover } from "./hp-popover.js";
import { openMenu } from "./menu.js";

// In the order of the GM's strip.
const CHECKS = ["perception", "stealth"];
const SAVES = ["fortitude", "reflex", "will"];
const icon = (name) => `<i class="fa-solid fa-${name}"></i>`;

function memberHtml(member, t) {
  const h = member.health;
  const badge = member.adjustment === "normal" ? "" : `<em class="docker-crowd-badge">${esc(t(`Adjust.${member.adjustment}`))}</em>`;
  const marks = `${member.hidden ? icon("eye-slash") : ""}${member.dead ? icon("skull") : ""}`;
  return `<button type="button" class="docker-crowd-one${member.dead ? " docker-crowd-dead" : ""}" data-action="crowdShow" data-token="${esc(member.id)}" ${tip(`${member.name}${member.number ? ` ${member.number}` : ""}\n${t("Crowd.FaceHint")}`)} data-tooltip-direction="UP"><span class="docker-crowd-face">${face(stillImage(member.img, member.fallback), ringOf(h))}${badge}${marks ? `<span class="docker-crowd-marks">${marks}</span>` : ""}</span><small><span>${esc(member.name)}</span>${member.number ? `<b>${member.number}</b>` : ""}</small>${h ? `<b class="docker-tone-text-${h.tone}">${h.value}/${h.max}${h.temp ? ` <span class="docker-temp">+${h.temp}</span>` : ""}</b>` : ""}</button>`;
}

/** A switch with only its icon, like the dock's own beside a creature's hit points. */
const tool = (action, name, hint, { cls = "", attrs = "", note = "" } = {}) => `<button type="button" class="docker-tool ${cls}" data-action="${action}" ${attrs} ${tipName(hint)}>${icon(name)}${note ? `<small>${note}</small>` : ""}</button>`;

/** The dock's own step-through switches, for all of them: what most are, and how many while they differ. */
function stepButton(action, key, icons, step, t) {
  if (!step) return "";
  const { now, counts, mixed, next, back } = step;
  const name = (value) => t(`${key}.${value}`);
  const hint = mixed
    ? `${counts.map(([value, count]) => `${name(value)} ${count}`).join(" · ")}\n${t("Crowd.Even").replace("{name}", name(now))}`
    : `${name(now)} · ${t("CycleClick")} ${name(next)}\n${t("CycleBack")}`;
  const total = counts.reduce((sum, [, count]) => sum + count, 0);
  return tool(action, icons[now], hint, { cls: `docker-${key.toLowerCase()}-${now}`, attrs: `data-next="${next}" data-back="${back}"`, note: mixed ? `${counts[0][1]}/${total}` : "" });
}

/** A condition as the dock shows it: its icon and value, and how many have it when not everyone does. */
function conditionHtml(c, total, t) {
  const value = c.low === null ? "" : c.low === c.high ? c.low : `${c.low}–${c.high}`;
  const hint = c.slug === "persistent-damage" ? "Crowd.PersistentHint" : c.valued ? "Crowd.ValuedHint" : "Crowd.ConditionHint";
  const has = t("Crowd.Have").replace("{count}", c.count).replace("{total}", total);
  return `<a class="docker-cond" data-action="crowdCondition" data-slug="${esc(c.slug)}" data-detail="condition:${esc(c.slug)}" data-hint="${esc(`${has}\n${t(hint)}`)}"><img src="${esc(c.img)}" alt="${esc(c.label)}">${value ? `<b class="docker-cond-val">${value}</b>` : ""}${c.all ? "" : `<b class="docker-crowd-some">${c.count}/${total}</b>`}</a>`;
}

/** The whole dock for a crowd. `data.crowd` is crowdData's; the rest is what the empty dock has too. */
export function crowdDockHtml(data, ui, t = (key) => key) {
  const { crowd } = data;
  const total = crowd.members.length;
  const button = (action, name, label, { hp = "", hint = "", disabled = false } = {}) => `<button type="button" class="docker-crowd-do" data-action="${action}"${hp ? ` data-hp="${hp}"` : ""} ${hint ? tip(hint) : ""}${disabled ? " disabled" : ""}>${icon(name)}${esc(label)}</button>`;
  const deeds = [
    // Red and green, as in the popup they open.
    crowd.damage ? button("crowdDamage", "burst", t("Crowd.Damage"), { hp: "damage" }) + button("crowdHeal", "heart", t("Crowd.Heal"), { hp: "heal" }) : "",
    button("crowdInitiative", "dice-d20", t("Rail.Initiative"), { hint: t(crowd.initiative ? "Crowd.InitiativeHint" : "Crowd.InitiativeDone"), disabled: !crowd.initiative }),
  ].join("");
  // The eye and the skull as on a creature's card: they show how it is now.
  const tools = [
    crowd.gm ? tool("crowdHide", crowd.allHidden ? "eye-slash" : "eye", t(crowd.allHidden ? "Crowd.Show" : "Crowd.Hide"), { attrs: `aria-pressed="${crowd.allHidden}"` }) : "",
    crowd.gm ? tool("crowdDead", "skull", t(crowd.allDead ? "Crowd.NotDead" : "Crowd.Dead"), { attrs: `aria-pressed="${crowd.allDead}"` }) : "",
    stepButton("crowdSide", "Side", SIDE_ICONS, crowd.side, t),
    stepButton("crowdAdjust", "Adjust", ADJUST_ICONS, crowd.adjust, t),
  ].join("");
  const check = (slug) => `<button type="button" class="docker-crowd-do" data-action="crowdRoll" data-slug="${slug}">${esc(t(`Crowd.Check.${slug}`))}</button>`;
  const checks = `${CHECKS.map(check).join("")}<button type="button" class="docker-crowd-do" data-action="crowdRollMore" ${tipName(t("Crowd.MoreHint"))}>${icon("ellipsis")}</button>${SAVES.map(check).join("")}`;
  const rows = `<div class="docker-crowd-row docker-crowd-who"><b>${esc(t("Crowd.Selected").replace("{count}", total))}</b><span class="docker-crowd-names">${esc(crowd.names)}</span><div class="docker-conds" role="group" aria-label="${esc(t("EffectsRow"))}">${crowd.conditions.map((c) => conditionHtml(c, total, t)).join("")}<a class="docker-cond docker-cond-add" data-action="crowdConditions" ${tipName(t("AddCondition"))}>${icon("plus")}</a></div></div>
    <div class="docker-crowd-row docker-crowd-faces">${crowd.members.map((member) => memberHtml(member, t)).join("")}</div>
    <div class="docker-crowd-row">${deeds}${tools ? `<div class="docker-tools">${tools}</div>` : ""}</div>
    <div class="docker-crowd-row"><span class="docker-crowd-label" ${tip(t(crowd.gm ? "Crowd.RollSecretHint" : "Crowd.RollHint"))}>${esc(t("Crowd.Roll"))}</span>${checks}<input type="number" class="docker-pc-dc docker-crowd-dc" min="0" max="60" placeholder="${esc(t("Crowd.DC"))}" aria-label="${esc(t("Crowd.DCHint"))}" value="${esc(ui.crowdDc ?? "")}"><button type="button" class="docker-crowd-do" data-action="dcByLevel" ${tipName(t("Crowd.LevelDC"))}>${esc(t("Crowd.LevelShort"))}</button></div>`;
  return shellHtml(data, ui, `<div class="docker-dock docker-m-explore docker-crowd">${rows}</div>`, t);
}

const roll = (dock, slug) => {
  const tokens = crowdTokens();
  return rollPartyCheck(tokens.map((token) => token.actor), slug, { dc: Number(dock.ui.crowdDc) || null, names: crowdLabels(tokens), secret: Boolean(game.user.isGM) });
};

/** The hit point popup for everyone, for `kind`: "damage" or "heal". */
function hitPoints(anchor, kind) {
  const targets = crowdTokens();
  if (targets.length) openHpPopover(anchor, targets[0].actor, { targets, kind });
}

/** Click or right-click on a condition the crowd shares. */
function conditionClick(slug, up) {
  if (up && slug === "persistent-damage") return undefined;
  const tokens = crowdTokens();
  const shared = sharedConditions(tokens.map((token) => conditionList(token.actor))).find((c) => c.slug === slug);
  // A value goes up where it is; any other condition is given to the rest.
  return shared && crowdCondition(tokens, slug, up, { having: shared.valued });
}

/** The dock's actions for a crowd; `this` is the dock. The tokens are read again: the selection may have changed. */
export const crowdActions = {
  crowdShow: function (event, target) {
    const token = crowdTokens().find((entry) => entry.id === target.dataset.token);
    if (!token) return;
    if (event.shiftKey) token.release();
    else this.single(token.actor);
  },
  crowdBack: function () {
    this.single(null);
  },
  crowdDamage: (_event, target) => hitPoints(target, "damage"),
  crowdHeal: (_event, target) => hitPoints(target, "heal"),
  crowdConditions: function (_event, target) {
    const everyone = () => crowdTokens();
    this.conditionsMenu(target, {
      rows: () => {
        const tokens = everyone();
        const allDead = tokens.length > 0 && tokens.every((token) => token.actor.statuses?.has?.("dead"));
        const current = commonConditions(sharedConditions(tokens.map((token) => conditionList(token.actor))));
        // The system asks for persistent damage in a window for each creature: not for a crowd.
        return this.conditionRows(current, allDead).filter((row) => row.slug !== "persistent-damage" && (row.slug !== DEAD || game.user.isGM));
      },
      change: (slug, up) => (slug === DEAD ? crowdDead(everyone(), up) : crowdCondition(everyone(), slug, up)),
      timed: async (slug, duration, label) => {
        for (const { actor } of everyone()) await addTimedCondition(actor, slug, duration, label);
      },
    });
  },
  crowdCondition: (event, target) => conditionClick(target.dataset.slug, !event.shiftKey),
  crowdInitiative: () => crowdInitiative(crowdTokens()),
  crowdHide: () => crowdHide(crowdTokens()),
  crowdDead: () => {
    const tokens = crowdTokens();
    return crowdDead(tokens, !tokens.every((token) => token.actor.statuses?.has?.("dead")));
  },
  crowdSide: (event, target) => crowdSide(crowdTokens(), event.shiftKey ? target.dataset.back : target.dataset.next),
  crowdAdjust: (event, target) => crowdAdjust(crowdTokens(), event.shiftKey ? target.dataset.back : target.dataset.next),
  crowdRoll: function (_event, target) {
    return roll(this, target.dataset.slug);
  },
  crowdRollMore: function (_event, target) {
    openMenu(target, {
      title: target.getAttribute("aria-label"),
      items: checkChoices(crowdTokens().map((token) => token.actor)),
      cls: "docker-menu-grid",
      onPick: (slug) => void roll(this, slug),
    });
  },
};

/** Listeners a click action can't have: right-click lowers a condition or opens a creature's card; the DC is kept. */
export function attachCrowd(dock, openCard) {
  dock.element.addEventListener("contextmenu", (event) => {
    const target = event.target.closest?.('[data-action="crowdCondition"], [data-action="crowdShow"]');
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    if (target.dataset.slug) void conditionClick(target.dataset.slug, false);
    else {
      const token = crowdTokens().find((entry) => entry.id === target.dataset.token);
      if (token) openCard({ token, actor: token.actor }, target);
    }
  });
  // Kept through redraws, so one DC serves several rolls.
  dock.element.addEventListener("input", (event) => {
    if (event.target.matches?.(".docker-crowd-dc")) dock.ui.crowdDc = event.target.value;
  });
}

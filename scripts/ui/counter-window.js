// Counterspell, step by step: the GM says which spell, its rank and DC; the player picks what to spend and rolls. The
// roll's card says whether it was countered. The check and what can be spent are in foundry/counter.js.
import { I18N } from "../constants.js";
import { counterDefault, counterNumbers, counterSlots } from "../domain/counter.js";
import { askGm, canCounter, counterEntries, counterFeats, counterModifier, recentSpells, rollCounter, spendMythicPoint } from "../foundry/counter.js";
import { signed } from "../foundry/actor-data.js";
import { esc } from "./dock-view.js";
import { openWindow } from "./hero-windows.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Counter.${key}`, data) : game.i18n.localize(`${I18N}.Counter.${key}`));
const icon = (name) => `<i class="fa-solid fa-${name}"></i>`;
const label = (text) => `<div class="docker-ha-bar"><span class="docker-ha-label">${esc(text)}</span></div>`;
const cancel = (text) => `<span class="docker-ha-grow"></span><button type="button" data-hc="close">${esc(text)}</button>`;

/** The GM's window: what is countered. `request`: { actor, name, looser, plain }; `plain`: no slots are spent, so it
 * may be an effect of any rank. Resolves to { spell, any }, or null when declined. */
export async function askWhichSpell(request) {
  const actor = await fromUuid(request.actor);
  const recent = recentSpells(actor);
  const other = { slug: "", name: say("ASpell"), rank: null, dc: null, worse: false };
  const state = { pick: recent.length ? 0 : -1, any: false, rank: "", dc: "" };
  const spell = () => recent[state.pick] ?? other;
  const fill = () => Object.assign(state, { rank: String(spell().rank ?? ""), dc: String(spell().dc ?? "") });
  const range = request.plain ? { min: 0, max: 13 } : { min: 1, max: 10 };
  const numbers = () => counterNumbers(state.rank, state.dc, range);
  fill();
  return new Promise((resolve) => {
    let answer = null;
    const win = openWindow(`counter-ask-${request.actor}`, {
      title: say(request.plain ? "AskPlain" : "AskTitle", { name: request.name }),
      cls: "docker-counter-window",
      // It comes up unasked: the GM keeps the map, and whatever they were typing.
      aside: true,
      draw: () => ({
        body: `${label(say(request.plain ? "WhichTrigger" : "WhichSpell"))}
          <div class="dmw-conds">${recent.map((s, i) => `<button type="button" class="dmw-cond${i === state.pick ? " docker-on" : ""}" data-hc="pick" data-pick="${i}"><img src="${esc(s.img)}" alt=""><span>${esc(s.name)}<small>${esc(s.caster)}</small></span></button>`).join("")}<button type="button" class="dmw-cond${state.pick < 0 ? " docker-on" : ""}" data-hc="pick" data-pick="-1">${icon("question")}<span>${esc(say(request.plain ? "OtherPlain" : "Other"))}</span></button></div>
          <div class="docker-counter-numbers"><label>${esc(say("Rank"))}<input type="number" name="rank" min="${range.min}" max="${range.max}" value="${esc(state.rank)}"></label><label>${esc(say("Dc"))}<input type="number" name="dc" min="1" value="${esc(state.dc)}"></label></div>
          ${spell().worse ? `<p class="docker-ha-note">${esc(say("Worse"))}</p>` : ""}
          ${request.plain ? "" : state.pick < 0 ? `<p class="docker-counter-hint">${esc(say("OtherHint"))}</p>` : `<div class="dmw-conds"><button type="button" class="dmw-cond${state.any ? " docker-on" : ""}" data-hc="any" aria-pressed="${state.any}">${icon("lock-open")}<span>${esc(say("AnySlot"))}<small>${esc(request.looser?.length ? say("Looser", { feats: request.looser.join(", ") }) : say("AnySlotHint"))}</small></span></button></div>
          <p class="docker-counter-hint">${esc(say("TheySee", { name: spell().name }))}</p>`}`,
        foot: `${cancel(say("Decline"))}<button type="button" class="docker-hc-go" data-hc="go"${numbers() ? "" : " disabled"}>${icon("check")}${esc(say("Allow"))}</button>`,
      }),
      onOpen: ({ box }, signal) => box.addEventListener("input", (event) => {
        state[event.target.name] = event.target.value;
        box.querySelector('[data-hc="go"]').disabled = !numbers();
      }, { signal }),
      onClick: (button) => {
        if (button.dataset.hc === "go") {
          const { slug, worse } = spell();
          const name = request.plain && state.pick < 0 ? say("TheEffect") : spell().name;
          answer = { spell: { slug, name, worse, ...numbers() }, any: state.any || state.pick < 0 };
          return win.close();
        }
        if (button.dataset.hc === "any") state.any = !state.any;
        else {
          state.pick = Number(button.dataset.pick);
          fill();
        }
        win.redraw();
      },
      onClose: () => resolve(answer),
    });
  });
}

/** The player's window: what to spend. Resolves to { slot, mythic, event }, or null when closed. */
function pickSlot(actor, entries, feats, { spell, any }) {
  const state = { mythic: feats.mythic && (feats.mythicOnly || feats.slug === "mythic-counterspell"), key: null };
  const slots = () => counterSlots(entries, spell, { any, atLeast: state.mythic || feats.masters });
  const slot = () => slots().find((s) => s.key === state.key) ?? counterDefault(slots(), spell.rank);
  return new Promise((resolve) => {
    let answer = null;
    const win = openWindow("counter-pick", {
      title: say("PickTitle", { name: spell.name }),
      cls: "docker-counter-window",
      draw: () => {
        const all = slots();
        const chosen = slot();
        const several = new Set(all.map((s) => s.entryId)).size > 1;
        const rows = all.map((s) => {
          const about = [s.name ? "" : say("Left", { n: s.left }), several ? s.entry : ""].filter(Boolean).join(" · ");
          return `<button type="button" class="dmw-cond${s.key === chosen?.key ? " docker-on" : ""}" data-hc="slot" data-key="${esc(s.key)}">${s.img ? `<img src="${esc(s.img)}" alt="">` : ""}<span>${esc(s.name ?? say("RankN", { rank: s.rank }))}${about ? `<small>${esc(about)}</small>` : ""}</span>${s.name ? `<b>${s.rank}</b>` : ""}</button>`;
        }).join("");
        const why = any ? "" : state.mythic || feats.masters ? say("OnlyAtLeast") : say("OnlySame", { name: spell.name });
        return {
          body: `${label(say("Spend"))}
            ${rows ? `<div class="dmw-conds">${rows}</div>${why ? `<p class="docker-counter-hint">${esc(why)}</p>` : ""}` : `<p class="docker-ha-note">${esc(say(state.mythic || feats.masters ? "NothingAtLeast" : "NothingSame", { name: spell.name }))}</p>`}
            ${feats.mythic ? `<div class="dmw-conds"><button type="button" class="dmw-cond${state.mythic ? " docker-on" : ""}" data-hc="mythic" aria-pressed="${state.mythic}"${feats.mythicOnly ? " disabled" : ""}>${icon("sparkles")}<span>${esc(say("Mythic"))}<small>${esc(say("MythicHint"))}</small></span></button></div>` : ""}`,
          foot: `${cancel(say("Cancel"))}<button type="button" class="docker-hc-go" data-hc="go"${chosen ? "" : " disabled"}>${icon("dice-d20")}${esc(say("Go"))} ${chosen ? esc(signed(counterModifier(actor, chosen.entryId, state.mythic) ?? 0)) : ""}</button>`,
        };
      },
      onClick: (button, event) => {
        if (button.dataset.hc === "go") {
          answer = { slot: slot(), mythic: state.mythic, event };
          return win.close();
        }
        if (button.dataset.hc === "mythic") state.mythic = !state.mythic;
        else state.key = button.dataset.key;
        win.redraw();
      },
      onClose: () => resolve(answer),
    });
  });
}

// Who is waiting for the GM: a second click doesn't ask again.
const waiting = new Set();

/**
 * Counterspell from the dock. False when this creature has no slots to spend: the feat is then used as any other.
 * `run(fn)`: wraps it, so the dock can take the reaction; `spend(slot)`: marks the slot used.
 */
export function openCounter(actor, item, { run = (fn) => fn(), spend }) {
  if (!canCounter(actor)) return false;
  const feats = counterFeats(actor, item);
  if (feats.slug === "mythic-counterspell" && !feats.mythic) {
    ui.notifications.warn(say("NoPoint", { name: actor.name }));
    return true;
  }
  if (waiting.has(actor.uuid)) return true;
  void counter(actor, feats, run, spend);
  return true;
}

async function counter(actor, feats, run, spend) {
  waiting.add(actor.uuid);
  let asked;
  // Stays until the GM has answered.
  const notice = !game.user.isGM && game.users.activeGM ? ui.notifications.info(say("Waiting"), { permanent: true }) : null;
  try {
    asked = await askGm({ actor: actor.uuid, name: actor.name, looser: feats.looser }, askWhichSpell);
  } finally {
    waiting.delete(actor.uuid);
    if (notice) ui.notifications.remove(notice);
  }
  if (asked === undefined) return void ui.notifications.warn(say("NoGM"));
  if (!asked) {
    if (!game.user.isGM) ui.notifications.info(say("Declined"));
    return;
  }
  const picked = await pickSlot(actor, await counterEntries(actor), feats, asked);
  if (!picked) return;
  await run(async () => {
    const roll = await rollCounter(actor, picked.slot, asked.spell, picked);
    // Its dialog was closed: nothing is spent.
    if (!roll) return null;
    await spend(picked.slot);
    if (picked.mythic) await spendMythicPoint(actor);
    return roll;
  });
}

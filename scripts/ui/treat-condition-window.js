// Treat Condition (the Medic archetype): who to treat, which of their conditions, and the DC of its source. The
// check and what it does to the condition are in foundry/medicine.js.
import { I18N } from "../constants.js";
import { conditionShift, levelDc } from "../domain/medicine.js";
import { conditionPatients, healerOf, treatCondition } from "../foundry/medicine.js";
import { esc } from "./dock-view.js";
import { openWindow } from "./hero-windows.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Medicine.${key}`, data) : game.i18n.localize(`${I18N}.Medicine.${key}`));
const DEGREES = ["CritFail", "Fail", "Success", "Crit"];

/** Opens the window for `actor`. `run(fn)`: wraps the treatment, so the dock can pay its 2 actions. */
export function openTreatCondition(actor, { run = (fn) => fn() } = {}) {
  const healer = healerOf(actor);
  if (!healer) {
    ui.notifications.warn(say("Untrained", { name: actor.name }));
    return false;
  }
  const patients = conditionPatients(healer);
  if (!patients.length) {
    ui.notifications.info(say("NoConditions"));
    return true;
  }
  const first = patients.find((p) => p.targeted) ?? patients[0];
  const state = { who: first.id, slug: first.conditions[0].slug, dc: null };
  const patient = () => patients.find((p) => p.id === state.who) ?? patients[0];
  const condition = () => patient().conditions.find((c) => c.slug === state.slug) ?? patient().conditions[0];
  // The source's DC when the system knows it; else one for the patient's level, for the GM to set.
  const baseDc = () => condition().dc ?? levelDc(patient().level);
  const dc = () => state.dc ?? baseDc();

  const draw = () => {
    const p = patient();
    const c = condition();
    const who = patients.map((x) => {
      const ratio = x.max ? Math.max(0, Math.min(1, x.hp / x.max)) : 0;
      const badges = x.conditions.map((k) => `<em>${esc(k.name)} ${k.value}</em>`).join("");
      return `<button type="button" class="dmw-who${x.id === p.id ? " docker-on" : ""}" data-hc="who" data-id="${esc(x.id)}">
        <img src="${esc(x.img)}" alt=""><span class="dmw-name">${esc(x.name)}</span>
        <span class="dmw-hp"><i style="width:${Math.round(ratio * 100)}%"></i></span><small>${x.hp}/${x.max}</small>
        <span class="dmw-badges">${badges}</span></button>`;
    }).join("");
    const conditions = p.conditions.map((k) => `<button type="button" class="dmw-cond${k.slug === c.slug ? " docker-on" : ""}" data-hc="cond" data-slug="${esc(k.slug)}"><img src="${esc(k.img)}" alt=""><span>${esc(k.name)}</span><b>${k.value}</b></button>`).join("");
    const outcomes = [3, 2, 1, 0].map((degree) => {
      const after = Math.max(0, c.value + conditionShift(degree));
      const text = after === c.value ? say("CondNoChange") : after ? `${c.name} ${after}` : say("CondGone");
      return `<span class="dmw-outcome"><small class="dmw-d${degree}-text">${esc(say(DEGREES[degree]))}</small><b>${esc(text)}</b></span>`;
    }).join("");
    const mod = `<span class="dmw-mod"><span class="docker-ha-label">${esc(say("Dc"))}</span><button type="button" data-hc="dc" data-by="-1" aria-label="-1"><i class="fa-solid fa-minus"></i></button><b>${dc()}</b><button type="button" data-hc="dc" data-by="1" aria-label="+1"><i class="fa-solid fa-plus"></i></button></span>`;
    return {
      body: `<div class="docker-ha-bar"><span class="docker-ha-label">${esc(say("Who"))}</span></div>
        <div class="dmw-whos">${who}</div>
        <div class="docker-ha-bar"><span class="docker-ha-label">${esc(say("WhichCondition"))}</span></div>
        <div class="dmw-conds">${conditions}</div>
        <div class="docker-ha-bar"><span class="docker-ha-label">${esc(say("Counteract"))}</span>${mod}</div>
        <p class="docker-ha-note">${esc(c.dc ? say("DcFromSource") : say("DcGuess", { level: p.level }))}</p>
        <div class="dmw-outcomes">${outcomes}</div>`,
      foot: `<span class="docker-ha-grow"></span><button type="button" data-hc="close">${esc(say("Cancel"))}</button>
        <button type="button" class="docker-hc-go" data-hc="go"><i class="fa-solid fa-kit-medical"></i>${esc(say("TreatCondition"))} <span class="action-glyph">2</span></button>`,
    };
  };

  const win = openWindow("treat-condition", {
    title: say("TreatCondition"),
    cls: "docker-medicine",
    draw,
    onClick: (button, event) => {
      const kind = button.dataset.hc;
      if (kind === "who") {
        state.who = button.dataset.id;
        state.slug = patient().conditions[0].slug;
        state.dc = null;
      } else if (kind === "cond") {
        state.slug = button.dataset.slug;
        state.dc = null;
      } else if (kind === "dc") state.dc = Math.max(1, dc() + Number(button.dataset.by));
      else if (kind === "go") {
        const chosen = { p: patient(), c: condition(), dc: dc() };
        win.close();
        void run(() => treatCondition(healer, chosen.p, chosen.c, chosen.dc, event));
        return;
      }
      win.redraw();
    },
  });
  return true;
}

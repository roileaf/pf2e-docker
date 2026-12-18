// The dock's own Treat Wounds / Battle Medicine window: who to treat (and who is still immune), the DCs as cards with
// what each heals and the odds of each outcome, and the healer's options as switches. The rules are in
// domain/medicine.js, the rolling and healing in foundry/medicine.js.
import { I18N } from "../constants.js";
import { featsAtWork, odds, treatment } from "../domain/medicine.js";
import { capacity, healerOf, patientsOf, tiersFor, treat } from "../foundry/medicine.js";
import { setting } from "../settings.js";
import { esc, tip } from "./dock-view.js";
import { openWindow } from "./hero-windows.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Medicine.${key}`, data) : game.i18n.localize(`${I18N}.Medicine.${key}`));
const rankName = (rank) => game.i18n.localize(CONFIG.PF2E?.proficiencyLevels?.[rank] ?? String(rank));

/** "42 min", "3 h": what is left of an immunity, short. */
function short(seconds) {
  if (!seconds) return "";
  if (seconds >= 3600) return say("LeftHours", { n: Math.ceil(seconds / 3600) });
  return say("LeftMinutes", { n: Math.max(1, Math.ceil(seconds / 60)) });
}

/**
 * Opens the window for `actor`. `battle`: start on Battle Medicine. `run(fn, battle)`: wraps the treatment, so the
 * dock can pay the action Battle Medicine costs. False when this creature can't treat anyone.
 */
// Risky Surgery's +2 circumstance bonus to the check (the roll gets it from the feat's own toggle).
const riskyBonus = (plan) => (plan.risky ? 2 : 0);

export function openMedicine(actor, { battle = null, run = (fn) => fn() } = {}) {
  const healer = healerOf(actor);
  if (!healer) {
    ui.notifications.warn(say("Untrained", { name: actor.name }));
    return false;
  }
  const canTreat = !healer.inFight;
  // In a fight there is only Battle Medicine: Treat Wounds takes 10 minutes.
  if (!canTreat && !healer.hasBattle) {
    ui.notifications.warn(say("NotInFight"));
    return false;
  }
  const patients = patientsOf(healer);
  const state = {
    // In a fight it is Battle Medicine; out of one, Treat Wounds unless asked for the other.
    battle: healer.hasBattle && (battle ?? healer.inFight) ? true : !canTreat && healer.hasBattle,
    skill: 0,
    rank: null,
    dcMod: 0,
    risky: false,
    mortal: healer.feats.has("mortal-healing"),
    assurance: false,
    baton: false,
    tools: healer.toolkit,
    // Rolling the healing dice themselves: remembered for next time.
    ownDice: setting("medicineOwnDice") === true,
    chosen: new Set(),
  };
  // The GM always sees the odds; players unless the GM turned them off.
  const showOdds = Boolean(game.user?.isGM) || setting("medicineOddsShared") !== false;
  const skill = () => healer.skills[state.skill];
  const cap = () => capacity(healer, state.battle, skill().rank);
  const immuneOf = (p) => (state.battle ? p.immune.battle : p.immune.treat);
  const medicFree = () => state.battle && healer.feats.has("medic-dedication") && !healer.medicUsed;
  const blocked = (p) => Boolean(immuneOf(p)) && !medicFree();
  // Those targeted start chosen, as many as one treatment takes.
  const pick = () => {
    state.chosen = new Set(patients.filter((p) => p.targeted && !blocked(p)).slice(0, cap()).map((p) => p.id));
  };
  pick();
  const tiers = () => tiersFor(healer, skill().rank);
  // The highest DC with even odds or better, else the lowest: what most healers would pick.
  const bestRank = () => {
    const usable = tiers().filter((tier) => tier.reach);
    // With the odds hidden, picking by them would give them away: the lowest, as Workbench does.
    if (!showOdds) return usable[0]?.rank ?? 1;
    const good = usable.filter((tier) => {
      const plan = planFor(tier);
      const chance = odds(skill().mod + riskyBonus(plan), plan.dc, plan.oneBetter);
      return chance[2] + chance[3] >= 50;
    });
    return (good.at(-1) ?? usable[0])?.rank ?? 1;
  };
  const planFor = (tier, patient = null) => treatment({
    battle: state.battle, tier, dcMod: state.dcMod, feats: healer.feats, level: healer.level,
    target: patient ? { level: patient.level, feats: patient.feats } : {}, risky: state.risky, mortal: state.mortal, baton: state.baton,
  });
  state.rank = bestRank();

  const toggle = (key, label, on, note = "") => `<button type="button" class="dmw-switch${on ? " docker-on" : ""}" data-hc="switch" data-key="${key}" aria-pressed="${on}"><i class="fa-solid ${on ? "fa-toggle-on" : "fa-toggle-off"}"></i><span>${esc(label)}</span>${note ? `<small>${esc(note)}</small>` : ""}</button>`;

  const draw = () => {
    const sk = skill();
    const modes = healer.hasBattle ? `<div class="dmw-modes">
      <button type="button" data-hc="mode" data-mode="treat" class="${state.battle ? "" : "docker-on"}" ${canTreat ? "" : `disabled ${tip(say("NotInFight"))}`}><i class="fa-solid fa-kit-medical"></i>${esc(say("Treat"))}<small>${esc(say("TreatTime"))}</small></button>
      <button type="button" data-hc="mode" data-mode="battle" class="${state.battle ? "docker-on" : ""}"><i class="fa-solid fa-hand-holding-medical"></i>${esc(say("Battle"))}<small>${esc(say("BattleTime"))}</small></button>
    </div>` : "";
    const skills = healer.skills.length > 1 ? `<div class="docker-ha-bar"><span class="docker-ha-label">${esc(say("With"))}</span><div class="docker-ha-whos">${healer.skills.map((s, i) => `<button type="button" class="docker-ha-who${i === state.skill ? " docker-on" : ""}" data-hc="skill" data-index="${i}"><span>${esc(s.label)}</span><small>${s.mod >= 0 ? "+" : ""}${s.mod}</small></button>`).join("")}</div></div>` : "";
    const tools = healer.toolkit ? "" : `<p class="docker-ha-note"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(say("NoToolkit"))} ${toggle("tools", say("OtherTools"), state.tools)}</p>`;
    const room = cap();
    const who = patients.length ? patients.map((p) => {
      const immune = immuneOf(p);
      const off = blocked(p);
      const ratio = p.max ? Math.max(0, Math.min(1, p.hp / p.max)) : 0;
      const badges = [
        p.self ? `<em>${esc(say("Self"))}</em>` : p.distance ? `<em>${esc(say("Feet", { n: p.distance }))}</em>` : "",
        immune ? `<em class="dmw-immune">${esc(off ? say("Immune", { time: short(immune.left) }) : say("MedicAgain"))}</em>` : "",
      ].join("");
      return `<button type="button" class="dmw-who${state.chosen.has(p.id) ? " docker-on" : ""}" data-hc="who" data-id="${esc(p.id)}" ${off ? "disabled" : ""}>
        <img src="${esc(p.img)}" alt=""><span class="dmw-name">${esc(p.name)}</span>
        <span class="dmw-hp"><i style="width:${Math.round(ratio * 100)}%"></i></span><small>${p.hp}/${p.max}</small>
        <span class="dmw-badges">${badges}</span></button>`;
    }).join("") : `<p class="docker-ha-empty">${esc(say("NoOne"))}</p>`;
    const first = patients.find((p) => state.chosen.has(p.id)) ?? null;
    const cards = tiers().map((tier) => {
      const plan = planFor(tier, first);
      const chance = state.assurance || !showOdds ? null : odds(sk.mod + riskyBonus(plan), plan.dc, plan.oneBetter);
      const assured = state.assurance ? (sk.assuranceTotal >= plan.dc + 10 || (plan.oneBetter && sk.assuranceTotal >= plan.dc) ? 3 : sk.assuranceTotal >= plan.dc ? 2 : sk.assuranceTotal <= plan.dc - 10 ? 0 : 1) : null;
      const bar = !showOdds && !state.assurance ? "" : chance ? `<span class="dmw-odds" ${tip(say("OddsTip", { cf: chance[0], f: chance[1], s: chance[2], c: chance[3] }))}>${chance.map((n, i) => (n ? `<i class="dmw-d${i}" style="flex:${n}"></i>` : "")).join("")}</span><small>${esc(say("Chance", { n: chance[2] + chance[3] }))}</small>`
        : `<small class="dmw-d${assured}-text">${esc(say(["CritFail", "Fail", "Success", "Crit"][assured]))}</small>`;
      return `<button type="button" class="dmw-tier${tier.rank === state.rank ? " docker-on" : ""}" data-hc="tier" data-rank="${tier.rank}" ${tier.reach ? "" : `disabled ${tip(say("NeedsRank", { rank: rankName(tier.rank) }))}`}>
        <span class="dmw-rank">${esc(rankName(tier.rank))}</span><b>${esc(say("DC", { dc: plan.dc }))}</b>
        <span class="dmw-heal"><i class="fa-solid fa-heart-pulse"></i>${esc(plan.heal.success)}</span>
        <span class="dmw-crit">${esc(say("CritHeals", { formula: plan.heal.crit }))}</span>
        ${bar}</button>`;
    }).join("");
    const switches = [
      !state.battle && healer.feats.has("risky-surgery") ? toggle("risky", say("Risky"), state.risky, say("RiskyNote")) : "",
      !state.battle && healer.feats.has("mortal-healing") ? toggle("mortal", say("Mortal"), state.mortal, say("MortalNote")) : "",
      sk.assurance ? toggle("assurance", say("Assurance"), state.assurance, say("AssuranceNote", { total: sk.assuranceTotal })) : "",
      state.battle && healer.baton ? toggle("baton", say("Baton"), state.baton, say("BatonNote")) : "",
      toggle("ownDice", say("OwnDice"), state.ownDice, say("OwnDiceNote")),
    ].join("");
    // What the healer's feats (and the first patient's) do in this treatment.
    const featName = (slug, actor) => actor?.itemTypes?.feat?.find?.((feat) => (feat.slug ?? feat.system?.slug) === slug)?.name ?? slug;
    const working = featsAtWork({ battle: state.battle, feats: healer.feats, level: healer.level, rank: sk.rank, tier: tiers().find((tier) => tier.rank === state.rank), patient: first, medicFree: medicFree() });
    const featRow = working.map(({ slug, key, data }) => {
      const owner = ["robust-health", "godless-healing"].includes(slug) ? first?.token?.actor : healer.actor;
      return `<span class="dmw-feat"><i class="fa-solid fa-star"></i><b>${esc(featName(slug, owner))}</b><small>${esc(say(key, data))}</small></span>`;
    }).join("");
    const dc = `<span class="dmw-mod"><span class="docker-ha-label">${esc(say("DcMod"))}</span><button type="button" data-hc="mod" data-by="-1" aria-label="-1"><i class="fa-solid fa-minus"></i></button><b>${state.dcMod > 0 ? "+" : ""}${state.dcMod}</b><button type="button" data-hc="mod" data-by="1" aria-label="+1"><i class="fa-solid fa-plus"></i></button></span>`;
    const count = state.chosen.size;
    const ready = count > 0 && (healer.toolkit || state.tools);
    return {
      body: `${modes}${skills}${tools}
        <div class="docker-ha-bar"><span class="docker-ha-label">${esc(say("Who"))}</span><small class="dmw-room">${esc(say("Room", { n: count, max: room }))}</small></div>
        <div class="dmw-whos">${who}</div>
        <div class="docker-ha-bar"><span class="docker-ha-label">${esc(say("Dc"))}</span>${dc}</div>
        <div class="dmw-tiers">${cards}</div>
        ${switches ? `<div class="dmw-switches">${switches}</div>` : ""}
        ${featRow ? `<div class="docker-ha-bar"><span class="docker-ha-label">${esc(say("YourFeats"))}</span></div><div class="dmw-feats">${featRow}</div>` : ""}`,
      foot: `<span class="docker-ha-grow"></span><button type="button" data-hc="close">${esc(say("Cancel"))}</button>
        <button type="button" class="docker-hc-go" data-hc="go" ${ready ? "" : "disabled"}><i class="fa-solid ${state.battle ? "fa-hand-holding-medical" : "fa-kit-medical"}"></i>${esc(count > 1 ? say("GoMany", { n: count }) : state.battle ? say("Battle") : say("Treat"))}${state.battle ? ' <span class="action-glyph">1</span>' : ""}</button>`,
    };
  };

  const win = openWindow("medicine", {
    title: state.battle ? say("Battle") : say("Treat"),
    cls: "docker-medicine",
    draw,
    onClick: (button, event) => {
      const kind = button.dataset.hc;
      if (kind === "mode") {
        state.battle = button.dataset.mode === "battle";
        state.risky = state.risky && !state.battle;
        pick();
        state.rank = bestRank();
      } else if (kind === "skill") {
        state.skill = Number(button.dataset.index);
        state.assurance = false;
        state.rank = bestRank();
      } else if (kind === "who") {
        const id = button.dataset.id;
        if (state.chosen.has(id)) state.chosen.delete(id);
        else {
          // One at a time unless Ward Medic: the new one takes the place of the old.
          if (state.chosen.size >= cap()) state.chosen.delete([...state.chosen][0]);
          state.chosen.add(id);
        }
      } else if (kind === "tier") state.rank = Number(button.dataset.rank);
      else if (kind === "mod") state.dcMod = Math.max(-10, Math.min(10, state.dcMod + Number(button.dataset.by)));
      else if (kind === "switch") {
        const key = button.dataset.key;
        state[key] = !state[key];
        if (key === "risky" && state.risky) state.mortal = false;
        if (key === "mortal" && state.mortal) state.risky = false;
        if (key === "ownDice") void game.settings.set("pf2e-docker", "medicineOwnDice", state.ownDice);
      } else if (kind === "go") {
        const chosen = patients.filter((p) => state.chosen.has(p.id));
        const tier = tiers().find((t) => t.rank === state.rank);
        const options = { battle: state.battle, skill: skill(), tier, dcMod: state.dcMod, risky: state.risky, mortal: state.mortal, assurance: state.assurance, baton: state.baton, ownDice: state.ownDice, event };
        win.close();
        void run(() => treat(healer, chosen, options).then((done) => (done.length ? done : null)), state.battle);
        return;
      }
      const head = win.box.querySelector(".docker-ha-head b");
      win.redraw();
      if (head) win.box.querySelector(".docker-ha-head b").textContent = state.battle ? say("Battle") : say("Treat");
    },
  });
  return true;
}

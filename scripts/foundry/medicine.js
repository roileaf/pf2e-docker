// Treat Wounds and Battle Medicine, done by the dock itself: who can heal and who can be healed, the check, the
// healing or harm, the immunity effect, and a card in chat. The rules are in domain/medicine.js. A player can't change
// another player's character, so what they do to someone they don't own is sent to the GM, who applies it.
import { I18N, MODULE_ID } from "../constants.js";
import { noteChoice } from "./break.js";
import { assuranceTotal, battleStatus, conditionShift, levelDc, treatableConditions, dcTiers, degreeOf, healerSkills, immunityName, maxTargets, treatment } from "../domain/medicine.js";

const SOCKET = `module.${MODULE_ID}`;
const say = (key, data) => (data ? game.i18n.format(`${I18N}.Medicine.${key}`, data) : game.i18n.localize(`${I18N}.Medicine.${key}`));

// The system's immunity effects.
const EFFECTS = { battle: "feat-effects.2XEYQNZTCGpdkyR6", treat: "feat-effects.Lb4q2bBAgxamtix5" };
const effectUuid = (battle) => `Compendium.${game.system.id}.${battle ? EFFECTS.battle : EFFECTS.treat}`;
// Cooldowns on the healer, named as PF2e Workbench names them, so either can read the other's.
const MEDIC_USED = "Medic dedication used";
const BATON_USED = "Battle Medic's Baton used";

const TOOLKITS = new Set(["healer-s-toolkit", "healers-toolkit", "healers-toolkit-expanded", "violet-ray", "marvelous-medicines", "marvelous-medicines-greater", "medkit-commercial", "medkit-tactical"]);
const BATONS = new Set(["battle-medic-s-baton", "battle-medics-baton"]);

const slugOf = (item) => item.slug ?? item.system?.slug ?? "";
const list = (collection) => [...(collection ?? [])];

/** The feats (and class features) a creature has, by slug; Assurance as "assurance:<skill>" for each skill it covers. */
export function featSlugs(actor) {
  const out = new Set();
  for (const feat of list(actor?.itemTypes?.feat)) {
    const slug = slugOf(feat);
    if (!slug) continue;
    out.add(slug);
    if (slug === "assurance") {
      const picked = Object.values(feat.flags?.pf2e?.rulesSelections ?? {}).find((value) => typeof value === "string");
      const named = /\(([^)]+)\)/.exec(feat.name)?.[1]?.toLowerCase();
      for (const skill of [picked, named]) if (skill) out.add(`assurance:${skill}`);
    }
  }
  return out;
}

// An immunity or cooldown still running: one that ran out but wasn't removed (the system can leave them) doesn't count.
const effectNamed = (actor, name) => list(actor?.itemTypes?.effect).find((effect) => effect.name === name && !effect.remainingDuration?.expired) ?? null;

/** Seconds left on an effect, or null when it doesn't run out. */
function secondsLeft(effect) {
  const left = effect?.remainingDuration?.remaining;
  return Number.isFinite(left) && left > 0 ? left : null;
}

/** The token a creature acts from: the controlled one, else its first on the scene. */
export function tokenOf(actor) {
  return canvas?.tokens?.controlled?.find((token) => token.actor === actor) ?? actor?.getActiveTokens?.(true)?.[0] ?? null;
}

/** All the window needs about the healer. Null when they can't treat at all (untrained, no feat to use another skill). */
export function healerOf(actor) {
  const feats = featSlugs(actor);
  const ranks = { medicine: actor.skills?.medicine?.rank ?? 0, crafting: actor.skills?.crafting?.rank ?? 0, nature: actor.skills?.nature?.rank ?? 0 };
  const skills = healerSkills(ranks, feats).map((skill) => {
    const statistic = actor.skills?.[skill.slug];
    const proficiency = statistic?.modifiers?.find?.((m) => m.type === "proficiency")?.modifier ?? 0;
    return { ...skill, label: statistic?.label ?? skill.slug, mod: statistic?.mod ?? 0, assuranceTotal: assuranceTotal(proficiency) };
  });
  if (!skills.length) return null;
  const gear = list(actor.itemTypes?.equipment);
  const inFight = Boolean(game.combats?.active?.started);
  return {
    actor,
    token: tokenOf(actor),
    name: tokenOf(actor)?.name ?? actor.name,
    level: actor.level ?? 0,
    feats,
    skills,
    hasBattle: feats.has("battle-medicine"),
    inFight,
    toolkit: gear.some((item) => TOOLKITS.has(slugOf(item))),
    baton: gear.some((item) => BATONS.has(slugOf(item)) && (item.handsHeld ?? 0) >= 1) && !effectNamed(actor, BATON_USED),
    medicUsed: Boolean(effectNamed(actor, MEDIC_USED)),
    pwol: Boolean(game.pf2e?.settings?.variants?.pwol?.enabled),
  };
}

/**
 * Who can be treated: the healer and the creatures on the healer's side, and anyone targeted; targeted first, then
 * the nearest. Each with hit points, distance, and how long it is immune to each kind of treatment from this healer.
 */
export function patientsOf(healer) {
  const from = healer.token;
  const side = from?.document?.disposition;
  const targeted = game.user?.targets ?? new Set();
  return list(canvas?.tokens?.placeables)
    .filter((token) => token.actor?.attributes?.hp && !token.document.hidden && (token === from || targeted.has(token) || (side !== undefined && token.document.disposition === side)))
    .filter((token) => token.actor.type !== "loot" && token.actor.type !== "party")
    .map((token) => {
      const actor = token.actor;
      const hp = actor.attributes.hp;
      const immune = (battle) => {
        const effect = effectNamed(actor, immunityName(battle, healer.name));
        return effect ? { left: secondsLeft(effect) } : null;
      };
      return {
        token,
        id: token.id,
        name: token.name,
        img: token.document.texture?.src ?? actor.img,
        hp: hp.value ?? 0,
        max: hp.max ?? 0,
        level: actor.level ?? 0,
        feats: featSlugs(actor),
        distance: from && token !== from ? Math.round(from.distanceTo?.(token) ?? 0) : 0,
        targeted: targeted.has(token),
        self: token === from,
        immune: { battle: immune(true), treat: immune(false) },
      };
    })
    .sort((a, b) => Number(b.targeted) - Number(a.targeted) || a.distance - b.distance || a.name.localeCompare(b.name));
}

/** The Battle Medicine card's marker: whether the target can take it, and who is immune to it. Null without the feat. */
export function battleMarker(actor) {
  if (!actor?.itemTypes?.feat?.some?.((feat) => feat.slug === "battle-medicine")) return null;
  const healer = healerOf(actor);
  if (!healer?.token) return null;
  const patients = patientsOf(healer).map((p) => ({ name: p.name, img: p.img, targeted: p.targeted, immune: p.immune.battle }));
  return battleStatus(patients, healer.feats.has("medic-dedication") && !healer.medicUsed);
}

/** The same for Treat Wounds: anyone trained to treat wounds, whoever treated the creature last. */
export function treatMarker(actor) {
  const healer = healerOf(actor);
  if (!healer?.token) return null;
  const patients = patientsOf(healer).map((p) => ({ name: p.name, img: p.img, targeted: p.targeted, immune: p.immune.treat }));
  return battleStatus(patients, false);
}

/** How many it can treat at once, with this skill's rank. */
export const capacity = (healer, battle, rank) => maxTargets(battle, healer.feats, rank);

/** The DC tiers, each marked when the chosen skill's rank can't reach it. */
export const tiersFor = (healer, rank) => dcTiers(healer.pwol).map((tier) => ({ ...tier, reach: tier.rank <= rank }));

/* ---------- doing it ---------- */

async function immunityData(battle, healerName, lasting, name = immunityName(battle, healerName)) {
  const source = await fromUuid(effectUuid(battle));
  if (!source) return null;
  const data = source.toObject();
  data.name = name;
  data.system.tokenIcon = { ...(data.system.tokenIcon ?? {}), show: true };
  if (lasting) data.system.duration = { ...data.system.duration, value: lasting.value, unit: lasting.unit };
  data.flags ??= {};
  data.flags.core = { ...(data.flags.core ?? {}), sourceId: effectUuid(battle) };
  data._stats = { ...(data._stats ?? {}), compendiumSource: effectUuid(battle) };
  return data;
}

const DamageRoll = () => CONFIG.Dice.rolls.find((R) => R.name === "DamageRoll") ?? Roll;

/** The check: a roll the system makes (with its modifiers, rerolls and hero points), or Assurance's fixed total. */
async function check(healer, skill, plan, { battle, assurance, risky, event }) {
  const statistic = healer.actor.skills?.[skill.slug];
  if (assurance) {
    const total = skill.assuranceTotal;
    return { degree: degreeOf(total, plan.dc, null, plan.oneBetter), total, assurance: true };
  }
  const riskyItem = risky ? list(healer.actor.itemTypes?.feat).find((feat) => slugOf(feat) === "risky-surgery") : null;
  // Risky Surgery's +2 is a toggle on the feat: on for this roll only.
  if (riskyItem) await healer.actor.toggleRollOption?.("medicine", "risky-surgery", riskyItem.id, true);
  try {
    const roll = await statistic.roll({
      dc: { value: plan.dc, visibility: "all", ...(plan.oneBetter ? { modifiers: { success: "one-degree-better" } } : {}) },
      extraRollOptions: [`action:${battle ? "battle-medicine" : "treat-wounds"}`, ...(risky ? ["risky-surgery"] : [])],
      event,
      label: battle ? say("Battle") : say("Treat"),
    });
    if (!roll) return null;
    return { degree: roll.degreeOfSuccess ?? roll.options?.degreeOfSuccess ?? 1, total: roll.total, die: roll.dice?.[0]?.total ?? null };
  } finally {
    if (riskyItem) await healer.actor.toggleRollOption?.("medicine", "risky-surgery", riskyItem.id, false);
  }
}

/**
 * Treats each patient: one check each, then the healing (or harm) and the immunity, and a card in chat.
 * `o`: { battle, skill, tier, dcMod, risky, mortal, assurance, baton, event }. Returns the outcomes.
 */
export async function treat(healer, patients, o) {
  const outcomes = await treatEach(healer, patients, o);
  if (o.battle || !outcomes.length) return outcomes;
  // In a 10-minute break this is what the healer did with it.
  const [{ result }] = outcomes;
  const change = outcomes.reduce((sum, { heal, harm }) => sum + heal - harm, 0);
  await noteChoice(healer.actor, "treat", {
    detail: outcomes.map(({ patient }) => patient.name).join(", "),
    total: outcomes.length === 1 ? result.total : null,
    outcome: outcomes.length === 1 ? DEGREE_KEYS[result.degree] : null,
    gain: change ? game.i18n.format(`${I18N}.Repair.Hp`, { n: `${change > 0 ? "+" : "−"}${Math.abs(change)}` }) : "",
  });
  return outcomes;
}

async function treatEach(healer, patients, o) {
  const outcomes = [];
  let medicUsed = healer.medicUsed;
  for (const patient of patients) {
    const immune = o.battle ? patient.immune.battle : patient.immune.treat;
    // Medic Dedication: once a day (an hour at master), Battle Medicine on someone immune to it.
    const medic = Boolean(immune && o.battle && healer.feats.has("medic-dedication") && !medicUsed);
    if (immune && !medic) {
      ui.notifications.warn(say("StillImmune", { name: patient.name }));
      continue;
    }
    const plan = treatment({
      battle: o.battle, tier: o.tier, dcMod: o.dcMod, feats: healer.feats, level: healer.level,
      target: { level: patient.level, feats: patient.feats }, risky: o.risky, mortal: o.mortal, baton: o.baton,
    });
    const result = await check(healer, o.skill, plan, o);
    // The roll window was closed: nothing happens to anyone.
    if (!result) return outcomes;
    const rolls = [];
    let heal = 0;
    let harm = 0;
    const healing = result.degree >= 2 ? (result.degree === 3 ? plan.heal.crit : plan.heal.success) : null;
    // Rolling their own: the healing waits on the card's button (rollPendingHeal).
    const pending = healing && o.ownDice ? healing : null;
    if (healing && !pending) {
      const roll = await new (DamageRoll())(`(${healing})[healing]`).evaluate();
      rolls.push(roll);
      heal = roll.total;
    }
    if (result.degree === 0) {
      const roll = await new (DamageRoll())(`${plan.critFail}[untyped]`).evaluate();
      rolls.push(roll);
      harm += roll.total;
    }
    if (plan.risky) {
      const roll = await new (DamageRoll())(`${plan.risky}[slashing]`).evaluate();
      rolls.push(roll);
      harm += roll.total;
    }
    const immunity = await immunityData(o.battle, healer.name, plan.immunity);
    const cooldowns = [];
    if (medic) {
      medicUsed = true;
      const rank = o.skill.rank;
      cooldowns.push(await immunityData(true, healer.name, rank > 2 ? { value: 1, unit: "hours" } : null, MEDIC_USED));
    }
    if (o.battle && o.baton) cooldowns.push(await immunityData(true, healer.name, { value: 60, unit: "minutes" }, BATON_USED));
    const outcome = { patient, plan, result, heal, harm, rolls, immunity, medic, pending };
    await apply({ target: patient.token.document.uuid, heal, harm, immunity }, cooldowns.filter(Boolean), healer.actor);
    await postCard(healer, outcome, o);
    outcomes.push(outcome);
  }
  return outcomes;
}

/** Harm, healing and the immunity effect on the target; the cooldowns on the healer. Through the GM when not ours. */
async function apply(change, cooldowns, healerActor) {
  if (cooldowns.length) await healerActor.createEmbeddedDocuments("Item", cooldowns);
  const token = await fromUuid(change.target);
  if (token?.actor?.isOwner) return applyHere(change);
  const gm = game.users.activeGM;
  if (!gm) return ui.notifications.warn(say("NoGM"));
  game.socket.emit(SOCKET, { type: "medicine.apply", change, by: game.user.id });
}

async function applyHere({ target, heal, harm, immunity }) {
  const token = await fromUuid(target);
  const actor = token?.actor;
  if (!actor) return;
  // Through the system, so dying and wounded follow the rules and the change can be undone from chat.
  if (harm > 0) await actor.applyDamage({ damage: harm, token });
  if (heal > 0) await actor.applyDamage({ damage: -heal, token });
  if (immunity) {
    // The new one replaces any before it, run out or not.
    const old = list(actor.itemTypes?.effect).filter((effect) => effect.name === immunity.name).map((effect) => effect.id);
    if (old.length) await actor.deleteEmbeddedDocuments("Item", old);
    await actor.createEmbeddedDocuments("Item", [immunity]);
  }
}

/** The GM applies what a player's treatment does to creatures the player doesn't own. Once: the active GM. */
export function listenForMedicine() {
  game.socket?.on(SOCKET, (message) => {
    if (game.user !== game.users.activeGM) return;
    if (message?.type === "medicine.apply") void applyHere(message.change);
    if (message?.type === "medicine.condition") void shiftHere(message.change);
  });
}

/* ---------- Treat Condition ---------- */

/**
 * Who Treat Condition can help: those the healer could treat, each with the conditions on them it reduces
 * ({ slug, name, img, value, dc }: `dc` from the source's level when the system knows the source). One that stays as
 * long as something keeps giving it (locked) can't be treated; nor a stunned that runs on a duration.
 */
export function conditionPatients(healer) {
  const treatable = new Set(treatableConditions(healer.feats));
  return patientsOf(healer).map((patient) => {
    const conditions = list(patient.token.actor?.itemTypes?.condition)
      .filter((condition) => treatable.has(slugOf(condition)) && !condition.isLocked && Number(condition.value) > 0)
      .map((condition) => {
        const source = condition.origin ?? null;
        // The system's name carries the value ("Enfeebled 2"): without it.
        return { slug: slugOf(condition), name: condition.name.replace(/\s+\d+$/, ""), img: condition.img, value: Number(condition.value), dc: source && source !== patient.token.actor ? levelDc(source.level) : null };
      });
    return { ...patient, conditions };
  }).filter((patient) => patient.conditions.length);
}

/** One counteract check with Medicine against `dc`; the condition goes down (or up) by what it rolled, and a card says so. */
export async function treatCondition(healer, patient, condition, dc, event) {
  const statistic = healer.actor.skills?.medicine;
  const roll = await statistic?.roll({ dc: { value: dc, visibility: "all" }, extraRollOptions: ["action:treat-condition", "counteract"], event, label: say("TreatCondition") });
  if (!roll) return null;
  const degree = roll.degreeOfSuccess ?? 1;
  const by = conditionShift(degree);
  const change = { target: patient.token.document.uuid, slug: condition.slug, by };
  if (by) {
    if (patient.token.actor?.isOwner) await shiftHere(change);
    else if (game.users.activeGM) game.socket.emit(SOCKET, { type: "medicine.condition", change, by: game.user.id });
    else ui.notifications.warn(say("NoGM"));
  }
  const after = Math.max(0, condition.value + by);
  const line = by < 0 ? (after ? say("ConditionDown", { name: condition.name, from: condition.value, to: after }) : say("ConditionGone", { name: condition.name }))
    : by > 0 ? say("ConditionUp", { name: condition.name, from: condition.value, to: after }) : say("ConditionSame", { name: condition.name });
  const content = `<div class="docker-medicine-card">
    <header><img src="${esc(patient.img)}" alt=""><div><b>${esc(say("TreatCondition"))}</b><span>${esc(say("OnWhom", { healer: healer.name, name: patient.name }))}</span></div></header>
    <div class="dm-result" data-degree="${DEGREE_KEYS[degree]}"><span>${esc(say(DEGREES[degree]))}</span><small>${esc(say("RolledVs", { total: roll.total, dc }))}</small></div>
    <div class="dm-line ${by < 0 ? "dm-heal" : by > 0 ? "dm-harm" : ""}"><img class="dm-cond" src="${esc(condition.img)}" alt="">${esc(line)}</div>
  </div>`;
  const speaker = ChatMessage.implementation.getSpeaker({ actor: healer.actor, token: healer.token?.document });
  await ChatMessage.implementation.create({ content, speaker, flags: { [MODULE_ID]: { treatCondition: { degree, slug: condition.slug, by } } } });
  return { degree, by };
}

async function shiftHere({ target, slug, by }) {
  const actor = (await fromUuid(target))?.actor;
  if (!actor || !by) return;
  for (let i = 0; i < Math.abs(by); i += 1) {
    if (by < 0) await actor.decreaseCondition(slug);
    else await actor.increaseCondition(slug);
  }
}

/* ---------- the card ---------- */

const DEGREES = ["CritFail", "Fail", "Success", "Crit"];
const DEGREE_KEYS = ["criticalFailure", "failure", "success", "criticalSuccess"];
const esc = (text) => foundry.utils.escapeHTML(String(text ?? ""));

/** One card for one patient: what was done, how it went, what it healed or cost, and how long they're immune. */
async function postCard(healer, outcome, o) {
  const { patient, plan, result, heal, harm, rolls, immunity, medic, pending } = outcome;
  const what = o.battle ? say("Battle") : say("Treat");
  const degree = result.degree;
  const lasts = immunity?.system?.duration;
  const lines = [
    heal ? `<div class="dm-line dm-heal"><i class="fa-solid fa-heart-pulse"></i>${esc(say("Healed", { n: heal }))}<small>${esc(rolls[0]?.formula ?? "")}</small></div>` : "",
    harm ? `<div class="dm-line dm-harm"><i class="fa-solid fa-droplet"></i>${esc(say("Hurt", { n: harm }))}${plan.risky ? `<small>${esc(say("RiskyHurt"))}</small>` : ""}</div>` : "",
    pending ? `<button type="button" class="dm-roll" data-medicine-roll><i class="fa-solid fa-dice"></i>${esc(say("RollHealing", { formula: pending }))}</button>` : "",
    !heal && !harm && !pending ? `<div class="dm-line">${esc(say("NoHealing"))}</div>` : "",
    lasts?.value ? `<div class="dm-line dm-immune"><i class="fa-solid fa-shield-halved"></i>${esc(say("ImmuneFor", { name: patient.name, time: say(`Lasts.${lasts.unit}${lasts.value === 1 ? "One" : ""}`, { n: lasts.value }) }))}</div>` : "",
    medic ? `<div class="dm-line"><i class="fa-solid fa-user-doctor"></i>${esc(say("MedicUsed"))}</div>` : "",
  ].join("");
  const content = `<div class="docker-medicine-card">
    <header><img src="${esc(patient.img)}" alt=""><div><b>${esc(what)}</b><span>${esc(say("OnWhom", { healer: healer.name, name: patient.name }))}</span></div></header>
    <div class="dm-result" data-degree="${DEGREE_KEYS[degree]}"><span>${esc(say(DEGREES[degree]))}</span><small>${esc(result.assurance ? say("AssuranceVs", { total: result.total, dc: plan.dc }) : say("RolledVs", { total: result.total, dc: plan.dc }))}</small></div>
    ${lines}
  </div>`;
  const speaker = ChatMessage.implementation.getSpeaker({ actor: healer.actor, token: healer.token?.document });
  // The dice show as they would for any roll; the card itself is ours, not the system's damage card.
  if (game.dice3d) for (const roll of rolls) await game.dice3d.showForRoll(roll, game.user, true);
  await ChatMessage.implementation.create({ content, speaker, flags: { [MODULE_ID]: { medicine: { degree, heal, harm, ...(pending ? { pending: { formula: pending, target: patient.token.document.uuid, name: patient.name } } : {}) } } } });
}

/**
 * A treatment card waiting on its healing roll: the button is for whoever made the treatment (or the GM). The roll is
 * the healing's own, with Dice So Nice; it is applied as any other, and the card then says what it healed.
 */
export function renderMedicineCard(message, html) {
  const button = html.querySelector?.("[data-medicine-roll]");
  if (!button) return;
  const pending = message.getFlag(MODULE_ID, "medicine")?.pending;
  if (!pending || !(message.isAuthor || game.user.isGM)) {
    button.disabled = true;
    return;
  }
  button.addEventListener("click", async () => {
    button.disabled = true;
    const roll = await new (DamageRoll())(`(${pending.formula})[healing]`).evaluate();
    if (game.dice3d) await game.dice3d.showForRoll(roll, game.user, true);
    const healer = ChatMessage.implementation.getSpeakerActor(message.speaker);
    await apply({ target: pending.target, heal: roll.total, harm: 0, immunity: null }, [], healer);
    const line = `<div class="dm-line dm-heal"><i class="fa-solid fa-heart-pulse"></i>${esc(say("Healed", { n: roll.total }))}<small>${esc(roll.formula)}</small></div>`;
    const content = message.content.replace(/<button type="button" class="dm-roll"[\s\S]*?<\/button>/, line);
    await message.update({ content, [`flags.${MODULE_ID}.medicine.heal`]: roll.total, [`flags.${MODULE_ID}.medicine.pending`]: null });
  });
}

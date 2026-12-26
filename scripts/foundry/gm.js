// GM tools: secret party checks, quick damage and healing, encounter difficulty.
import { I18N, MODULE_ID } from "../constants.js";
import { storyPoints } from "./actor-data.js";

import { dispositionFor } from "../domain/sides.js";

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const DEGREES = ["criticalFailure", "failure", "success", "criticalSuccess"];

/** The statistic for a check slug: perception, a skill (lore included) or a save. */
export function statisticFor(actor, slug) {
  if (slug === "perception") return actor?.perception ?? null;
  return actor?.skills?.[slug] ?? actor?.saves?.[slug] ?? null;
}

/**
 * The last cell of a result row: a button that rerolls it with a hero point, while the creature has hero points and
 * hasn't rerolled; once it has, the hero icon with the total it replaced.
 */
function heroCell(r, tr) {
  if (r.rerolled) {
    const was = r.was ?? "—";
    return `<i class="fa-solid fa-hand-sparkles docker-check-rerolled" data-tooltip="${esc(tr("Rerolled").replace("{was}", was))}"></i><s>${esc(was)}</s>`;
  }
  if (!r.actorId || !r.hero || r.total === null || r.total === undefined) return "";
  return `<button type="button" data-docker-hero="${esc(r.actorId)}" data-tooltip="${esc(tr("HeroReroll"))}" aria-label="${esc(tr("HeroReroll"))}"><i class="fa-solid fa-hand-sparkles"></i></button>`;
}

/** Result card for a secret party check. Pure. */
export function partyCheckHtml(label, results, dc = null, tr = (key) => key) {
  const rows = results.map((r) => {
    const degree = r.degree === null || r.degree === undefined ? "" : DEGREES[r.degree];
    const die = r.die === 20 ? "docker-nat20" : r.die === 1 ? "docker-nat1" : "";
    const mod = Number.isFinite(r.mod) ? `<span>${r.mod >= 0 ? "+" : "−"}${Math.abs(r.mod)}</span>` : "";
    const rolled = Number.isFinite(r.die) ? `<span><i class="fa-solid fa-dice-d20"></i>${r.die}</span>` : "";
    // Against a DC the total's colour is the degree, named in its tooltip; the names keep the width.
    const named = degree ? ` data-tooltip="${esc(tr(`Degree.${degree}`))}" aria-label="${esc(`${r.total} ${tr(`Degree.${degree}`)}`)}"` : "";
    return `<tr class="${degree ? `docker-${degree}` : ""}"${r.actorId ? ` data-actor="${esc(r.actorId)}"` : ""}><td class="docker-check-name">${esc(r.name)}</td><td class="docker-check-mod">${mod}</td><td class="docker-check-die ${die}">${rolled}</td><td class="docker-check-total"><b class="${die}"${named}>${r.total ?? "—"}</b></td><td class="docker-check-hero">${heroCell(r, tr)}</td></tr>`;
  }).join("");
  return `<div class="docker-party-check"><header><i class="fa-solid fa-eye-slash"></i><b>${esc(label)}</b>${dc ? `<span>${esc(tr("DC"))} ${dc}</span>` : ""}</header><table>${rows}</table></div>`;
}

/**
 * The prompt for a party check, posted for everyone: PF2e turns the inline check into a button each player rolls
 * from, against the DC when there is one. Pure.
 */
export function partyPromptHtml(label, slug, dc = null, tr = (key) => key) {
  const check = `@Check[${slug}${dc ? `|dc:${dc}` : ""}]`;
  return `<div class="docker-party-check docker-party-prompt"><header><i class="fa-solid fa-eye"></i><b>${esc(label)}</b>${dc ? `<span>${esc(tr("DC"))} ${dc}</span>` : ""}</header><p>${check}</p></div>`;
}

/** Asks the party for a check in the chat, which everyone sees and each player rolls from. */
export async function promptPartyCheck(members, slug, { dc = null } = {}) {
  const tr = (key) => game.i18n.localize(`${I18N}.Gm.${key}`);
  const label = members.map((actor) => statisticFor(actor, slug)?.label).find(Boolean) ?? slug;
  return ChatMessage.create({
    content: partyPromptHtml(game.i18n.format(`${I18N}.Gm.PromptCheck`, { check: label }), slug, dc, tr),
    speaker: { alias: game.i18n.localize(`${I18N}.Gm.Title`) },
  });
}

const gmTr = (key) => game.i18n.localize(`${I18N}.Gm.${key}`);

/** One member's secret roll: { actorId, name, hero, mod, total, die, degree }, and the statistic's label. */
async function rollOne(actor, slug, dc, extraRollOptions = [], name = actor.name) {
  const statistic = statisticFor(actor, slug);
  const base = { actorId: actor.id ?? null, name, hero: Boolean(storyPoints(actor)) };
  if (!statistic) return { result: { ...base, mod: null, total: null, die: null, degree: null }, label: null };
  // Blind: PF2e then rolls at once instead of asking for thrown dice (Dicer's throw by hand, manual entry).
  const roll = await statistic.roll({ createMessage: false, skipDialog: true, messageMode: "blind", ...(dc ? { dc: { value: dc } } : {}), ...(extraRollOptions.length ? { extraRollOptions } : {}) });
  const total = roll?.total ?? null;
  const die = roll?.dice?.[0]?.total ?? null;
  // What the roll added to the die, situational bonuses included; the statistic's own when the roll doesn't say.
  const mod = Number.isFinite(total) && Number.isFinite(die) ? total - die : Number.isFinite(statistic.mod) ? statistic.mod : null;
  return { result: { ...base, mod, total, die, degree: roll?.degreeOfSuccess ?? null }, label: statistic.label ?? null };
}

/** Every check these creatures have between them, for a menu: Perception, saves, skills and lores. */
export function checkChoices(members) {
  const seen = new Map([["perception", game.i18n.localize(`${I18N}.Party.Perc`)]]);
  for (const actor of members) {
    for (const [slug, save] of Object.entries(actor.saves ?? {})) seen.set(slug, save.label ?? slug);
    for (const [slug, skill] of Object.entries(actor.skills ?? {})) seen.set(slug, skill.label ?? slug);
  }
  return [...seen].map(([value, label]) => ({ value, label }));
}

/**
 * Rolls the check for each member without chat cards, then posts one card only the GMs see (and, unless `secret`,
 * the player who rolled). `names`: what the card calls each member.
 */
export async function rollPartyCheck(members, slug, { dc = null, names = null, secret = true } = {}) {
  const results = [];
  let label = slug;
  for (const [i, actor] of members.entries()) {
    const one = await rollOne(actor, slug, dc, [], names?.[i]);
    results.push(one.result);
    label = one.label ?? label;
  }
  const title = game.i18n.format(`${I18N}.Gm.${secret ? "SecretCheck" : "PromptCheck"}`, { check: label });
  await ChatMessage.create({
    content: partyCheckHtml(title, results, dc, gmTr),
    whisper: game.users.filter((u) => u.isGM || (!secret && u === game.user)).map((u) => u.id),
    speaker: { alias: game.i18n.localize(`${I18N}.Gm.Title`) },
    // What a hero point reroll needs to roll that one again and redraw the card.
    flags: { [MODULE_ID]: { partyCheck: { title, slug, dc, results } } },
  });
  return results;
}

const rerolling = new Set();

/**
 * Reroll one member's result on a secret check card with a hero point (a mythic point for a mythic character): the
 * point is spent, the new roll stands, as the rules have it, and the card says what it replaced. Once per member.
 */
export async function heroReroll(message, actorId) {
  const data = message?.getFlag?.(MODULE_ID, "partyCheck");
  const index = data?.results?.findIndex((r) => r.actorId === actorId) ?? -1;
  const old = data?.results?.[index];
  const key = `${message?.id}:${actorId}`;
  if (!game.user?.isGM || !old || old.rerolled || rerolling.has(key)) return;
  const actor = game.actors.get(actorId);
  const points = storyPoints(actor);
  if (!points?.value) {
    ui.notifications.warn(game.i18n.format(`${I18N}.Gm.NoHeroPoints`, { name: actor?.name ?? old.name }));
    return;
  }
  rerolling.add(key);
  try {
    const { result } = await rollOne(actor, data.slug, data.dc, ["hero-point"], old.name);
    if (result.total === null) return;
    await actor.update({ [`system.resources.${points.key}.value`]: points.value - 1 });
    const results = data.results.map((r, i) => (i === index ? { ...result, rerolled: true, was: old.total } : r));
    await message.update({ content: partyCheckHtml(data.title, results, data.dc, gmTr), [`flags.${MODULE_ID}.partyCheck.results`]: results });
  } finally {
    rerolling.delete(key);
  }
}

/** The GM's clicks on the hero point buttons of secret check cards. */
export function registerHeroRerolls() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    if (!game.user?.isGM || !message.getFlag?.(MODULE_ID, "partyCheck")) return;
    html.querySelectorAll?.("[data-docker-hero]").forEach((button) => button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      button.disabled = true;
      void heroReroll(message, button.dataset.dockerHero).finally(() => { button.disabled = false; });
    }));
  });
}

/** Hit points after damage (amount > 0, temporary ones first) or healing (amount < 0). */
export function hpAfter({ value, max, temp = 0 }, amount) {
  const soaked = Math.min(temp, Math.max(0, amount));
  return { value: Math.max(0, Math.min(max, value - (amount - soaked))), temp: temp - soaked };
}

const HP = "system.attributes.hp";

/**
 * Damage (amount > 0) or healing (amount < 0) for each token's actor. A damage type makes the system
 * apply immunities, weaknesses and resistances. The system needs a token for that; a target without one
 * (`{ actor }` alone) just gets its hit points changed.
 */
export async function applyHp(tokens, amount, type = "") {
  if (!amount) return;
  const DamageRoll = CONFIG.Dice.rolls.find((r) => r.name === "DamageRoll");
  for (const token of tokens) {
    const actor = token?.actor;
    if (!actor?.isOwner) continue;
    if (!token.document) {
      const next = hpAfter(actor.system.attributes.hp, amount);
      await actor.update({ [`${HP}.value`]: next.value, [`${HP}.temp`]: next.temp });
      continue;
    }
    let damage = amount;
    if (amount > 0 && type && DamageRoll) {
      damage = new DamageRoll(`{${amount}[${type}]}`);
      await damage.evaluate();
    }
    await actor.applyDamage({ damage, token: token.document ?? token });
  }
}

/** Hit points to an exact number, as typed on the sheet. */
export async function setHp(tokens, value) {
  for (const { actor } of tokens) {
    if (actor?.isOwner) await actor.update({ [`${HP}.value`]: Math.min(value, actor.system.attributes.hp.max) });
  }
}

/**
 * The side a combatant counts on: "party", "foe" or null. A character is in the party unless someone set its alliance:
 * PF2e puts one that no player owns on the other side by default. Ownership doesn't matter: most iconics have none.
 */
function sideOf(actor) {
  if (actor.type === "hazard") return actor.hasPlayerOwner ? null : "foe";
  const alliance = actor.type === "character" ? actor._source?.system?.details?.alliance : undefined;
  if (actor.type === "character" && alliance === undefined) return "party";
  if (actor.type === "character") return alliance === "party" ? "party" : alliance === "opposition" ? "foe" : null;
  return !actor.hasPlayerOwner && actor.alliance === "opposition" ? "foe" : null;
}

/** Encounter difficulty from the system's XP rules; null outside an encounter with both sides. */
export function encounterRating(combat) {
  const calc = game.pf2e?.gm?.calculateXP;
  if (!calc || !combat?.combatants?.size) return null;
  const actors = combat.combatants.contents.map((c) => c.actor).filter(Boolean);
  const party = actors.filter((a) => sideOf(a) === "party");
  const foes = actors.filter((a) => sideOf(a) === "foe");
  if (!party.length || !foes.length) return null;
  const partyLevel = Math.round(party.reduce((sum, a) => sum + (a.level ?? 0), 0) / party.length);
  const hazards = foes.filter((a) => a.type === "hazard");
  const levels = foes.filter((a) => a.type !== "hazard").map((a) => a.level ?? 0);
  const result = calc(partyLevel, party.length, levels, hazards, { pwol: game.pf2e?.settings?.variants?.pwol?.enabled ?? false });
  return result ? { rating: result.rating, xp: result.totalXP, partyLevel, size: party.length } : null;
}

/** Puts a creature on a side (PF2e's alliance, null for neutral), its tokens' dispositions to match. */
export async function setAlliance(actor, alliance) {
  if (!actor?.isOwner) return;
  await actor.update({ "system.details.alliance": alliance });
  const disposition = dispositionFor(alliance);
  if (!actor.isToken && actor.prototypeToken) await actor.update({ "prototypeToken.disposition": disposition });
  for (const token of actor.getActiveTokens?.(false, true) ?? []) {
    if (token.disposition !== disposition && token.isOwner) await token.update({ disposition });
  }
}

/** Makes an NPC elite, weak or normal (null), through the system's own adjustment. */
export async function setAdjustment(actor, adjustment) {
  if (!actor?.isOwner || typeof actor.applyAdjustment !== "function") return;
  await actor.applyAdjustment(adjustment);
}

// GM tools: secret party checks, quick damage and healing, encounter difficulty.
import { I18N } from "../constants.js";

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const DEGREES = ["criticalFailure", "failure", "success", "criticalSuccess"];

/** The statistic for a check slug: perception, a skill (lore included) or a save. */
export function statisticFor(actor, slug) {
  if (slug === "perception") return actor?.perception ?? null;
  return actor?.skills?.[slug] ?? actor?.saves?.[slug] ?? null;
}

/** Result card for a secret party check. Pure. */
export function partyCheckHtml(label, results, dc = null, tr = (key) => key) {
  const rows = results.map((r) => {
    const degree = r.degree === null || r.degree === undefined ? "" : DEGREES[r.degree];
    const die = r.die === 20 ? "docker-nat20" : r.die === 1 ? "docker-nat1" : "";
    return `<tr class="${degree ? `docker-${degree}` : ""}"><td>${esc(r.name)}</td><td class="${die}">${r.total ?? "—"}</td>${dc ? `<td>${degree ? esc(tr(`Degree.${degree}`)) : ""}</td>` : ""}</tr>`;
  }).join("");
  return `<div class="docker-party-check"><header><i class="fa-solid fa-eye-slash"></i> <b>${esc(label)}</b>${dc ? ` <span>${esc(tr("DC"))} ${dc}</span>` : ""}</header><table>${rows}</table></div>`;
}

/**
 * The prompt for a party check, posted for everyone: PF2e turns the inline check into a button each player rolls
 * from, against the DC when there is one. Pure.
 */
export function partyPromptHtml(label, slug, dc = null, tr = (key) => key) {
  const check = `@Check[${slug}${dc ? `|dc:${dc}` : ""}]`;
  return `<div class="docker-party-check docker-party-prompt"><header><i class="fa-solid fa-eye"></i> <b>${esc(label)}</b>${dc ? ` <span>${esc(tr("DC"))} ${dc}</span>` : ""}</header><p>${check}</p></div>`;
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

/** Rolls the check for each member without chat cards, then posts one card only the GMs see. */
export async function rollPartyCheck(members, slug, { dc = null } = {}) {
  const tr = (key) => game.i18n.localize(`${I18N}.Gm.${key}`);
  const results = [];
  let label = slug;
  for (const actor of members) {
    const statistic = statisticFor(actor, slug);
    if (!statistic) {
      results.push({ name: actor.name, total: null, die: null, degree: null });
      continue;
    }
    label = statistic.label ?? label;
    // Blind: PF2e then rolls at once instead of asking for thrown dice (Dicer's throw by hand, manual entry).
    const roll = await statistic.roll({ createMessage: false, skipDialog: true, messageMode: "blind", ...(dc ? { dc: { value: dc } } : {}) });
    results.push({ name: actor.name, total: roll?.total ?? null, die: roll?.dice?.[0]?.total ?? null, degree: roll?.degreeOfSuccess ?? null });
  }
  await ChatMessage.create({
    content: partyCheckHtml(game.i18n.format(`${I18N}.Gm.SecretCheck`, { check: label }), results, dc, tr),
    whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
    speaker: { alias: game.i18n.localize(`${I18N}.Gm.Title`) },
  });
  return results;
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

/** Encounter difficulty from the system's XP rules; null outside an encounter with both sides. */
export function encounterRating(combat) {
  const calc = game.pf2e?.gm?.calculateXP;
  if (!calc || !combat?.combatants?.size) return null;
  const actors = combat.combatants.contents.map((c) => c.actor).filter(Boolean);
  const party = actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
  // As the system counts them: whoever opposes the party, and every hazard.
  const foes = actors.filter((a) => !a.hasPlayerOwner && (a.type === "hazard" || a.alliance === "opposition"));
  if (!party.length || !foes.length) return null;
  const partyLevel = Math.round(party.reduce((sum, a) => sum + (a.level ?? 0), 0) / party.length);
  const hazards = foes.filter((a) => a.type === "hazard");
  const levels = foes.filter((a) => a.type !== "hazard").map((a) => a.level ?? 0);
  const result = calc(partyLevel, party.length, levels, hazards, { pwol: game.pf2e?.settings?.variants?.pwol?.enabled ?? false });
  return result ? { rating: result.rating, xp: result.totalXP, partyLevel } : null;
}

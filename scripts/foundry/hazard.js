// Hazards on the GM's dock: what they are, how they are noticed and disabled, and asking a player for that check. An ask
// is a chat message whispered to the player and the GMs; the player's roll is told by an option only that ask has.
import { I18N, MODULE_ID } from "../constants.js";
import { answerTo, disabling, noticeChecks, reaches, withKept, worth } from "../domain/hazard.js";
import { healthTone, hpRatio } from "../domain/health.js";
import { setting } from "../settings.js";
import { actionList, isOwnTurn, strikeList, values } from "./actor-data.js";
import { hazarderPool, hazarderState, disableTag, mayAttempt, mayRun, rollDisable } from "./hazarder.js";
import { rollersOf } from "./incoming.js";
import { tokensSetNames } from "./creature.js";

const FLAG = "hazardAsk";
const DISABLED = "hazardDisabled";
const COUNTS = "hazardCounts";
const RECENT = 10 * 60 * 1000;
const LOOK_BACK = 80;
const CHECKS = new Set(["skill-check", "perception-check", "saving-throw"]);

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Hazard.${key}`, data) : game.i18n.localize(`${I18N}.Hazard.${key}`));
const number = (value) => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));

/** Whether the dock shows this actor as a hazard: for the GM, while the setting is on. */
export const showsHazard = (actor, user = globalThis.game?.user) => Boolean(user?.isGM && actor?.type === "hazard" && setting("hazardEnabled"));

/** The hazard's token document: its own, the selected one, or one on the scene. */
export function hazardToken(actor) {
  return actor?.token ?? globalThis.canvas?.tokens?.controlled?.find((token) => token.actor === actor)?.document ?? actor?.getActiveTokens?.(false, true)?.[0] ?? null;
}

/** "Thievery", "Perception", "Reflex"; a lore by its slug, for want of better. */
export function skillName(slug) {
  const { skills = {}, saves = {} } = globalThis.CONFIG?.PF2E ?? {};
  const label = slug === "perception" ? "PF2E.PerceptionLabel" : skills[slug]?.label ?? skills[slug] ?? saves[slug];
  return label ? game.i18n.localize(label) : slug.replace(/(^|-)(\w)/g, (_all, dash, letter) => (dash ? " " : "") + letter.toUpperCase());
}

export const rankName = (rank) => game.i18n.localize(globalThis.CONFIG?.PF2E?.proficiencyLevels?.[rank] ?? `PF2E.ProficiencyLevel${rank}`);

const editor = () => foundry.applications.ux.TextEditor.implementation;
const enrich = (html, actor) => (html ? editor().enrichHTML(html, { rollData: actor.getRollData?.() ?? {}, relativeTo: actor, secrets: true }) : "");

/** Everything the dock draws of a hazard. */
export async function hazardData(actor) {
  const { attributes: at = {}, details = {} } = actor.system;
  const token = hazardToken(actor);
  const hp = number(at.hp?.max) > 0 ? { value: number(at.hp.value) ?? 0, max: number(at.hp.max), temp: number(at.hp.temp) ?? 0 } : null;
  const actions = actionList(actor);
  const costed = new Set(actions.map(({ id }) => id));
  const source = actor._source?.system?.attributes?.stealth ?? at.stealth;
  const stealth = number(at.stealth?.dc) ?? (number(source?.value) === null ? null : 10 + number(source.value));
  const hazarder = hazarderState(token);
  const disable = disabling(details.disable);
  return {
    name: token?.name ?? actor.name,
    img: actor.img,
    level: number(details.level?.value),
    complex: Boolean(details.isComplex),
    hp: hp && { ...hp, ratio: hpRatio(hp), tone: healthTone(hp), broken: number(at.hp.brokenThreshold) },
    // One without hit points can't be attacked: the AC 10 and saves of 0 the system gives it mean nothing.
    ac: hp ? number(at.ac?.value) || null : null,
    hardness: number(at.hardness) || null,
    stealth,
    saves: ["fortitude", "reflex", "will"].filter((slug) => hp && (number((actor._source ?? actor).system.saves?.[slug]?.value) ?? 0) !== 0 && number(actor.saves?.[slug]?.mod) !== null).map((slug) => ({ slug, label: actor.saves[slug].label ?? slug, mod: number(actor.saves[slug].mod) })),
    iwr: ["immunities", "weaknesses", "resistances"].map((kind) => ({ kind, labels: values(at[kind]).map((x) => x.label ?? x.type).filter(Boolean) })).filter(({ labels }) => labels.length),
    strikes: strikeList(actor),
    reactions: actions.filter(({ cost }) => cost?.type === "reaction" || cost?.type === "free"),
    actions: actions.filter(({ cost }) => cost?.type === "action"),
    passives: values(actor.itemTypes?.action).filter(({ id }) => !costed.has(id)).map(({ id, name, img }) => ({ id, name, img })),
    routine: details.isComplex ? await enrich(details.routine, actor) : "",
    notice: noticeChecks({ dc: stealth, details: at.stealth?.details ?? source?.details }),
    disable: { text: await enrich(details.disable, actor), checks: disable.checks, counts: hazarder ? [] : hazardCounts(token, disable) },
    hidden: Boolean(token?.hidden),
    onScene: Boolean(token),
    disabled: isDisabled(token),
    endTurn: isOwnTurn(actor),
    targets: game.user.targets.size,
    hazarder,
    pool: hazarder ? hazarderPool(token) : null,
    mayRun: mayRun(),
  };
}

/** Whether it is out of action: by Hazarder's count, or as the GM marked it here. */
export function isDisabled(token) {
  return Boolean(token?.getFlag?.(MODULE_ID, DISABLED) || hazarderState(token)?.disabled);
}

export const markDisabled = (token, on = true) => (on ? token.setFlag(MODULE_ID, DISABLED, true) : token.unsetFlag(MODULE_ID, DISABLED));
/** The successes the dock keeps for this token: [{ key, need, have }]. None where there is no token to keep them on. */
export const hazardCounts = (token, disable = disabling(token?.actor?.system?.details?.disable)) => (token ? withKept(disable.counts, token.getFlag?.(MODULE_ID, COUNTS)) : []);

/** Keeps a count: { have, need }, either or both. */
export const keepCount = (token, key, change) => token.setFlag(MODULE_ID, COUNTS, { [key]: change });

/** Counts what a character's answer is worth, once. */
export async function countAnswer(ask) {
  const count = hazardCounts(ask.token).find(({ key }) => key === ask.count);
  if (!count || ask.counted) return;
  await ask.message.setFlag(MODULE_ID, FLAG, { counted: true });
  await keepCount(ask.token, ask.count, { have: Math.min(count.need, count.have + worth(ask.answer)) });
}

export const setHidden = (token, hidden) => token.update({ hidden });

/** Every creature the user targets gets the Strike, one after the other. A closed roll window ends it. */
export async function strikeAll(actor, index) {
  const variant = actor.system.actions?.[index]?.variants?.[0];
  for (const target of [...game.user.targets]) {
    if (variant && !(await variant.roll({ target, event: { shiftKey: !game.user.settings.showCheckDialogs } }))) return;
  }
}

/** Who could be asked for a check, best first: { actor, label, mod, rank, able, blocked }. `option`: one of Hazarder's. */
export function candidates(members, check, option = null) {
  return members.map((actor) => ({ actor, stat: actor.getStatistic?.(check.skill) }))
    .filter(({ stat }) => stat)
    .map(({ actor, stat }) => {
      const rank = Number.isInteger(stat.rank) ? stat.rank : null;
      return { actor, mod: number(stat.check?.mod ?? stat.mod) ?? 0, rank, able: reaches(rank, check.rank), blocked: Boolean(option) && !mayAttempt(actor, option) };
    })
    .sort((a, b) => Number(b.able) - Number(a.able) || b.mod - a.mod);
}

/** What a player may read of the hazard: not the name of one they haven't found, nor one whose name is hidden. */
function shownName(token) {
  return !token || token.hidden || (tokensSetNames() && !token.playersCanSeeName) ? say("TheHazard") : token.name;
}

/**
 * Asks a character's player for a check: { what: "notice" | "disable", skill, dc, traits, option, count }. `option`:
 * Hazarder's, which then rolls it and counts the result. `count`: the key of the dock's own count.
 */
export async function askFor(hazard, hero, { what, skill, dc, traits = [], option = null, count = null }) {
  const token = hazardToken(hazard);
  const id = foundry.utils.randomID();
  const skillText = skillName(skill);
  const text = what === "notice" ? say("AskNotice", { name: hero.name, skill: skillText }) : say("AskDisable", { name: hero.name, skill: skillText, hazard: shownName(token) });
  const ask = {
    id, what, skill, dc, traits, count, hero: hero.uuid, hazard: token?.uuid ?? null, name: what === "notice" ? null : shownName(token),
    option: option && { instanceKey: option.instanceKey, disableId: option.disableId },
    tag: option ? disableTag(token.id, option) : `docker:hazard-ask:${id}`,
  };
  // Asked again before it was rolled: the new card takes the old one's place.
  const same = hazardAsks().filter((other) => !other.answer && other.what === what && other.skill === skill && other.dc === dc && other.hero === ask.hero && other.hazard === ask.hazard);
  if (same.length) await ChatMessage.implementation.deleteDocuments(same.map(({ message }) => message.id));
  const users = new Set([...rollersOf(hero), ...game.users.filter((user) => user.isGM)]);
  return ChatMessage.implementation.create({
    content: `<p>${foundry.utils.escapeHTML(text)}</p><button type="button" data-docker-hazard-roll><i class="fa-solid fa-dice-d20" inert></i> ${foundry.utils.escapeHTML(say("Roll", { skill: skillText }))}</button>`,
    whisper: [...users].map((user) => user.id),
    flags: { [MODULE_ID]: { [FLAG]: ask } },
  });
}

/** A check in the chat, as answerTo (domain/hazard.js) reads it; null for anything else. */
function rollOf(message) {
  const context = message.flags?.[game.system.id]?.context ?? message.flags?.pf2e?.context;
  if (!CHECKS.has(context?.type) || !message.isRoll) return null;
  return { message, time: message.timestamp, actor: message.actor?.uuid ?? null, options: context.options ?? [], total: message.rolls[0]?.total ?? null, outcome: context.outcome ?? null };
}

const find = (uuid) => {
  try {
    return uuid ? fromUuidSync(uuid, { strict: false }) : null;
  } catch {
    return null;
  }
};

/** The asks of the last minutes, oldest first: { id, message, time, hero, token, answer, ... }. */
export function hazardAsks() {
  if (!setting("hazardEnabled")) return [];
  const recent = game.messages.contents.slice(-LOOK_BACK);
  const since = Date.now() - RECENT;
  const asks = recent.filter((message) => message.timestamp > since && message.flags?.[MODULE_ID]?.[FLAG] && message.author?.isGM)
    .map((message) => ({ ...message.flags[MODULE_ID][FLAG], message, time: message.timestamp }));
  if (!asks.length) return [];
  const rolls = recent.map(rollOf).filter(Boolean);
  return asks.map((ask, i) => {
    const again = asks.slice(i + 1).find((other) => other.tag === ask.tag && other.hero === ask.hero);
    return { ...ask, actor: find(ask.hero), token: find(ask.hazard), answer: answerTo(ask, rolls, again?.time) };
  }).filter((ask) => ask.actor);
}

/** Rolls what was asked. Null when it didn't happen. */
export async function rollAsk(ask, event) {
  if (ask.option) return rollDisable({ tokenUuid: ask.hazard, ...ask.option, actor: ask.actor, rollParams: { event } });
  const statistic = ask.actor.getStatistic?.(ask.skill);
  if (!statistic) return null;
  // Seeking is a secret check: the system then sends a player's roll to the GM alone, unless secret checks are shown.
  const traits = ask.what === "notice" ? [...new Set([...ask.traits, "secret", "action:seek"])] : ask.traits;
  return (await statistic.roll({
    event,
    ...(ask.dc ? { dc: { value: ask.dc } } : {}),
    extraRollOptions: [...traits, ask.tag],
    traits: traits.filter((trait) => !trait.includes(":")),
  })) ?? null;
}

/** The button in the chat, for a player who hides the cards above the dock. */
export function renderAsk(message, html) {
  const ask = message.flags?.[MODULE_ID]?.[FLAG];
  const button = ask && html.querySelector?.("[data-docker-hazard-roll]");
  if (!button) return;
  button.addEventListener("click", async (event) => {
    const actor = find(ask.hero);
    if (!message.author?.isGM || !actor?.isOwner) return;
    button.disabled = true;
    try {
      await rollAsk({ ...ask, actor }, event);
    } finally {
      button.disabled = false;
    }
  });
}

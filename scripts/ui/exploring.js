// The party on the way, for the GM: what everyone does while exploring. And as a fight starts, a card for each player to
// roll initiative with the skill that goes with it, while the GM sees who still has to.
import { I18N } from "../constants.js";
import { signed } from "../foundry/actor-data.js";
import { activitiesOf, activityChoices, explorers, initiativeSlug, raisesShields, scoutedBy, setActivity } from "../foundry/exploring.js";
import { statisticFor } from "../foundry/gm.js";
import { rollersOf } from "../foundry/incoming.js";
import { playersUseDocker } from "../settings.js";
import { encounterEntry } from "../foundry/moment.js";
import { initiativeChoices, rollInitiativeWith } from "../foundry/use.js";
import { setting } from "../settings.js";
import { esc, tipName } from "./dock-view.js";
import { openMenu, pickRow } from "./menu.js";
import { beforeRoll, useBeforeRoll } from "./opening.js";
import { act, icon, row, since, turnCard } from "./turn-card.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Exploring.${key}`, data) : game.i18n.localize(`${I18N}.Exploring.${key}`));
const slugOf = (item) => item.slug ?? "";
const rolled = (entry) => typeof entry.initiative === "number";

// The system has one stand-in picture for them all.
const ICONS = { "avoid-notice": "user-ninja", defend: "shield-halved", "detect-magic": "wand-magic-sparkles", "follow-the-expert": "user-group", hustle: "person-running", investigate: "book-open", "repeat-a-spell": "repeat", scout: "binoculars", search: "magnifying-glass" };
const iconOf = (slug) => ICONS[slug] ?? "compass";

const who = ({ img, name, about, side }) => `<div class="docker-in-row docker-in-who"><img src="${esc(img)}" alt=""><span>${esc(name)}<small>${esc(about)}</small></span>${side}</div>`;

/** A row of the GM's list. `about`: what the activity does once a fight starts. */
export const exploringRow = ({ actor, name, img, activity, about }) => pickRow({ value: actor, img, name, hint: about, tag: `<span class="docker-ask-tag">${icon(iconOf(activity?.slug))} ${esc(activity?.name ?? say("Choose"))}</span>` });

/** `view`: { name, img, skill: { label, mod }, avoids, scout: { value, by } | null, before }; `before`: HTML, what to use before the roll. */
export const initiativeCard = (card, { name, img, skill, avoids, scout, before = "" }) => turnCard({ kind: "initiative", card, img, mine: true, title: say("RollInitiative"), about: avoids ? say("WasAvoiding", { name }) : name, chip: say("Initiative"), rows: [
  row(`${act("rollInit", `${icon("dice-d20")}${esc(skill.label)} ${esc(skill.mod)}`, "docker-in-go")}${act("otherInit", esc(say("Another")))}${scout ? `<small>${esc(say("Scouted", { n: scout.value, name: scout.by }))}</small>` : ""}`),
  row(before),
] });

/** `rows`: [{ actor, name, img, about, total, answers }]; `answers`: the GM rolls for this one. */
export function initiativeGmCard(card, { rows, img }) {
  const done = rows.filter(({ total }) => total !== null).length;
  return turnCard({ kind: "initiative", card, img, title: say("RollInitiative"), about: say("Rolled", { n: done, all: rows.length }), chip: say("Initiative"), rows: rows.map(({ actor, name, img: face, about, total, answers }) => {
    const attrs = `data-for="${esc(actor)}"`;
    const side = total !== null ? `<b class="docker-in-plain">${esc(total)}</b>`
      : answers ? `${act("rollInit", icon("dice-d20"), "docker-in-small docker-in-go", `${attrs} ${tipName(say("RollInitiative"))}`)}${act("otherInit", icon("ellipsis"), "docker-in-small", `${attrs} ${tipName(say("Another"))}`)}`
        : act("remind", `${icon("bell")}${esc(say("Remind"))}`, "", `data-actor="${esc(actor)}"`);
    return who({ img: face, name, about, side });
  }) });
}

/** The skill a character rolls initiative with: { slug, label, mod }. */
function skillFor(actor) {
  const slug = initiativeSlug(actor);
  const statistic = (slug && statisticFor(actor, slug)) || statisticFor(actor, actor.system?.initiative?.statistic ?? "perception");
  return { slug: statistic === statisticFor(actor, slug) ? slug : null, label: statistic?.label ?? "", mod: Number.isFinite(statistic?.mod) ? signed(statistic.mod) : "" };
}

const does = (find) => (action, event, button) => {
  const { actor, entry } = find(button.dataset.for) ?? {};
  if (!entry || rolled(entry)) return undefined;
  if (action === "opening") return useBeforeRoll(actor, entry, button);
  if (action === "rollInit") return rollInitiativeWith(entry, skillFor(actor).slug, event);
  if (action === "otherInit") return void openMenu(button, { title: say("RollInitiative"), items: initiativeChoices(actor), cls: "docker-menu-grid", onPick: (slug, event) => void rollInitiativeWith(entry, slug, event) });
  return undefined;
};

function initiativeEntries(shows, answers, combat) {
  const id = `initiative-${combat.id}`;
  const base = { id, name: say("RollInitiative"), what: say("RollInitiative"), reminder: "Initiative" };
  if (!game.user.isGM) {
    return [...combat.combatants].filter((entry) => entry.actor?.initiative && !rolled(entry) && answers(entry.actor)).flatMap((entry) => {
      const { actor } = entry;
      const key = `${id}:${actor.uuid}`;
      if (!shows(key, false)) return [];
      const card = { ...base, actor: actor.uuid, time: since(key) };
      const skill = skillFor(actor);
      return [{ key, card, rows: [{ actor: actor.uuid, token: { actor, name: entry.name } }], does: does(() => ({ actor, entry })), html: initiativeCard(card, { name: entry.name, img: actor.img, skill, avoids: skill.slug === "stealth", scout: scoutedBy(actor), before: beforeRoll(actor, entry) }) }];
    });
  }
  const party = explorers().map((actor) => ({ actor, entry: encounterEntry(actor, combat) })).filter(({ entry }) => entry);
  const over = party.every(({ entry }) => rolled(entry));
  if (!party.length || !shows(id, over)) return [];
  const card = { ...base, actor: "", time: since(id) };
  const rows = party.map(({ actor, entry }) => {
    const activity = activitiesOf(actor)[0];
    return { actor: actor.uuid, name: actor.name, img: actor.img, about: [activity?.name, rolled(entry) ? "" : skillFor(actor).label].filter(Boolean).join(" · "), total: rolled(entry) ? entry.initiative : null, answers: !playersUseDocker() || !rollersOf(actor).length };
  });
  return [{ key: id, card, rows: party.map(({ actor }) => ({ actor: actor.uuid, token: { actor, name: actor.name } })), does: does((uuid) => party.find(({ actor }) => actor.uuid === uuid)), html: initiativeGmCard(card, { rows, img: party[0].actor.img }) }];
}

/** What an activity does once a fight starts. */
function outcomeOf(actor, slugs) {
  if (slugs.includes("scout")) return say("GivesScout", { n: actor.itemTypes.feat.some((feat) => feat.slug === "incredible-scout") ? 2 : 1 });
  if (slugs.includes("defend") && actor.heldShield && raisesShields()) return say("ShieldUp");
  return say("Rolls", { skill: skillFor(actor).label });
}

const rowOf = (actor) => {
  const activities = activitiesOf(actor);
  const slugs = activities.map(slugOf);
  return { actor: actor.uuid, name: actor.name, img: actor.img, activity: activities.length ? { name: activities.map(({ name }) => name).join(", "), slug: slugs[0] } : null, about: outcomeOf(actor, slugs) };
};

/**
 * The GM's compass in the party strip: a list of what everyone does, gone with a click elsewhere. Picking someone leads to
 * their activities, and from there back to the list.
 */
export function openExploring(anchor) {
  if (game.combat?.started) return void ui.notifications.warn(say("NotInFight"));
  const party = explorers();
  // The strip may have been drawn again since.
  const here = () => (anchor.isConnected ? anchor : document.querySelector("[data-party-explore]"));
  const list = () => here() && openMenu(here(), { title: say("Title"), cls: "docker-ask-menu", body: () => party.map((actor) => exploringRow(rowOf(actor))).join(""), onPick: (uuid) => void choose(party.find((actor) => actor.uuid === uuid)) });
  const choose = async (actor) => {
    const choices = await activityChoices(actor);
    if (!here()) return;
    openMenu(here(), {
      title: actor.name,
      cls: "docker-menu-grid docker-menu-activities",
      items: [...choices.map(({ value, label, slug, on }) => ({ value, label, icon: `fa-solid fa-${iconOf(slug)}`, cls: on ? "docker-on" : "" })), { value: "none", label: say("None"), icon: "fa-solid fa-ban" }],
      onPick: (value) => void setActivity(actor, value === "none" ? "" : value).then(list),
    });
  };
  if (party.length) list();
}

/** For the cards above the dock (ui/incoming.js). */
export function exploringEntries(shows, answers) {
  const { combat } = game;
  return combat && setting("initiativeCards") && combat.combatants.size ? initiativeEntries(shows, answers, combat) : [];
}

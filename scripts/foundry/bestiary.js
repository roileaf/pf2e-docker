// PF2e Bestiary Tracking: what the GM revealed about a creature there. It has no way to ask in its released versions, so
// its pages are read as they are stored (1.3): every fact has a `revealed` mark. Whatever isn't there stays unknown.
import { I18N } from "../constants.js";
import { setting } from "../settings.js";

const BESTIARY = "pf2e-bestiary-tracking";
const SAVES = ["fortitude", "reflex", "will"];
// Longer words of the GM's own don't fit a tile and get a row.
const TILE = 10;
const active = () => Boolean(globalThis.game?.modules?.get?.(BESTIARY)?.active);
const local = (text) => (typeof text === "string" ? game.i18n.localize(text) : "");
const say = (key, data) => game.i18n.format(`${I18N}.Target.${key}`, data ?? {});
const entries = (fields) => Object.values(fields ?? {}).filter((field) => field && typeof field === "object");

function option(key) {
  try {
    return game.settings.get(BESTIARY, key) ?? null;
  } catch {
    return null;
  }
}

function pageOf(token) {
  const actor = token?.baseActor ?? token?.actor?.token?.baseActor ?? token?.actor;
  const pages = [...(game.journal?.get(option("bestiary-tracking"))?.pages ?? [])].filter((page) => String(page.type).startsWith(`${BESTIARY}.`));
  if (!actor || !pages.length) return null;
  return pages.find(({ system }) => system.uuid === actor.uuid)
    ?? pages.find(({ system }) => system.actorState?.actorDuplicates?.includes(actor.uuid))
    ?? (option("sameNameDuplicates") ? pages.find(({ system }) => system.name?.value === actor.name) : null) ?? null;
}

const TYPES = { weaknesses: "weaknessTypes", resistances: "resistanceTypes", immunities: "immunityTypes" };

/** Weaknesses and the like as the card's chips: "Cold 3", "Cold (Low)", "Physical 5 (except Silver)". */
function defenses(id, fields, { vague, toggles }) {
  // PF2e's own word for it; a kind the GM made up has only what was written.
  const named = (field) => local(field.customLabel || CONFIG.PF2E?.[TYPES[id]]?.[field.type] || field.label || field.source || field.custom || field.type);
  return entries(fields).filter((field) => field.revealed === true).map((field) => {
    if (field.empty) return say("Known.None");
    const name = named(field);
    // The system writes them for the middle of a sentence.
    const label = name.charAt(0).toLocaleUpperCase(game.i18n.lang) + name.slice(1);
    const seen = !toggles.iwr || field.valueRevealed === true;
    const amount = !seen || field.value === undefined ? "" : vague && field.category ? ` (${local(field.category)})` : ` ${field.value}`;
    const but = entries(field.exceptions).filter((e) => !toggles.exceptionsDouble || e.revealed === true).map(named);
    return `${label}${amount}${but.length ? ` (${say("Known.Except", { list: but.join(", ") })})` : ""}`;
  });
}

/**
 * What this user may know of a creature from there: { uuid, values, bands, facts }, or null. `values`: AC and modifiers;
 * `bands`: the word shown in place of a number; `facts`: rows of { id, label, values }.
 */
export function bestiaryFacts(token) {
  if (!active() || !setting("targetIntelEnabled") || !setting("targetIntelShow")) return null;
  try {
    const system = pageOf(token)?.system;
    if (!system || system.hidden) return null;
    const vague = option("vague-descriptions")?.properties ?? {};
    const toggles = option("detailed-information-toggles") ?? {};
    const values = {};
    const bands = {};
    const facts = [];
    const read = (slug, field, kind, label) => {
      if (field?.revealed !== true) return;
      const word = field.custom ? local(field.custom) : vague[kind] && field.category ? local(field.category) : "";
      if (word.length > TILE) facts.push({ id: slug === "ac" || slug === "perception" ? slug : "saves", label, values: [word] });
      else if (word) bands[slug] = word;
      else if (Number.isFinite(field.value)) values[slug] = field.value;
    };
    read("ac", system.ac, "ac", say("AC"));
    for (const save of SAVES) read(save, system.saves?.[save], "saves", say(`Save.${save}`));
    read("perception", system.senses?.perception, "perception", say("Perception"));
    for (const id of ["weaknesses", "resistances", "immunities"]) {
      const known = defenses(id, system[id], { vague: vague[id], toggles });
      if (known.length) facts.push({ id, label: say(`Known.${id}`), values: known });
    }
    return facts.length || Object.keys(values).length || Object.keys(bands).length ? { uuid: system.uuid, values, bands, facts } : null;
  } catch (error) {
    console.warn("pf2e-docker | Bestiary Tracking", error);
    return null;
  }
}

/** Two lists of rows as one: the first one's words stand, and "Cold" adds nothing beside "Cold 3". */
export function joinFacts(first, second) {
  const plain = (value) => String(value).trim().toLowerCase();
  const adds = (value, there) => !there.some((other) => plain(other) === plain(value) || plain(other).startsWith(`${plain(value)} `));
  const joined = first.map((row) => {
    const more = second.filter((other) => other.id === row.id).flatMap(({ values }) => values).filter((value) => adds(value, row.values));
    return more.length ? { ...row, values: [...row.values.filter((value) => adds(value, more)), ...more] } : row;
  });
  return [...joined, ...second.filter(({ id }) => !first.some((row) => row.id === id))];
}

/** Opens the creature's page there. */
export async function openBestiary(uuid) {
  await game.modules.get(BESTIARY)?.macros?.openBestiary?.({}, uuid);
}

/** Runs `refresh` when something is revealed or hidden there, or its settings change. */
export function onBestiaryChange(refresh) {
  if (!active()) return;
  for (const hook of ["createJournalEntryPage", "updateJournalEntryPage", "deleteJournalEntryPage"]) Hooks.on(hook, (page) => {
    if (String(page.type).startsWith(`${BESTIARY}.`)) refresh();
  });
  Hooks.on("updateSetting", (stored) => stored.key?.startsWith(`${BESTIARY}.`) && refresh());
}

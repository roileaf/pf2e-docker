// The Skills tab: which actions it shows, sorted by what they are for, and how a character has rearranged them.
// Pure: everything comes from dockData().
import { actionFace, inFight } from "./bar.js";

const OTHER = "other";
const RECALL = "recall-knowledge";
const KNOWS = new Set(["arcana", "crafting", "medicine", "nature", "occultism", "religion", "society"]);

// What you want to do, and what does it: the likeliest first. An action not listed here goes to the last group.
const GROUPS = {
  hinder: ["trip", "grapple", "shove", "reposition", "disarm", "demoralize", "divine-disharmony", "exploit-vulnerability", "feint", "create-a-diversion"],
  move: ["tumble-through", "escape", "climb", "swim", "high-jump", "long-jump", "force-open", "pick-a-lock", "disable-device", "balance", "maneuver-in-flight", "grab-an-edge", "arrest-a-fall", "squeeze"],
  hide: ["hide", "sneak", "conceal-an-object", "palm-an-object", "steal", "avoid-notice", "cover-tracks", "impersonate"],
  find: ["seek", "sense-motive", RECALL, "track", "sense-direction", "identify-magic", "identify-alchemy", "decipher-writing", "learn-a-spell", "access-infosphere", "navigate", "plot-course"],
  talk: ["request", "command-an-animal", "encouraging-words", "make-an-impression", "gather-information", "coerce", "lie", "perform"],
  // Starfinder: computers and vehicles.
  tech: ["hack", "operate-device", "drive", "take-control", "stunt", "run-over"],
  heal: ["administer-first-aid", "treat-poison", "treat-wounds", "treat-disease", "subsist", "create-forgery"],
  [OTHER]: [],
};
const KEYS = Object.keys(GROUPS);
const HOME = new Map(KEYS.flatMap((key) => GROUPS[key].map((slug) => [slug, key])));

// Seldom what a turn is about: these wait with the activities that take minutes.
const RARE = new Set(["force-open", "balance", "maneuver-in-flight", "grab-an-edge", "arrest-a-fall"]);
// Worth a try without training, so a character always sees them.
const ALWAYS = new Set(["feint", "create-a-diversion"]);

// An agile weapon or fist used for the action loses less. Which of them it is, only the player knows.
const PENALTIES = [0, -5, -10];
const AGILE = [[-4, "MapAgileSecond"], [-8, "MapAgileThird"]];

/** Monsters and familiars have abilities and a short list of skills; characters have every skill, trained or not. */
export const hasAbilities = (data) => Boolean(data.isNpc || data.isFamiliar);

/** Whether a creature is untrained in a skill, or for a monster: whether its stat block leaves it out. */
export const isUntrained = (skill, data) => (hasAbilities(data) ? skill.trained === false : !skill.rank);

const skillsOf = (data) => [{ slug: "perception", mod: data.perception, actions: data.perceptionActions ?? [], untrained: false }]
  .concat((data.skills ?? []).map((skill) => ({ ...skill, untrained: isUntrained(skill, data) })));

/**
 * Every action a skill or Perception can roll, once, with those skills: one the character gave it first (a feat lets a
 * bard Demoralize with Performance; marked `added`), then the trained ones, then the best.
 */
function actionsOf(data) {
  const found = new Map();
  const skills = skillsOf(data);
  for (const skill of skills) {
    for (const action of skill.actions ?? []) {
      if (!found.has(action.slug)) found.set(action.slug, { action, by: [] });
      found.get(action.slug).by.push(skill);
    }
  }
  for (const [slug, added] of Object.entries(data.skillLayout?.extra ?? {})) {
    const entry = found.get(slug);
    for (const skill of entry ? skills.filter((s) => added.includes(s.slug)) : []) {
      if (!entry.by.some((s) => s.slug === skill.slug)) entry.by.push({ ...skill, added: true });
    }
  }
  const recall = (data.basicActions ?? []).find((a) => a.slug === RECALL);
  if (recall) found.set(RECALL, { action: recall, by: skills.filter((s) => s.lore || KNOWS.has(s.slug)) });
  // A skill the character gave the action comes first: a click rolls it, and so does a slot it is dragged to.
  for (const entry of found.values()) entry.by.sort((a, b) => Number(Boolean(b.added)) - Number(Boolean(a.added)) || Number(a.untrained) - Number(b.untrained) || b.mod - a.mod);
  return found;
}

/** Where everything is: the character's own places first, then whatever they don't mention in its usual group. */
function arrange(found, places) {
  const order = Object.fromEntries(KEYS.map((key) => [key, [...(places?.[key] ?? [])]]));
  const placed = new Set(Object.values(order).flat());
  const rest = [...found.keys()].filter((slug) => !placed.has(slug));
  for (const [slug, key] of HOME) if (rest.includes(slug)) order[key].push(slug);
  order[OTHER].push(...rest.filter((slug) => !HOME.has(slug)).sort((a, b) => found.get(a).action.name.localeCompare(found.get(b).action.name)));
  return order;
}

/**
 * The tab's groups: { groups: [{ key, actions, folded }], order }. `order` has every action's place, also of those not
 * on show; `folded` counts what waits behind the group's "Show more", which `all` opens: what a fight seldom needs, what
 * was hidden, and what only untrained skills can roll. With a `skill`: only what that one can do, rolled with it, and
 * nothing held back, since whoever picks a skill is looking for something.
 */
export function skillGroups(data, { all = false, az = false, skill = null } = {}) {
  const found = actionsOf(data);
  const order = arrange(found, data.skillLayout?.places);
  const hidden = new Set(data.skillLayout?.hidden ?? []);
  const fighting = inFight(data);
  const made = Math.min(2, data.economy?.attacks ?? 0);
  const groups = KEYS.map((key) => {
    let folded = 0;
    const actions = order[key].flatMap((slug) => {
      const entry = found.get(slug);
      if (!entry) return [];
      const { action } = entry;
      const by = skill ? entry.by.filter((s) => s.slug === skill) : entry.by;
      if (skill && !by.length) return [];
      // A skill the character gave the action was meant, trained or not: the action stays on show.
      const without = slug !== RECALL && Boolean(by[0]?.untrained) && !by[0]?.added;
      const waits = !skill && (hidden.has(slug) || (without && (hasAbilities(data) || !ALWAYS.has(slug))) || (fighting && (!action.glyph || RARE.has(slug))));
      folded += Number(waits);
      if (waits && !all) return [];
      // Recall Knowledge rolls for every skill at once.
      const statistic = slug === RECALL ? null : by[0]?.slug ?? null;
      const { mod = "", need = "" } = statistic ? actionFace({ slug, statistic }, data) : {};
      return [{ ...action, statistic, statistics: by.map((s) => s.slug), mod, need, map: action.attack ? made : 0, untrained: without, hidden: hidden.has(slug) }];
    });
    if (az) actions.sort((a, b) => a.name.localeCompare(b.name));
    return { key, actions, folded };
  }).filter((group) => group.actions.length || group.folded);
  return { groups, order };
}

/** When the filter was chosen: fights and the rest of the day each remember their own. */
export const pickTime = (data) => (inFight(data) ? "fight" : "calm");

/** The skill a filter is for, or null when it is a group's. */
export const filterSkill = (filter) => (filter?.startsWith("by:") ? filter.slice(3) : null);

/** What the tab is filtered to: a group's key, "by:" and a skill, or null for everything. One this creature has nothing in doesn't count. */
export function pickedFilter(saved, data) {
  const filter = saved?.[pickTime(data)];
  if (typeof filter !== "string") return null;
  const skill = filterSkill(filter);
  const there = skill ? skill === "perception" || (data.skills ?? []).some((s) => s.slug === skill) : skillGroups(data).groups.some((g) => g.key === filter);
  return there ? filter : null;
}

/** The layout with an action moved to a group, before another one there or at its end. Null when nothing changes. */
export function moveAction(order, layout, slug, group, before = null) {
  if (slug === before || !order[group]) return null;
  const places = Object.fromEntries(Object.entries(order).map(([key, slugs]) => [key, slugs.filter((s) => s !== slug)]));
  const at = before ? places[group].indexOf(before) : -1;
  places[group].splice(at < 0 ? places[group].length : at, 0, slug);
  return { ...layout, places };
}

/** The layout with an action hidden, or shown again. Null when that leaves nothing to remember. */
export function toggleHidden(layout, slug) {
  const was = layout?.hidden ?? [];
  const hidden = was.includes(slug) ? was.filter((s) => s !== slug) : [...was, slug];
  return hidden.length || layout?.places || layout?.extra ? { ...layout, hidden } : null;
}

/** The layout with `skill` given to an action to roll it with, or taken back. Null when that leaves nothing to remember. */
export function toggleExtraSkill(layout, slug, skill) {
  const extra = { ...layout?.extra };
  const was = extra[slug] ?? [];
  const now = was.includes(skill) ? was.filter((s) => s !== skill) : [...was, skill];
  if (now.length) extra[slug] = now;
  else delete extra[slug];
  const { extra: _, ...rest } = layout ?? {};
  const next = Object.keys(extra).length ? { ...rest, extra } : rest;
  return next.places || next.hidden?.length || next.extra ? next : null;
}

/**
 * For the action's menu: the skills it was given (to take back) and those it could still be given, each { slug, label,
 * mod }. Recall Knowledge has its own way of rolling and gets none.
 */
export function skillSwapChoices(slug, data) {
  const entry = slug === RECALL ? null : actionsOf(data).get(slug);
  if (!entry) return { added: [], others: [] };
  const face = (s) => ({ slug: s.slug, label: s.label ?? s.slug, mod: s.mod });
  const by = new Set(entry.by.map((s) => s.slug));
  return {
    added: entry.by.filter((s) => s.added).map(face),
    others: skillsOf(data).filter((s) => s.slug !== "perception" && !by.has(s.slug)).map(face),
  };
}

/**
 * The ways to roll an action, for its menu: each skill that can, and for an attack each multiple attack penalty, the
 * next one marked while attacks are counted. Empty when there is only the one a click rolls. Values are "skill|penalty".
 */
export function rollChoices(slug, data, tr = (key) => key) {
  const entry = slug === RECALL ? null : actionsOf(data).get(slug);
  if (!entry || (entry.by.length < 2 && !entry.action.attack)) return [];
  const several = entry.by.length > 1;
  const made = data.economy ? Math.min(2, data.economy.attacks ?? 0) : -1;
  const steps = !entry.action.attack ? [[null, ""]]
    : [...PENALTIES.map((lost) => [lost, lost ? `${tr("Map")} −${-lost}` : tr("MapNone")]), ...(several ? [] : AGILE.map(([lost, key]) => [lost, tr(key)]))];
  return entry.by.flatMap((skill, place) => steps.map(([lost, name], i) => {
    const { mod, need } = actionFace({ slug, statistic: skill.slug, lost: lost ?? 0 }, data);
    return {
      value: `${skill.slug}|${lost ?? ""}`,
      label: `${[several ? skill.label ?? tr("Perception") : "", name].filter(Boolean).join(", ")}: ${mod}${need ? ` · ${need}` : ""}`,
      cls: entry.action.attack && place === 0 && i === made ? "docker-menu-next" : "",
    };
  }));
}

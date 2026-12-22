// Counterspell with the system: what was cast lately, what a creature can spend to counter it, and the check. The
// rules are in domain/counter.js, the windows in ui/counter-window.js.
import { I18N, MODULE_ID } from "../constants.js";
import { counterOutcomes } from "../domain/counter.js";
import { spellEntries } from "./actor-data.js";

const say = (key, data) => (data ? game.i18n.format(`${I18N}.Counter.${key}`, data) : game.i18n.localize(`${I18N}.Counter.${key}`));
const esc = (text) => foundry.utils.escapeHTML(String(text ?? ""));
const slugOf = (item) => item?.slug ?? item?.system?.slug ?? "";

const MYTHIC = "mythic-counterspell";
const MASTERS = "masters-counterspell";
export const COUNTER_SLUGS = new Set(["counterspell", "counterspell-prepared", "counterspell-spontaneous", MASTERS, MYTHIC]);
// Feats that let a Counterspell spend something else than the same spell: the GM is told, and decides.
const LOOSER = new Set(["clever-counterspell", "sin-counterspell"]);
// The system marks a chat card from actually casting with this, not one that only shows the spell.
const CAST = "origin:action:slug:cast-a-spell";
const LOOK_BACK = 40;

const mythicPoints = (actor) => Number(actor?.system?.resources?.mythicPoints?.value) || 0;

/** What the one countering brings: the feat used, whether Mythic Counterspell is there (and affordable), and feats the GM should know of. */
export function counterFeats(actor, item) {
  const items = [...(actor.itemTypes?.feat ?? []), ...(actor.itemTypes?.action ?? [])];
  const slug = slugOf(item);
  const owned = new Set(items.map(slugOf));
  return {
    slug,
    masters: slug === MASTERS,
    mythic: owned.has(MYTHIC) && mythicPoints(actor) > 0,
    // Mythic Counterspell alone: there is no plain one to fall back to.
    mythicOnly: ![...COUNTER_SLUGS].some((s) => s !== MYTHIC && owned.has(s)),
    looser: items.filter((feat) => LOOSER.has(slugOf(feat))).map((feat) => feat.name),
  };
}

/** Whether the creature has a spellcasting entry whose slots a Counterspell can spend. */
export const canCounter = (actor) => counterEntriesOf(actor).length > 0;
const counterEntriesOf = (actor) => [...(actor?.spellcasting?.regular ?? [])].filter((entry) => entry.isPrepared || entry.isSpontaneous || entry.isFlexible);

/** The creature's prepared and spontaneous spellcasting, as counterSlots() reads it. */
export async function counterEntries(actor) {
  const sheets = await spellEntries(actor);
  return counterEntriesOf(actor).map((entry) => {
    const prepared = Boolean(entry.isPrepared) && !entry.isFlexible;
    const groups = sheets.find((sheet) => sheet.id === entry.id)?.groups ?? [];
    return {
      id: entry.id,
      name: entry.name,
      prepared,
      slots: prepared ? [] : Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, left: Number(entry.system.slots[`slot${i + 1}`]?.value) || 0 })),
      spells: groups.filter((group) => group.id !== "cantrips").flatMap((group) => group.spells.map((spell) => ({
        // The group is the slot's rank, which is what gets spent.
        id: spell.id, slug: spellSlug(actor.items.get(spell.id)), name: spell.name, img: spell.img, rank: Number(group.id), slot: spell.slot, expended: spell.expended,
      }))),
    };
  });
}

const spellSlug = (spell) => slugOf(spell) || game.pf2e.system.sluggify(spell?.name ?? "");

/** The spells others cast lately, newest first: { slug, name, img, caster, rank, dc, worse }. For the GM, who may know. */
export function recentSpells(actor, max = 3) {
  const out = [];
  for (const message of game.messages.contents.slice(-LOOK_BACK).reverse()) {
    if (out.length >= max) break;
    const origin = message.flags?.[game.system.id]?.origin;
    if (origin?.type !== "spell" || !origin.rollOptions?.includes(CAST)) continue;
    const spell = message.item;
    const caster = message.actor;
    if (!spell || !caster || caster === actor) continue;
    out.push({
      slug: spellSlug(spell),
      name: spell.name,
      img: spell.img,
      caster: message.token?.name ?? caster.name,
      rank: Number(origin.castRank) || spell.rank,
      dc: Number(spell.spellcasting?.statistic?.dc?.value) || null,
      worse: Boolean(spell.traits?.has?.("impossible")),
    });
  }
  return out;
}

const proficiencyOf = (check) => check?.modifiers?.find((m) => m.type === "proficiency" && m.enabled) ?? null;
const mythicBonus = (actor) => 10 + (game.pf2e.settings.variants.pwol.enabled ? 0 : actor.level);

/** The modifier of an entry's counteract check; with `mythic`, mythic proficiency in place of its own. */
export function counterModifier(actor, entryId, mythic = false) {
  const check = actor.spellcasting?.get?.(entryId)?.counteraction?.check;
  if (!check) return null;
  return check.mod + (mythic ? mythicBonus(actor) - (proficiencyOf(check)?.modifier ?? 0) : 0);
}

/**
 * A line on the roll's card. The system's own class for it isn't in its API; this has what its check uses, and is
 * stored as the system's, so it is still there after a Hero Point's reroll.
 */
export function note(text) {
  const source = { selector: "counteract-check", title: null, text, predicate: [], outcome: [], visibility: null };
  const made = { ...source, predicate: new game.pf2e.Predicate([]), rule: null, toObject: () => ({ ...source }), clone: () => note(text) };
  made.toHTML = () => {
    const li = document.createElement("li");
    li.className = "roll-note";
    li.innerHTML = text;
    return li;
  };
  return made;
}

const DEGREES = ["criticalFailure", "failure", "success", "criticalSuccess"];

/**
 * What the card says for each degree: countered or not, and why. All four go on it, as the system drops the lines of
 * other degrees for good, also for a reroll; renderCounterCard shows the one that was rolled. `against`: it is the spell
 * that has to counteract something.
 */
export function verdicts(spell, rank, { suppress = false, uuid = null, spell: isSpell = true, against = false } = {}) {
  return counterOutcomes(rank, spell.rank, { worse: spell.worse, suppress }).map(({ degree, counts, reach, countered, suppressed }) => {
    const words = against ? (countered ? "Through" : "Stopped") : suppressed ? "Suppressed" : `${countered ? "" : "Not"}${isSpell ? "Countered" : "Counteracted"}`;
    const why = counts === 0 ? say("WhyNone") : say(["", "WhyFailure", "WhySuccess", "WhyCritical"][counts], { rank, reach });
    return `<span class="docker-counter-verdict" data-degree="${DEGREES[degree]}"${countered && uuid ? ` data-ends="${esc(uuid)}"` : ""}><strong class="docker-counter docker-counter-${countered ? "yes" : suppressed ? "held" : "no"}"><i class="fa-solid fa-${countered ? "check" : suppressed ? "pause" : "xmark"}"></i> ${esc(say(words, { name: spell.name }))}</strong><span class="docker-counter-why">${esc(spell.worse ? `${say("Worse")} ${why}` : why)}</span></span>`;
  }).join("");
}

export function renderCounterCard(message, html) {
  const lines = html.querySelectorAll?.(".docker-counter-verdict") ?? [];
  const outcome = message.flags?.[game.system.id]?.context?.outcome;
  for (const line of lines) {
    if (line.dataset.degree !== outcome) {
      line.remove();
      continue;
    }
    line.classList.add("docker-on");
    if (line.dataset.ends && game.user.isGM) line.append(endButton(line.dataset.ends));
  }
}

/** The GM's button on the card that takes what was counteracted off the creature; a line saying so once it is gone. */
function endButton(uuid) {
  const find = () => {
    const item = fromUuidSync(uuid);
    // The card is a player's: only what sits on a creature and can be counteracted.
    return item?.actor && item.isOfType?.("effect", "condition", "affliction") ? item : null;
  };
  const gone = () => {
    const done = document.createElement("span");
    done.className = "docker-counter-why";
    done.textContent = say("Ended");
    return done;
  };
  const item = find();
  if (!item) return gone();
  const button = document.createElement("button");
  button.type = "button";
  button.className = "docker-counter-end";
  button.textContent = say("End", { name: item.name, who: item.actor.name });
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    button.disabled = true;
    await find()?.delete();
    button.replaceWith(gone());
  });
  return button;
}

/** Rolls the counteract check with `slot` against `spell`. Null when its dialog was closed. The DC shows for GMs only. */
export async function rollCounter(actor, slot, spell, { mythic = false, event = null } = {}) {
  const check = actor.spellcasting?.get?.(slot.entryId)?.counteraction?.check;
  if (!check) return null;
  const modifiers = mythic ? [new game.pf2e.Modifier({ slug: proficiencyOf(check)?.slug ?? "proficiency", label: "PF2E.TraitMythic", modifier: mythicBonus(actor), type: "proficiency" })] : [];
  const spent = say(slot.name ? "SpentSpell" : "SpentSlot", { rank: slot.rank, name: slot.name ?? "" });
  return check.roll({
    dc: { value: spell.dc, visibility: "gm" },
    label: say("CheckLabel", { name: spell.name }),
    modifiers,
    extraRollOptions: ["counteract", "action:counterspell"],
    extraRollNotes: [note(`${verdicts(spell, slot.rank)}<span class="docker-counter-why">${esc(mythic ? `${spent} · ${say("SpentPoint")}` : spent)}</span>`)],
    event,
  });
}

export const spendMythicPoint = (actor) => actor.update({ "system.resources.mythicPoints.value": Math.max(0, mythicPoints(actor) - 1) });

const QUERY = `${MODULE_ID}.counter`;

/** Asks the GM what is being countered, with `ask` when that is us. { spell, any }, or null when they declined; undefined with no GM. */
export async function askGm(request, ask) {
  if (game.user.isGM) return ask(request);
  const gm = game.users.activeGM;
  if (!gm) return undefined;
  try {
    return (await gm.query(QUERY, request)) ?? null;
  } catch (error) {
    console.warn(`${MODULE_ID} | the GM couldn't be asked about a Counterspell`, error);
    return undefined;
  }
}

export function registerCounter(ask) {
  CONFIG.queries[QUERY] = (request) => ask(request);
}

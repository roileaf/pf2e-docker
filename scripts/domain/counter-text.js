// What a feat, spell or item says about counteracting, read from its own (English) text: what it can counteract, with
// what modifier and at what rank. Pure. The player and the GM can change all of it in the window, so this only has to
// give a good start.

const SKILLS = ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine", "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery"];
const CONDITIONS = ["blinded", "clumsy", "confused", "controlled", "dazzled", "deafened", "doomed", "drained", "enfeebled", "fascinated", "fatigued", "fleeing", "frightened", "grabbed", "immobilized", "paralyzed", "petrified", "restrained", "sickened", "slowed", "stunned", "stupefied"];
// Spells an item can cast to counteract something, with a modifier of the item's own.
const CASTS = ["dispel-magic", "cleanse-affliction", "clear-mind", "sound-body", "sure-footing"];
const TRAITS = ["curse", "disease", "poison", "emotion", "fear", "mental", "possession", "polymorph", "morph", "illusion", "light", "darkness", "fire", "teleportation", "fortune", "misfortune", "scrying", "detection", "revelation", "divine", "occult"];

/** An item's description as plain sentences: links by their name, checks by their skill, rolls by their modifier. */
export function plainText(html) {
  return String(html ?? "")
    .replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, "$1")
    .replace(/@Check\[(?:type:)?([a-z-]+)[^\]]*\](?:\{([^}]*)\})?/g, (_, type, label) => `${type.replace(/-lore$/, " lore")}${/counteract/i.test(label ?? "") ? " counteract" : ""}`)
    .replace(/\[\[\/\w+ \{?1d20 ?\+ ?(\d+)[^\]]*\]\](?:\{[^}]*\})?/g, "+$1 counteract modifier")
    .replace(/<\/(?:p|li|h\d|tr|div)>/g, ". ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&(?:ndash|minus);|[–−]/g, "-").replace(/\s+/g, " ").trim();
}

// It rolls: "attempt to counteract", "attempt a Religion check to counteract", "attempts a counteract check"…
const ROLLS = /\b(?:attempts?|attempting|tries|try|rolls?|makes?)\b[^.;:]{0,60}?\bcounteract|\b(?:can(?: also| then)?|use them to) counteract\b/i;
// The other way round: what comes at it has to counteract it.
const OPPOSED = /\b(?:must|requires?|unless)\b[^.;]{0,70}\bcounteract check|\bfirst counteracts?\b|\beffect must attempt a counteract check|\bcounteract check is made against your/i;
// Talk about counteracting that isn't a check this makes.
const TALK = /\bcan be counteracted|\b(?:can't|cannot) (?:be )?counteract|\bif you (?:successfully )?counteract|^if (?:the|your) counteract|\broll twice\b|\broll the counteract check twice|\b(?:bonus|penalty) (?:to|when|on)[^.]*counteract/i;

// It has a modifier for such checks, whatever they are for (an item that grants Truesight).
const STATES = /\bcounteract (?:check )?(?:modifier|bonus)\b|\bmodifier for the (?:secret )?counteract check|\bcounteract check is \+|\busing a counteract rank/i;

const unique = (list) => [...new Set(list)];
const has = (text, word) => new RegExp(`\\b${word}\\b`, "i").test(text);

function modifiers(text) {
  const out = [];
  const fixed = [...text.matchAll(/\+(\d+)(?! (?:circumstance|status|item) bonus)/g)].map((m) => Number(m[1])).find((n) => n >= 5);
  if (fixed) return [`fixed:${fixed}`];
  if (/class DC ?-? ?10|class DC in place|class DC/i.test(text)) out.push("class-dc");
  if (/spell DC ?- ?10/i.test(text)) out.push("spell-dc");
  if (/spellcasting (?:attribute|ability|proficiency)|casting modifier|counteracting with a spell|spell attack modifier/i.test(text)) out.push("spell");
  for (const skill of SKILLS) if (new RegExp(`\\b${skill}\\b(?=[^.]{0,90}\\b(?:modifier|check|mythic|to counteract|counteract))|\\b(?:using|use)\\b[^.]{0,60}\\b${skill}\\b`, "i").test(text)) out.push(skill);
  for (const [, lore] of text.matchAll(/\b([A-Za-z]+) lore\b/gi)) out.push(`lore:${lore.toLowerCase()}`);
  if (/\battack (?:bonus|modifier|roll)/i.test(text) && !/spell attack/i.test(text)) out.push("attack");
  if (/\bperception\b/i.test(text)) out.push("perception");
  if (/\bwill save/i.test(text)) out.push("will");
  if (/\bfortitude\b[^.]*\bmodifier/i.test(text)) out.push("fortitude");
  return unique(out);
}

function traitsIn(text) {
  const plain = text.replace(/\bnon-\w+/gi, "");
  const found = TRAITS.filter((trait) => has(plain, `${trait}${/^(?:curse|disease|poison|illusion|fire)$/.test(trait) ? "s?" : ""}`));
  return unique(/\bafflictions?\b/i.test(plain) ? [...found, "curse", "disease", "poison"] : found);
}

/** What another feat's text adds to `scope` (Greater Mercy to Mercy): more conditions, or afflictions. */
export function widenScope(scope, html) {
  const text = plainText(html);
  const slugs = unique([...(scope.slugs ?? []), ...CONDITIONS.filter((c) => has(text, c))]);
  const traits = unique([...(scope.traits ?? []), ...(/\bafflictions?\b/i.test(text) ? ["curse", "disease", "poison"] : [])]);
  return { ...scope, ...(slugs.length ? { slugs } : {}), ...(traits.length ? { traits } : {}) };
}

/** "a 2nd-rank Clear Mind spell": 2. */
function rankOfCast(text, slug) {
  const said = slug && new RegExp(`\\b(\\d+)(?:st|nd|rd|th)[- ](?:rank|level) ${slug.replace("-", " ")}`, "i").exec(text);
  return said ? Number(said[1]) : null;
}

/** A number for the rank, "actor" or "item" for half of that level; null when it doesn't say. */
function rankIn(text) {
  const said = /\bcounteract (?:rank|level)s?(?: of| is| as| equal to| for this is)*:? (\d+)/i.exec(text)
    ?? /\b(\d+)(?:st|nd|rd|th)?[- ](?:rank|level) counteract/i.exec(text)
    ?? /\bcounteract\w* at (\d+)(?:st|nd|rd|th)/i.exec(text)
    ?? /\bcounteract\b[^.]{0,80}\bat (\d+)(?:st|nd|rd|th)[- ]rank/i.exec(text)
    ?? /\bcasts? (?:an? )?(\d+)(?:st|nd|rd|th)[- ]rank/i.exec(text);
  if (said) return Number(said[1]);
  if (/half (?:your|their) level|your level divided by 2/i.test(text)) return "actor";
  if (/half (?:the |this )?[\w' ]{0,20}(?:item|impulse|wand)[\w' ]{0,8} level|item(?:'s)? level/i.test(text)) return "item";
  return null;
}

/**
 * Reads `html`: null when it makes no counteract check, else { scope, with, rank, higher, repeat, opposed, casts }.
 * `scope`: { cast } what is just being cast or done, { spell } a spell's effect, { traits } and { slugs } (conditions),
 * any of them together, or { any }. `with`: what the check is rolled with. `repeat`: one check for each of several.
 * `opposed`: what comes at the creature has to counteract this instead. `casts`: the spell an item casts for it.
 */
export function counterText(html) {
  const text = plainText(html);
  if (!/counteract/i.test(text)) return null;
  const all = text.split(/(?<=[.!?;])\s+/);
  const at = all.flatMap((s, i) => (/counteract/i.test(s) ? [i] : []));
  const rolls = at.filter((i) => ROLLS.test(all[i]) && !OPPOSED.test(all[i]) && !(TALK.test(all[i]) && !/\battempts? to counteract|counteract check against/i.test(all[i])));
  const opposed = !rolls.length && at.some((i) => OPPOSED.test(all[i]));
  if (!rolls.length && !opposed) {
    if (!STATES.test(text)) return null;
    const casts = CASTS.find((slug) => has(text, slug.replace("-", " "))) ?? null;
    return { scope: { any: true }, with: modifiers(at.map((i) => all[i]).join(" ")), rank: rankOfCast(text, casts) ?? rankIn(text), higher: 0, opposed: false, repeat: false, casts };
  }
  const about = unique([...at, ...at.filter((i) => rolls.includes(i)).flatMap((i) => [i + 1])]).sort((a, b) => a - b).map((i) => all[i] ?? "").join(" ");
  const what = (opposed ? at : rolls).map((i) => all[i]).join(" ");
  const higher = Number(/rank (?:as|were|was)?(?: if it were)? ?(\d) (?:rank )?higher/i.exec(about)?.[1]) || 0;
  const scope = {};
  if (/\btriggering\b/i.test(what) || (/\btrigger\b/i.test(text) && /\bcounteract (?:it|the spell|the effect|that spell)\b/i.test(what))) scope.cast = true;
  // What it names after "counteract" counts most: a ray of light counteracts the darkness it passes through.
  const object = (opposed ? at : rolls).map((i) => /\bcounteract\b(.*)/i.exec(all[i])?.[1] ?? "").join(" ");
  const traits = traitsIn(object).length ? traitsIn(object) : traitsIn(what);
  if (traits.length) scope.traits = unique(traits);
  // The list of conditions often follows the check, or is the choice made with a feat (Mercy).
  const listed = /\bconditions?\b/i.test(what) ? CONDITIONS.filter((c) => has(`${what} ${/following|your choice|options/i.test(about + what) ? text : ""}`, c)) : CONDITIONS.filter((c) => has(what.replace(/\byou have .*/i, ""), c));
  if (listed.length) scope.slugs = listed;
  if (/\bspell effect|\b(?:single|active|ongoing|one|a) (?:\w+ ){0,3}spells?\b|\bmagic(?:al)? (?:effect|item|danger)/i.test(what)) scope.spell = true;
  if (!Object.keys(scope).length) scope.any = true;
  return {
    scope, with: modifiers(about), rank: rankIn(about), higher, opposed, casts: null,
    repeat: !opposed && /\bany number of|\beach\b|\ball (?:\w+,? ){0,3}(?:curses|diseases|poisons|effects)|\bone or more effects/i.test(what),
  };
}

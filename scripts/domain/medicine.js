// Treat Wounds and Battle Medicine: which DC, how much it heals, how long the target is immune. Pure: the feats and
// numbers come from foundry/medicine.js. The rules follow PF2e Workbench's macro, which many tables know.

/** The DCs, by the rank they need. Proficiency without level lowers the top two. */
export function dcTiers(pwol = false) {
  return [
    { rank: 1, dc: 15, bonus: 0 },
    { rank: 2, dc: 20, bonus: 10 },
    { rank: 3, dc: pwol ? 25 : 30, bonus: 30 },
    { rank: 4, dc: pwol ? 30 : 40, bonus: 50 },
  ];
}

/**
 * The skills a healer can treat with, each with the rank that caps the DC: Medicine when trained (Clever Improviser
 * counts untrained as trained), Crafting for a chirurgeon, Nature with Natural Medicine (at least trained).
 * `ranks`: { medicine, crafting, nature }; `feats`: a Set of slugs. Assurance is per skill.
 */
export function healerSkills(ranks = {}, feats = new Set()) {
  const has = (slug) => feats.has(slug);
  const assured = (skill) => has(`assurance-${skill}`) || has(`assurance:${skill}`);
  const out = [];
  const medicine = ranks.medicine ?? 0;
  if (medicine > 0 || has("clever-improviser")) out.push({ slug: "medicine", rank: Math.max(1, medicine), assurance: assured("medicine") });
  if (has("chirurgeon") && (ranks.crafting ?? 0) > 0) out.push({ slug: "crafting", rank: ranks.crafting, assurance: assured("crafting") });
  if (has("natural-medicine")) out.push({ slug: "nature", rank: Math.max(1, ranks.nature ?? 0), assurance: assured("nature") });
  return out;
}

/** How many creatures one treatment can take: Ward Medic treats 2 at expert, 4 at master, 8 at legendary. */
export const maxTargets = (battle, feats = new Set(), rank = 1) => (battle || !feats.has("ward-medic") ? 1 : 2 ** Math.max(0, rank - 1));

/** What the immunity effect is called on the target: Battle Medicine is per healer. */
export const immunityName = (battle, healer) => (battle ? `Battle Medicine by ${healer}` : "Treat Wounds");

/**
 * Everything one treatment of one target does. `o`:
 *   battle, tier (a dcTiers entry), dcMod, feats (the healer's), level (the healer's), medicineRank,
 *   target: { level, feats }, risky, mortal, baton.
 * Gives { dc, oneBetter, bonus, heal: { crit, success } (formulas), critFail ("1d8" damage), risky ("1d8" damage or
 * null), immunity: { value, unit } or null to keep the effect's own, magicHands }.
 */
export function treatment(o) {
  const feats = o.feats ?? new Set();
  const target = o.target ?? {};
  const targetFeats = target.feats ?? new Set();
  const battle = Boolean(o.battle);
  // Risky Surgery, Mortal Healing and Magic Hands are for Treat Wounds only.
  const risky = !battle && Boolean(o.risky) && feats.has("risky-surgery");
  const mortal = !battle && Boolean(o.mortal) && feats.has("mortal-healing");
  const magicHands = !battle && feats.has("magic-hands");
  const level = Number(o.level) || 0;
  const tier = o.tier ?? dcTiers()[0];
  // Robust Health and Medic Dedication are both circumstance bonuses: only the larger counts.
  const medic = feats.has("medic-dedication") ? (tier.rank - 1) * 5 : 0;
  const robust = targetFeats.has("robust-health") ? Number(target.level) || 0 : 0;
  const bonus = tier.bonus
    + Math.max(medic, robust)
    + (targetFeats.has("godless-healing") ? 5 : 0)
    + (battle && feats.has("forensic-medicine-methodology") ? level : 0)
    + (magicHands ? level : 0);
  const die = magicHands ? "d10" : "d8";
  const plus = bonus > 0 ? ` + ${bonus}` : "";
  const success = risky ? `4${die}${plus}` : mortal ? `4d8${plus}` : `2${die}${plus}`;
  // How long the target is immune: shorter with these.
  let immunity = null;
  if (feats.has("forensic-medicine-methodology") || targetFeats.has("godless-healing") || targetFeats.has("robust-health")) immunity = { value: 1, unit: "hours" };
  if (!battle && feats.has("continual-recovery")) immunity = { value: 10, unit: "minutes" };
  if (battle && o.baton) immunity = { value: 60, unit: "minutes" };
  return {
    dc: tier.dc + (Number(o.dcMod) || 0),
    oneBetter: risky || mortal,
    bonus,
    heal: { crit: `4${die}${plus}`, success },
    critFail: "1d8",
    risky: risky ? "1d8" : null,
    immunity,
    magicHands,
  };
}

/** The degree of success: 0 critical failure … 3 critical success, a natural 20 or 1 one step up or down. */
export function degreeOf(total, dc, die = null, oneBetter = false) {
  let degree = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1;
  if (die === 20) degree += 1;
  if (die === 1) degree -= 1;
  degree = Math.max(0, Math.min(3, degree));
  // Risky Surgery and Mortal Healing: a success is a critical success.
  if (oneBetter && degree === 2) degree = 3;
  return degree;
}

/** The chance of each degree, in whole percent, rolling d20 + `mod` against `dc`. [critFail, fail, success, crit]. */
export function odds(mod, dc, oneBetter = false) {
  const counts = [0, 0, 0, 0];
  for (let die = 1; die <= 20; die += 1) counts[degreeOf(die + mod, dc, die, oneBetter)] += 1;
  return counts.map((n) => n * 5);
}

/** Assurance: 10 + the proficiency bonus, no roll, no other modifiers. */
export const assuranceTotal = (proficiency) => 10 + (Number(proficiency) || 0);

/**
 * For the Battle Medicine card. `target`: the one creature targeted, and whether it can take it from this healer
 * (one immune still can while Medic Dedication is unused). `immune`: who on the side is immune to this healer, soonest
 * free first, for the hover. `left`: seconds, or null when the effect has no end.
 */
export function battleStatus(patients, medicAvailable = false) {
  const picked = patients.filter((p) => p.targeted);
  const one = picked.length === 1 ? picked[0] : null;
  const target = one ? { name: one.name, immune: Boolean(one.immune), left: one.immune?.left ?? null, can: !one.immune || medicAvailable } : null;
  const immune = patients.filter((p) => p.immune).map((p) => ({ name: p.name, img: p.img ?? null, left: p.immune.left ?? null }))
    .sort((a, b) => (a.left ?? Infinity) - (b.left ?? Infinity) || a.name.localeCompare(b.name));
  return { target, immune, medic: medicAvailable };
}

/**
 * The feats at work in this treatment, for the window's feats row: { slug, key, data } with `key` the string that says
 * what each does here. `healer`: the healer's feat slugs, level and skill rank; `patient`: the first one chosen
 * (their own feats change it too). Risky Surgery, Mortal Healing, Assurance and the Baton have switches instead.
 */
export function featsAtWork({ battle = false, feats = new Set(), level = 0, rank = 1, tier = null, patient = null, medicFree = false }) {
  const out = [];
  const add = (slug, key, data = {}) => out.push({ slug, key, data });
  if (feats.has("medic-dedication")) {
    const hp = tier ? (tier.rank - 1) * 5 : 0;
    add("medic-dedication", hp ? "FeatMedicHp" : "FeatMedicNone", { hp });
    if (battle && medicFree) add("medic-dedication", "FeatMedicAgain");
  }
  if (!battle && feats.has("ward-medic")) add("ward-medic", "FeatWard", { n: maxTargets(false, feats, rank) });
  if (!battle && feats.has("continual-recovery")) add("continual-recovery", "FeatContinual");
  if (!battle && feats.has("magic-hands")) add("magic-hands", "FeatMagicHands", { n: level });
  if (battle && feats.has("forensic-medicine-methodology")) add("forensic-medicine-methodology", "FeatForensic", { n: level });
  if (feats.has("chirurgeon")) add("chirurgeon", "FeatChirurgeon");
  if (feats.has("natural-medicine")) add("natural-medicine", "FeatNatural");
  const theirs = patient?.feats ?? new Set();
  if (theirs.has("robust-health")) add("robust-health", "FeatRobust", { name: patient.name, n: patient.level ?? 0 });
  if (theirs.has("godless-healing")) add("godless-healing", "FeatGodless", { name: patient.name });
  return out;
}

/** "52 min", "3 h": a time left, short. */
export const shortLeft = (seconds) => (seconds == null ? null : seconds >= 3600 ? { unit: "h", n: Math.ceil(seconds / 3600) } : { unit: "min", n: Math.max(1, Math.ceil(seconds / 60)) });

/** "1 hour", "10 minutes", "1 day": how long an immunity lasts, for the card. */
export function lasting({ value, unit } = {}) {
  if (!value) return "";
  const one = { minutes: "minute", hours: "hour", days: "day", rounds: "round" }[unit] ?? unit;
  return `${value} ${value === 1 ? one : `${one}s`}`;
}

/* ---------- Treat Condition (the Medic archetype) ---------- */

/** The conditions Treat Condition reduces; Holistic Care adds three. */
export function treatableConditions(feats = new Set()) {
  const out = ["clumsy", "enfeebled", "sickened"];
  if (feats.has("holistic-care")) out.push("frightened", "stupefied", "stunned");
  return out;
}

const LEVEL_DCS = [14, 15, 16, 18, 19, 20, 22, 23, 24, 26, 27, 28, 30, 31, 32, 34, 35, 36, 38, 39, 40, 42, 44, 46, 48, 50];

/** The DC for a level (Player Core, "DCs by level"): a condition's source, when we know it. */
export function levelDc(level) {
  const n = Math.round(Number(level) || 0);
  return n < 0 ? 13 : LEVEL_DCS[Math.min(25, n)];
}

/** How the condition's value moves on each degree: −2, −1, nothing, +1. */
export const conditionShift = (degree) => [1, 0, -1, -2][degree] ?? 0;

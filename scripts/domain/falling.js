// Falling: how far a fall counts for, and what it does. Half the feet fallen as bludgeoning damage, for more than 5 feet;
// whoever takes any lands prone. Pure.

const MOST = 1500;
const LEAST = 5;
/** What a soft landing, in water or snow, takes off. */
const SOFT = 20;
/** What grabbing the edge takes off, by how the check went. */
const EDGE = { criticalSuccess: 30, success: 20 };
const GOOD = new Set(["success", "criticalSuccess"]);
/** What Cat Fall takes off, by the rank in Acrobatics. */
const CAT_FALL = [10, 10, 25, 50, Infinity];

export const STEP = 5;
/** The usual DC to climb something with handholds; the GM changes it. */
export const EDGE_DC = 15;
export const ARREST_DC = 15;

/** A whole number of feet a creature can fall, in steps of 5. */
export const feetOf = (feet) => Math.max(0, Math.min(MOST, Math.round((Number(feet) || 0) / STEP) * STEP));

/** What Cat Fall takes off a fall: 0 without the feat. */
export const catFall = (has, rank = 0) => (has ? CAT_FALL[Math.max(0, Math.min(4, rank))] : 0);

const NONE = { none: true };
const less = (feet, more = {}) => ({ less: feet, ...more });
/**
 * What a creature has that softens every fall, by slug. `none`: no damage; `less`: feet shorter; `half`: of the damage, or of
 * the distance, which comes to the same; `double`; `stands`: on its feet. `worn`: a worn item, or a rune on one.
 */
export const SOFTENS = {
  wings: NONE, "wings-dragonet": NONE, "elytron-surki": NONE, "stuffed-poppet": NONE, "flying-animal": NONE, "leaf-leshy": NONE, "skyborn-tengu": NONE,
  "unbreakable-er-goblin": NONE, "elemental-eidolon": NONE, "angelic-opera-cloak": NONE, "winged-sandals": NONE, "cape-of-the-open-sky": NONE,
  "windweb-tripkee": { none: true, hand: true }, "cloudleaper-lizardfolk": { none: true, acts: true },
  "land-on-your-feet": { half: true, stands: true }, plumekith: { half: true }, "unbreakable-goblin": { half: true }, "effect-curse-of-the-skys-call": { half: true },
  "wind-pillow": less(10), "shawl-of-seasons": less(10), "gliding-membranes-lesser": less(25), "gliding-membranes-greater": less(50), "effect-jade-cat": less(20),
  "spell-effect-variable-gravity-low-gravity": less(10, { half: true }), "spell-effect-variable-gravity-high-gravity": { double: true },
};
/** What can be used while falling: on oneself, or cast by anyone at whoever falls. */
export const SAVES = {
  "impressive-landing": less(10, { stands: true }), "cushion-landing": less(15, { stands: true }), "aerial-cloak": less(30), "tumblers-belt": less(120, { stands: true }),
  "dragonauts-wingsuit": NONE, "jade-cat": less(20, { free: true }), blastback: NONE,
  "gentle-landing": { none: true, others: true }, "feather-fall": { none: true, others: true }, "air-cushion": { none: true, others: true },
};
/** The fall of whoever uses one counts from how far up: Impressive Landing takes 10 feet, Cushion Landing 15. */
export const SAVE_FROM = { "impressive-landing": 10, "cushion-landing": 15 };

/**
 * What a fall comes to: { feet, damage, prone, holds }. `feet` is what it counts as. `check`: { slug, outcome } of the
 * reaction to it, or null; `soft`: into water or snow; `helps`: what softens it, as in SOFTENS.
 */
export function fallOf({ feet, helps = [], check = null, soft = false }) {
  const good = GOOD.has(check?.outcome);
  const holds = check?.slug === "grab-an-edge" && good;
  const arrested = check?.slug === "arrest-a-fall" && good;
  const counts = Math.max(0, feetOf(feet) - helps.reduce((sum, help) => sum + (help.less ?? 0), 0) - (soft ? SOFT : 0) - (holds ? EDGE[check.outcome] : 0));
  const times = helps.reduce((all, { half, double }) => all * (half ? 0.5 : 1) * (double ? 2 : 1), 0.5);
  const damage = arrested || counts <= LEAST || helps.some(({ none }) => none) ? 0 : Math.floor(counts * times);
  return { feet: counts, damage, prone: damage > 0 && !holds && !helps.some(({ stands }) => stands), holds };
}

/** Whether a creature has to Fly yet this turn or falls. `left`: the actions it has left, null when nobody counts them; `held`: the height at which something holds it up. */
export const mustFly = ({ up, height, flies, flew, left = null, held = null }) => Boolean(flies && up > 0 && !flew && held !== height && (left === null || left <= 1));

/** Whether a turn that is over ends in a fall. */
export const dropsAtEnd = (facts) => mustFly({ ...facts, left: null });

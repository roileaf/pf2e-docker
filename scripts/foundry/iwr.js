// What a creature would lose to a damage roll, before anyone applies it: the system only works that out while it does.
// It follows the system's own order; where a rule bends it (bypassed or redirected resistances, effects on the damage a
// creature takes), `sure` is false and the number is the roll's.
const highest = (entries) => entries.reduce((best, entry) => (entry && (!best || entry.value > best.value) ? entry : best), null);
const nameOf = (entry) => String(entry.typeLabel ?? entry.type ?? "").toLowerCase();
const PRECISION = "damage:component:precision";

/** What one kind of damage in the roll comes to: { total, why: [{ kind, label }] }. */
function instanceLoss(actor, roll, instance, options, once) {
  const { immunities, weaknesses, resistances } = actor.attributes;
  const crit = roll.options.degreeOfSuccess === 3;
  const about = new Set([...instance.formalDescription, ...options]);
  const full = Math.max(instance.total, 0);
  if (!actor.isAffectedBy(instance.type)) return { total: 0, why: [{ kind: "Unharmed", label: "" }] };
  const immune = immunities.find((entry) => entry.type !== "critical-hits" && entry.test(about));
  if (immune) return { total: 0, why: [{ kind: "Immune", label: nameOf(immune) }] };
  const why = [];
  const plain = instance.critImmuneTotal ?? full;
  const noCrit = crit && plain < full ? immunities.find((entry) => entry.type === "critical-hits" && entry.test(about)) : null;
  let total = noCrit ? plain : full;
  if (noCrit) why.push({ kind: "Immune", label: nameOf(noCrit) });
  const precise = new Set([...about, PRECISION]);
  const precision = noCrit ? Math.floor(instance.componentTotal("precision") / 2) : instance.componentTotal("precision");
  const noPrecision = precision > 0 ? immunities.find((entry) => entry.type === "precision" && entry.test(precise)) : null;
  if (noPrecision) {
    total -= Math.min(precision, total);
    why.push({ kind: "Immune", label: nameOf(noPrecision) });
  }
  if (total <= 0) return { total: 0, why };
  const weak = highest([
    ...weaknesses.filter((entry) => !once.includes(entry) && entry.test(about)),
    precision > 0 ? weaknesses.find((entry) => entry.type === "precision" && entry.test(precise)) : null,
    instance.componentTotal("splash") ? weaknesses.find((entry) => entry.type === "splash-damage") : null,
  ]);
  if (weak) {
    total += weak.value;
    why.push({ kind: "Weak", label: `${nameOf(weak)} ${weak.value}` });
  }
  const critical = crit && plain < full ? resistances.find((entry) => entry.type === "critical-hits") : null;
  const against = precision > 0 && !noPrecision ? resistances.find((entry) => entry.type === "precision" && entry.test(precise)) : null;
  const resisted = highest([
    ...resistances.filter((entry) => entry.test(about)).map((entry) => ({ label: nameOf(entry), value: entry.getDoubledValue(about) })),
    critical && { label: nameOf(critical), value: Math.min(critical.getDoubledValue(about), full - plain) },
    against && { label: nameOf(against), value: Math.min(against.getDoubledValue(about), precision) },
  ]);
  if (resisted?.value) {
    total -= Math.min(total, resisted.value);
    why.push({ kind: "Resists", label: `${resisted.label} ${resisted.value}` });
  }
  return { total, why };
}

/** { total, why: [{ kind, label }] of what changed it, sure }. `options`: the roll options the damage is applied with. */
export function expectedLoss(actor, roll, options = new Set()) {
  const { immunities = [], weaknesses = [], resistances = [] } = actor.attributes ?? {};
  const bypass = roll.options?.bypass;
  const bent = [bypass?.immunity?.redirect, bypass?.resistance?.ignore, bypass?.resistance?.redirect].some((list) => list?.length);
  const received = [actor.synthetics?.modifiers, actor.synthetics?.damageDice].some((map) => map?.["damage-received"]?.length);
  const unsure = { total: roll.total, why: [], sure: false };
  if (received) return unsure;
  let total = roll.total;
  let why = [];
  if (game.pf2e.settings.iwr && (immunities.length || weaknesses.length || resistances.length || roll.instances.some((instance) => !actor.isAffectedBy(instance.type)))) {
    if (bent) return unsure;
    const instances = roll.instances.filter((instance) => !instance.persistent || instance.options.evaluatePersistent);
    const once = weaknesses.filter((entry) => entry.applyOnce && instances.some((instance) => entry.test([...instance.formalDescription, ...options])));
    const parts = instances.map((instance) => instanceLoss(actor, roll, instance, options, once));
    total = parts.reduce((sum, part) => sum + part.total, 0) + once.reduce((sum, entry) => sum + entry.value, 0);
    why = [...parts.flatMap((part) => part.why), ...once.map((entry) => ({ kind: "Weak", label: `${nameOf(entry)} ${entry.value}` }))];
  }
  const { hardness = 0 } = actor;
  if (hardness > 0 && total > 0) {
    // Adamantine halves it, by grades this doesn't go into.
    if (roll.materials?.has?.("adamantine")) return unsure;
    total = Math.max(0, total - hardness);
    why.push({ kind: "Hard", label: String(hardness) });
  }
  return { total, why, sure: true };
}

/** A creature's hit points after losing `loss`: temporary ones and stamina go first. Null for one without any. */
export function hpAfter(actor, loss) {
  const hp = actor.attributes?.hp;
  if (!hp?.max) return null;
  const spare = (hp.temp || 0) + (hp.sp?.value || 0);
  return { now: hp.value, then: Math.max(0, hp.value - Math.max(0, loss - spare)), max: hp.max };
}

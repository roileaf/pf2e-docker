// Why a target is off-guard to a creature, and where to stand to make it so. PF2e decides who flanks; the squares to
// flank from are worked out here (domain/flank.js), from what this user can see.
import { flankSpots, nearestSpot } from "../domain/flank.js";

const LAYER = "pf2e-docker.flank";
const BEST = 0xe0b04c;
const OTHER = 0x8fa3c8;

const squares = ({ document: doc }) => {
  const { size } = canvas.grid;
  return { x: Math.round(doc._source.x / size), y: Math.round(doc._source.y / size), w: Math.max(1, Math.round(doc.width)), h: Math.max(1, Math.round(doc.height)) };
};
const alliesOf = (from) => canvas.tokens.placeables.filter((other) => other !== from && other.visible && other.actor?.isAllyOf?.(from.actor));

/** The ally it is flanked with, or null: some feats need no one opposite. */
const partner = (from, target) => alliesOf(from).find((ally) => ally.canFlank?.(target) && from.onOppositeSides?.(from, ally, target)) ?? null;

/** Whether the target is off-guard to `from`, and through what: { offGuard, flanked, by }. `by`: an ally or a condition. */
export function offGuardTo(from, target) {
  const condition = target?.actor?.getCondition?.("off-guard");
  let flanked = false;
  try {
    flanked = Boolean(from?.isFlanking?.(target));
  } catch {
    // an unusual token; the system decides when rolling
  }
  if (flanked) return { offGuard: true, flanked, by: partner(from, target)?.name ?? "" };
  const cause = condition?.appliedBy;
  return { offGuard: Boolean(condition), flanked, by: cause?.type === "condition" ? cause.name : "" };
}

/** Where `from` flanks an enemy with someone already in place, nearest first: { name, distance, spot, spots, size }, or null. */
export function flankPlan(from, target) {
  const attributes = [from?.actor, target?.actor].map((actor) => actor?.system?.attributes?.flanking);
  if (!game.combat?.started || !canvas.grid?.isSquare || !game.pf2e.settings.automation.flanking) return null;
  if (!attributes[0]?.canFlank || !attributes[1]?.flankable || !attributes[1]?.offGuardable || target.actor.isDead || !from.actor.canAttack || from.actor.isAllyOf(target.actor)) return null;
  const { distance, size } = canvas.grid;
  const me = squares(from);
  const at = squares(target);
  const reach = Math.max(1, Math.floor(from.actor.getReach({ action: "attack" }) / distance));
  const others = canvas.tokens.placeables.filter((token) => ![from, target].includes(token) && token.visible && token.actor && !token.actor.isDead && ["character", "npc", "familiar"].includes(token.actor.type));
  const taken = others.map(squares);
  const plans = alliesOf(from).filter((ally) => ally.canFlank?.(target)).map((ally) => ({ ally, spots: flankSpots({ me, target: at, ally: squares(ally), reach, taken }) })).filter(({ spots }) => spots.length);
  if (!plans.length) return null;
  const middle = ({ x, y }) => ({ x: (x + me.w / 2) * size, y: (y + me.h / 2) * size });
  const backend = CONFIG.Canvas.polygonBackends.move;
  const walls = canvas.walls.placeables.length > 0;
  const wall = walls ? (a, b) => backend.testCollision(middle(a), middle(b), { type: "move", mode: "any" }) : undefined;
  const blocked = [at, ...others.filter((token) => !token.actor.isAllyOf(from.actor)).map(squares)];
  const found = nearestSpot({ me, spots: plans.flatMap(({ spots }) => spots), blocked, wall });
  if (!found) return null;
  const { ally, spots } = plans.find((plan) => plan.spots.some(({ x, y }) => x === found.spot.x && y === found.spot.y));
  return { name: ally.name, distance: `${found.cost * distance} ${canvas.grid.units}`, spot: found.spot, spots, size: me };
}

/** Marks the squares on the map: the nearest in gold. */
export function showSpots({ spot, spots, size: { w, h } }) {
  const { grid } = canvas.interface;
  const { size } = canvas.grid;
  hideSpots();
  grid.addHighlightLayer(LAYER);
  const mark = ({ x, y }, color, alpha) => {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) grid.highlightPosition(LAYER, { x: (x + i) * size, y: (y + j) * size, color, border: color, alpha });
  };
  mark(spot, BEST, 0.45);
  // A bigger creature's places overlap: only the nearest is marked then.
  if (w === 1 && h === 1) for (const other of spots) if (other.x !== spot.x || other.y !== spot.y) mark(other, OTHER, 0.2);
}

export const hideSpots = () => canvas?.interface?.grid?.destroyHighlightLayer?.(LAYER);

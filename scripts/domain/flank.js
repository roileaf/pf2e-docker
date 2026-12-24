// Where to stand to flank, on a square grid. Everything is in squares: { x, y, w, h }. Pure.

const middle = ({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 });
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Squares from one to the other along an axis: 0 in line, 1 next to each other. */
const gap = (a, aSize, b, bSize) => Math.max(0, a >= b + bSize ? a - b - bSize + 1 : b - a - aSize + 1);

/** Whether `b` is within a reach of so many squares. A reach of 2 also gets the second square diagonally. */
export function inReach(a, b, reach) {
  const [dx, dy] = [gap(a.x, a.w, b.x, b.w), gap(a.y, a.h, b.y, b.h)];
  const far = Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2);
  return far <= reach || (reach === 2 && dx === 2 && dy === 2);
}

/** Whether the line from `a` to `b` crosses the segment, its ends counting, as Foundry decides it. */
function crosses(a, b, c, d) {
  const side = (p, q, r) => (p.y - r.y) * (q.x - r.x) - (p.x - r.x) * (q.y - r.y);
  const [one, two] = [side(a, b, c), side(a, b, d)];
  return !(one === 0 && two === 0) && one * two <= 0 && side(c, d, a) * side(c, d, b) <= 0;
}

/** Whether two creatures stand on opposite sides, or corners, of a third: PF2e's own test. */
export function opposite(a, b, target) {
  const [from, to] = [middle(a), middle(b)];
  const [left, top, right, bottom] = [target.x, target.y, target.x + target.w, target.y + target.h];
  const side = (x1, y1, x2, y2) => crosses(from, to, { x: x1, y: y1 }, { x: x2, y: y2 });
  return (side(left, top, left, bottom) && side(right, top, right, bottom)) || (side(left, top, right, top) && side(left, bottom, right, bottom));
}

/** The squares (a creature's top left one) from which `me` flanks `target` with `ally`. `taken`: where others stand. */
export function flankSpots({ me, target, ally, reach, taken = [] }) {
  const spots = [];
  for (let x = target.x - me.w - reach + 1; x <= target.x + target.w + reach - 1; x++) {
    for (let y = target.y - me.h - reach + 1; y <= target.y + target.h + reach - 1; y++) {
      const spot = { ...me, x, y };
      if (!overlaps(spot, target) && inReach(spot, target, reach) && opposite(spot, ally, target) && !taken.some((other) => overlaps(spot, other))) spots.push({ x, y });
    }
  }
  return spots;
}

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * The nearest of `spots` on foot: { spot, cost } in squares, every second diagonal counting twice, or null when none is
 * within `most`. `blocked`: who can't be walked through; `wall(a, b)`: whether something stands between two squares.
 */
export function nearestSpot({ me, spots, blocked = [], wall = () => false, most = 12 }) {
  const goals = new Set(spots.map(({ x, y }) => `${x},${y}`));
  if (!goals.size) return null;
  const best = new Map([[`${me.x},${me.y},0`, 0]]);
  const rings = [[{ x: me.x, y: me.y, odd: 0 }]];
  for (let cost = 0; cost <= most; cost++) {
    for (const at of rings[cost] ?? []) {
      if (best.get(`${at.x},${at.y},${at.odd}`) !== cost) continue;
      if (goals.has(`${at.x},${at.y}`)) return { spot: { x: at.x, y: at.y }, cost };
      for (const [dx, dy] of STEPS) {
        const diagonal = dx !== 0 && dy !== 0;
        const next = { x: at.x + dx, y: at.y + dy, odd: diagonal ? 1 - at.odd : at.odd };
        const sum = cost + 1 + (diagonal ? at.odd : 0);
        const key = `${next.x},${next.y},${next.odd}`;
        if (sum > most || (best.get(key) ?? Infinity) <= sum) continue;
        if (blocked.some((other) => overlaps({ ...me, x: next.x, y: next.y }, other)) || wall(at, next)) continue;
        best.set(key, sum);
        (rings[sum] ??= []).push(next);
      }
    }
  }
  return null;
}

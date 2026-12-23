// What the end of a creature's turn leaves to do: take the persistent damage the system rolled, the flat check that ends
// it, and Frightened going down. Worked out from the chat and from what each turn's end was noted with. Pure.

// Rolls of one turn's end come together; the clocks of two computers differ a little.
const NEAR = 60 * 1000;
// A turn's end is noted right after its rolls; earlier than them by more than this, it is the turn before.
const EARLY = 5 * 1000;

/**
 * The cards, oldest first: [{ id, actor, token, time, lines, fright }]. Facts, in the chat's order:
 * - { kind: "persistent", id, actor, token, item, time, … }: `item` is the condition's uuid
 * - { kind: "taken", actor, item, damage }: `damage` is known when taken from the dock
 * - { kind: "flat", actor, item, total, outcome }
 * `turns`: [{ id, actor, token, at, from, … }], Frightened as it was when the turn ended.
 */
export function endCards(facts, turns = []) {
  const cards = [];
  const lines = () => cards.flatMap((card) => card.lines);
  for (const fact of facts) {
    const mine = (line) => line.actor === fact.actor && line.item === fact.item;
    if (fact.kind === "persistent") {
      let card = cards.findLast((c) => c.actor === fact.actor);
      if (!card || Math.abs(fact.time - card.time) > NEAR || card.lines.some(mine)) cards.push(card = { id: fact.id, actor: fact.actor, token: fact.token, time: fact.time, lines: [], fright: null });
      card.lines.push({ ...fact, taken: false, check: null });
    } else if (fact.kind === "taken") {
      const line = fact.damage ? lines().find((l) => l.id === fact.damage) : lines().findLast((l) => mine(l) && !l.taken);
      if (line) line.taken = true;
    } else if (fact.kind === "flat") {
      const line = lines().findLast(mine);
      if (line) line.check = fact;
    }
  }
  // The newest first: each to the latest card that isn't a later turn's.
  for (const turn of [...turns].sort((a, b) => b.at - a.at)) {
    const card = cards.findLast((c) => c.actor === turn.actor && !c.fright && turn.at - c.time >= -EARLY && turn.at - c.time <= NEAR);
    if (card) card.fright = turn;
    else cards.push({ id: turn.id, actor: turn.actor, token: turn.token, time: turn.at, lines: [], fright: turn });
  }
  return cards.sort((a, b) => a.time - b.time);
}

/** What a line still needs: "take", "check" or "done". `gone`: its condition is no longer there to end. */
export function lineStep(line) {
  if (!line.taken) return "take";
  return line.check || line.gone ? "done" : "check";
}

/** What Frightened goes down to: by `step`, and no lower than `min`. */
export const calmed = (from, { step = 1, min = 0 } = {}) => Math.min(from, Math.max(from - step, min, 0));

/** How many things on a card are left to do. */
export const leftToDo = (card) => card.lines.filter((line) => lineStep(line) !== "done").length + (card.fright && card.fright.now === undefined ? 1 : 0);

// Getting a weapon ready to strike with.

// What gets it in hand, the most direct first. "grip" only helps when it adds a hand.
const READYING = ["draw", "pick-up", "retrieve"];

/**
 * Which of a weapon's buttons makes it ready: drawn, picked up, or taken out of its container, in as many hands as it
 * needs, or held in both hands when it is in one. -1 when none does. `auxiliaries`: [{ annotation, hands }].
 */
export function readyingIndex(auxiliaries, hands = 1) {
  for (const way of READYING) {
    const enough = auxiliaries.findIndex((aux) => aux.annotation === way && aux.hands >= hands);
    if (enough >= 0) return enough;
    // A container hands it over in one hand; the other hand comes next.
    const any = auxiliaries.findIndex((aux) => aux.annotation === way);
    if (any >= 0) return any;
  }
  return auxiliaries.findIndex((aux) => aux.annotation === "grip" && aux.hands >= hands && hands > 1);
}

// The cards above the dock while dice are still rolling on the screen: none tells a result before its dice have landed.

/**
 * `entries` as they are to be shown now. One about a roll in the air stays as it was `drawn` before ({ html, settled } by
 * key), marked `rolling`, or away if it wasn't there yet. `tells(entry)`: the messages it is about; `flying(message)`:
 * whether its dice are still rolling.
 */
export function holdBack(entries, { tells, flying, drawn }) {
  return entries.flatMap((entry) => {
    if (!tells(entry).some((message) => message && flying(message))) return [entry];
    const before = drawn.get(entry.key);
    return before ? [{ ...entry, ...before, rolling: true }] : [];
  });
}

/** What any card is about: its own message, its damage and its creatures' saves; `tells`: what else it says it is. */
export const toldBy = ({ card, rows = [], tells = [] }) => [card.message, card.damage?.message, ...rows.map((row) => row.save?.message), ...tells];

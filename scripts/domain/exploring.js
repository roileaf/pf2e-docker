// What the party does while exploring, and what that means once a fight starts. Pure.

/** The activities every character can pick, by their slugs in the system. */
export const ACTIVITIES = Object.freeze(["avoid-notice", "defend", "detect-magic", "follow-the-expert", "hustle", "investigate", "repeat-a-spell", "scout", "search"]);

/** What to roll initiative with: Stealth for someone avoiding notice; null for the usual. */
export const initiativeWith = (slugs) => (slugs.includes("avoid-notice") ? "stealth" : null);

/**
 * The bonus the party's scouts give a character: { value, by }, or null. `party`: [{ id, name, scouts, incredible }].
 * They don't add up, and Incredible Scout's is for the others.
 */
export function scoutBonus(party, id) {
  if (!party.some((member) => member.id === id)) return null;
  return party.filter(({ scouts }) => scouts).map((member) => ({ value: member.incredible && member.id !== id ? 2 : 1, by: member.name }))
    .sort((a, b) => b.value - a.value)[0] ?? null;
}

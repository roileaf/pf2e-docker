// The 3D dice of Dice So Nice, or a module that takes its place: which rolls in the chat are still rolling on this screen.
import { setting } from "../settings.js";

const flying = new Set();
// Should a throw never be said to have ended.
const LONGEST = 60 * 1000;

/** A message is in the chat: keeps it as rolling until its dice land here, then calls `landed`. */
export function noteDice(message, landed) {
  const wait = game.dice3d?.waitFor3DAnimationByMessageID;
  if (!wait || !message.rolls?.length || !setting("cardsWait")) return;
  const { id } = message;
  flying.add(id);
  const down = () => {
    clearTimeout(late);
    if (flying.delete(id)) landed();
  };
  const late = setTimeout(down, LONGEST);
  // At once where it has no dice to show, and where the chat doesn't wait for them either.
  void wait.call(game.dice3d, id).then(down, down);
}

/** Whether a message's dice are still rolling. `message`: itself, or its id. */
export const isFlying = (message) => flying.has(message.id ?? message);

/** The roll of a creature still in the air that came to `total`, for what is kept without its message; or null. */
export const flyingRoll = (actor, total) => [...flying].find((id) => {
  const message = game.messages.get(id);
  return message?.actor === actor && message.rolls[0]?.total === total;
}) ?? null;

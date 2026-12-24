// Moves loot from the defeated, or a chest, to the party. The piles are kept in a world setting, so everyone sees the
// same and a reload loses nothing. Only a GM writes: players ask the active GM, who handles one request at a time, so
// the first to click gets the item.
import { MODULE_ID } from "../constants.js";
import { covers, defeated, freeOf, hasCoins, isFree, isWorthwhile, nextTick, purse, splitCoins, sumCoins } from "../domain/loot.js";
import { setting } from "../settings.js";
import { partyMembers } from "../ui/party.js";

const QUERY = `${MODULE_ID}.loot`;
const MAX_PILES = 4;
const BORROWED = new Set(["minion", "eidolon"]);

export const piles = () => (setting("lootEnabled") ? setting("loot") ?? [] : []);

/** Who shares the coins: the party's characters, not their companions. */
export const sharers = () => partyMembers().filter((actor) => actor.type === "character" && !(actor.system?.traits?.value ?? []).some((trait) => BORROWED.has(trait)));

/** An actor, a token's own included; null once its token is gone. */
async function find(uuid) {
  try {
    return (await fromUuid(uuid)) ?? null;
  } catch {
    return null;
  }
}

/** Can be handed out: not its fists, nor something that ends by itself. */
const isLoot = (item) => !item.isCurrency && item.quantity > 0 && item.system?.category !== "unarmed" && !item.system?.temporary;

/** A pile of what these actors carry. The items are copied too: a GM may clear the bodies away first. */
export function gather(actors) {
  const sources = actors.map((actor) => ({ actor: actor.uuid, name: actor.token?.name ?? actor.name, coins: purse(actor.inventory?.coins) }));
  const entries = actors.flatMap((actor) => [...(actor.inventory?.contents ?? [])].filter(isLoot).map((item) => ({
    key: foundry.utils.randomID(),
    actor: actor.uuid,
    item: item.id,
    // An unidentified item goes by its unidentified name, as on a sheet.
    name: item.name,
    img: item.img,
    type: item.type,
    quantity: item.quantity,
    on: true,
    source: item.toObject(),
    to: null,
  })));
  return { id: foundry.utils.randomID(), at: Date.now(), shown: false, sources, entries, coins: sumCoins(sources.map(({ coins }) => coins)), coinsTo: null };
}

let queue = Promise.resolve();

/** One at a time, whatever became of the one before. */
function inTurn(work) {
  const done = queue.then(work);
  queue = done.catch(() => {});
  return done;
}

const save = (list) => game.settings.set(MODULE_ID, "loot", list.slice(-MAX_PILES));

/** Adds a pile for the GM to look through. Its id, or null with nothing to loot. */
export const addPile = (actors) => inTurn(async () => {
  const pile = gather(actors);
  if (!isWorthwhile(pile)) return null;
  await save([...foundry.utils.deepClone(setting("loot") ?? []), pile]);
  return pile.id;
});

const carried = (data) => {
  const { _id, ...copy } = foundry.utils.deepClone(data);
  copy.system.containerId = null;
  copy.system.equipped = { carryType: "worn", handsHeld: 0 };
  return copy;
};

/** Gives an item to `target`. "gone" when someone emptied the pockets by hand. */
async function hand(entry, target) {
  const owner = await find(entry.actor);
  const item = owner?.items.get(entry.item);
  if (owner && !item) {
    entry.gone = true;
    return "gone";
  }
  const data = carried(item?.toObject() ?? entry.source);
  const [made] = await target.inventory.add([data], { stack: true });
  if (!made) return "failed";
  if (item) {
    // What is in a bag is handed out by itself, so it stays behind.
    const inside = [...(item.contents ?? [])].map(({ id }) => ({ _id: id, "system.containerId": null }));
    if (inside.length) await owner.updateEmbeddedDocuments("Item", inside);
    await item.delete();
  }
  entry.quantity = data.system.quantity;
  entry.to = { uuid: target.uuid, name: target.name, item: made.id };
  return "ok";
}

/** Takes an item back, to where it was. "spent" when they no longer have it. */
async function takeBack(entry) {
  const holder = await find(entry.to.uuid);
  const item = holder?.items.get(entry.to.item);
  const left = (item?.quantity ?? 0) - entry.quantity;
  if (!item || left < 0) return "spent";
  const owner = await find(entry.actor);
  if (owner) {
    const data = carried(entry.source);
    data.system.quantity = entry.quantity;
    const [made] = await owner.inventory.add([data], { stack: false });
    if (!made) return "failed";
    entry.item = made.id;
  }
  if (left) await item.update({ "system.quantity": left });
  else await item.delete();
  entry.to = null;
  return "ok";
}

/** Hands the coins out: split between the characters, what is left over to the stash, or all to the stash. */
async function handCoins(pile, kind) {
  const party = game.actors.party;
  const heroes = kind === "split" ? sharers() : [];
  if (kind === "split" ? !heroes.length : !party) return "failed";
  const from = [];
  for (const { actor: uuid, coins } of pile.sources) {
    const actor = await find(uuid);
    from.push({ uuid, actor, coins: actor ? purse(actor.inventory.coins) : coins });
  }
  const all = sumCoins(from.map(({ coins }) => coins));
  if (!hasCoins(all)) {
    pile.coins = {};
    return "gone";
  }
  const { each, rest } = kind === "split" ? splitCoins(all, heroes.length) : { each: {}, rest: all };
  if (hasCoins(rest) && !party) return "failed";
  for (const { actor, coins } of from) if (actor && hasCoins(coins)) await actor.inventory.removeCoins(coins);
  const given = [...(hasCoins(each) ? heroes.map((actor) => ({ actor, coins: each })) : []), ...(hasCoins(rest) ? [{ actor: party, coins: rest }] : [])];
  for (const { actor, coins } of given) await actor.inventory.addCoins(coins);
  pile.coins = all;
  pile.coinsTo = { kind, from: from.map(({ uuid, coins }) => ({ uuid, coins })), given: given.map(({ actor, coins }) => ({ uuid: actor.uuid, coins })) };
  return "ok";
}

async function takeCoinsBack(pile) {
  const given = [];
  for (const { uuid, coins } of pile.coinsTo.given) given.push({ actor: await find(uuid), coins });
  // All of it or none of it.
  if (given.some(({ actor, coins }) => !actor || !covers(actor.inventory.coins, coins))) return "spent";
  for (const { actor, coins } of given) await actor.inventory.removeCoins(coins);
  for (const { uuid, coins } of pile.coinsTo.from) {
    const owner = hasCoins(coins) ? await find(uuid) : null;
    await owner?.inventory.addCoins(coins);
  }
  pile.coinsTo = null;
  return "ok";
}

/** What a player may ask for, of what they are shown. */
const ASKS = {
  take: async (pile, { key, to }) => {
    const entry = pile.entries.find((e) => e.key === key);
    if (!pile.shown || !entry?.on) return "gone";
    if (!isFree(entry)) return "late";
    const target = to === "stash" ? game.actors.party : partyMembers().find((actor) => actor.uuid === to);
    return target ? hand(entry, target) : "failed";
  },
  coins: async (pile, { kind }) => {
    if (!pile.shown || !hasCoins(pile.coins)) return "gone";
    return pile.coinsTo ? "late" : handCoins(pile, kind === "split" ? "split" : "stash");
  },
};

const GM_DOES = {
  tick: (pile, { key }) => {
    const entry = pile.entries.find((e) => e.key === key);
    if (entry && isFree(entry)) entry.on = !entry.on;
    return "ok";
  },
  tickAll: (pile, { actor }) => {
    const free = freeOf(pile, actor || null);
    const on = nextTick(free);
    for (const entry of free) entry.on = on;
    return "ok";
  },
  show: (pile) => {
    pile.shown = !pile.shown;
    return "ok";
  },
  undo: (pile, { key }) => {
    const entry = pile.entries.find((e) => e.key === key);
    return entry?.to ? takeBack(entry) : "ok";
  },
  undoCoins: (pile) => (pile.coinsTo ? takeCoinsBack(pile) : "ok"),
};

/** Carries a request out on a GM's computer: "ok", or why not. */
const carryOut = (does, request) => inTurn(async () => {
  const list = foundry.utils.deepClone(piles());
  const pile = list.find(({ id }) => id === request.pile);
  const work = Object.hasOwn(does, request.does) ? does[request.does] : null;
  if (!pile || !work) return "gone";
  const answer = await work(pile, request);
  if (answer !== "late") await save(list);
  return answer;
});

/** Does it here for a GM; a player's goes to the active one. "nogm" without one. */
export async function ask(request) {
  try {
    if (Object.hasOwn(ASKS, request.does)) {
      const gm = game.users.activeGM;
      if (!gm) return "nogm";
      return gm.isSelf ? await carryOut(ASKS, request) : await gm.query(QUERY, request);
    }
    return game.user.isGM ? await carryOut(GM_DOES, request) : "failed";
  } catch (error) {
    console.error(`${MODULE_ID} | loot`, error);
    return "failed";
  }
}

/** Puts a pile away for everyone. What nobody took stays where it was. */
export const closePile = (id) => inTurn(() => save(foundry.utils.deepClone(setting("loot") ?? []).filter((pile) => pile.id !== id)));

const isBody = (actor) => actor?.type === "npc" && !actor.hasPlayerOwner && Boolean(actor.isDead);
const isChest = (actor) => actor?.type === "loot" && !actor.isMerchant;

/** What the GM means to hand out: the selected chests and bodies, else every body on the scene. */
export function lootable() {
  const actors = (tokens) => [...new Map(tokens.map(({ actor }) => actor).filter((actor) => isBody(actor) || isChest(actor)).map((actor) => [actor.uuid, actor])).values()];
  const picked = actors(canvas?.tokens?.controlled ?? []);
  return picked.length ? picked : actors(canvas?.tokens?.placeables ?? []).filter(isBody);
}

export function registerLoot() {
  CONFIG.queries[QUERY] = (request) => (game.user.isActiveGM ? carryOut(ASKS, request) : "nogm");
  // The active GM's computer looks through what the fight left.
  Hooks.on("deleteCombat", (combat) => {
    if (!game.user.isActiveGM || !combat.started || !setting("lootEnabled")) return;
    const actors = defeated([...combat.combatants]);
    if (actors.length) void addPile(actors);
  });
}

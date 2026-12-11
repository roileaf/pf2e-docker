// Right-click the dock's portrait: the GM shows the creature's portrait or token image to the players, in Foundry's
// own image window.
import { I18N } from "../constants.js";
import { tokensSetNames } from "../foundry/creature.js";
import { openMenu } from "./menu.js";
import { tokenFor } from "./overlay.js";

const t = (key) => game.i18n.localize(`${I18N}.Dock.ShowImage.${key}`);

/** { value: "portrait" | "token", img } for each picture there is; the same one is offered once. */
export function imagesOf(actor, token = null) {
  const src = token?.document?.texture?.src ?? actor?.prototypeToken?.texture?.src;
  return [["portrait", actor?.img], ["token", src]]
    // A "*" stands for a picture picked at random when the token is placed.
    .filter(([, img], i, all) => img && !img.includes("*") && all.findIndex((other) => other[1] === img) === i)
    .map(([value, img]) => ({ value, img }));
}

/** Opens one of `imagesOf` for every player, with the creature's name unless they don't know it. */
export function showImage(actor, token, { value, img }) {
  const known = actor.hasPlayerOwner || !tokensSetNames() || Boolean(token?.document?.playersCanSeeName);
  new foundry.applications.apps.ImagePopout({ src: img, uuid: actor.uuid, showTitle: known, window: { title: known ? token?.name ?? actor.name : t(value) } }).shareImage();
}

/** The menu on the portrait. Only a GM shows pictures to the table, as in Foundry itself. */
export function imageMenu(anchor, actor) {
  if (!game.user?.isGM) return false;
  const token = tokenFor(actor);
  const images = imagesOf(actor, token);
  if (!images.length) return false;
  openMenu(anchor, {
    title: t("Title"),
    cls: "docker-image-menu",
    items: images.map(({ value, img }) => ({ value, img, label: t(value) })),
    onPick: (value) => showImage(actor, token, images.find((image) => image.value === value)),
  });
  return true;
}
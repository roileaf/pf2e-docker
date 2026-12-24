// The list of whom to give something to: what each already carries, then those with nobody here to take it.
import { esc, stillImage } from "./dock-view.js";
import { pickDivider, pickRow } from "./menu.js";

/** `others`: [{ actor, ready }], see receivers in foundry/give.js. `t` reads the dock's texts. */
export function receiverRows(others, t) {
  const row = ({ actor, ready }) => {
    if (actor.type === "party") return pickRow({ value: actor.uuid, icon: "fa-solid fa-sack", name: actor.name });
    const bulk = actor.type === "character" ? actor.inventory?.bulk : null;
    const full = bulk?.isOverMax ? " docker-bad" : bulk?.isEncumbered ? " docker-warn" : "";
    const tag = bulk ? `<small class="docker-ask-tag${full}">${esc(`${t("Gear.Bulk")} ${bulk.value} / ${bulk.encumberedAfter}`)}</small>` : undefined;
    return pickRow({ value: actor.uuid, img: stillImage(actor.img), name: actor.name, tag, disabled: !ready });
  };
  const away = others.filter(({ ready }) => !ready);
  return others.filter(({ ready }) => ready).map(row).join("") + (away.length ? pickDivider(t("Gear.Away")) + away.map(row).join("") : "");
}

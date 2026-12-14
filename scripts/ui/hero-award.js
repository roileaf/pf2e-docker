// The GM's hero point popup from the party strip, in the XP popup's style: each member's points as pips to set, a row
// to give or take one from everyone, then Give, which writes them and says so in the chat.
import { esc, face, tipName } from "./dock-view.js";
import { xpChatHtml } from "./xp-award.js";
import { creatureHealth, ringOf } from "../foundry/creature.js";

const clamp = (n, max) => Math.max(0, Math.min(max, n));

/** One to everyone (`step` 1) or one back from everyone (-1), each within their own limit. Pure. */
export function stepAll(members, step) {
  for (const m of members) m.set = clamp(m.set + step, m.max);
  return members;
}

/** A pip picked: that many points, or one fewer when it is the last one lit (so the first pip can go back to 0). Pure. */
export const pipPick = (m, index) => (m.set === index + 1 ? index : index + 1);

/** What Give writes: { id, value, change } for each member whose points differ from what they have. Pure. */
export const heroWrites = (members) => members.filter((m) => m.set !== m.value).map((m) => ({ id: m.id, value: m.set, change: m.set - m.value }));

const signed = (n) => (n > 0 ? `+${n}` : `−${-n}`);

/** A member's note: their points, or the change and what they will have. */
const noteOf = (m) => (m.set === m.value ? String(m.value) : `${signed(m.set - m.value)} → ${m.set}`);

/** The line by Give: how many change, or that nothing does. */
export function heroSum(members, tr = (key) => key) {
  const n = heroWrites(members).length;
  return n ? tr("Hero.Sum").replace("{n}", n) : tr("Hero.NoChange");
}

const pips = (m) => Array.from({ length: m.max }, (_, i) => `<button type="button" class="docker-hero-pick${i < m.set ? " docker-on" : ""}${i < m.value ? " docker-had" : ""}" data-hero-pip="${esc(m.id)}" data-index="${i}" aria-label="${esc(`${m.name}: ${i + 1}`)}"></button>`).join("");

/**
 * The popup's insides. `members`: { id, name, img, ring, value, max, set, mythic }: what each has, their limit and what
 * they will have. Pure.
 */
export function heroAwardHtml(members, tr = (key) => key) {
  const rows = members.map((m) => `<div class="docker-xp-row docker-hero-row" data-hero-row="${esc(m.id)}">${face(m.img, m.ring)}<span class="docker-xp-name">${esc(m.name)}${m.mythic ? ` <em class="docker-hero-kind">${esc(tr("Hero.Mythic"))}</em>` : ""}</span><span class="docker-hero-picks">${m.max ? pips(m) : `<small>—</small>`}</span><small data-hero-note="${esc(m.id)}">${esc(noteOf(m))}</small></div>`).join("");
  return `<header>${esc(tr("Hero.Title"))}</header>`
    + `<div class="docker-xp-row docker-xp-everyone docker-hero-row"><span class="docker-xp-all-mark"><i class="fa-solid fa-users"></i></span><span class="docker-xp-name">${esc(tr("XP.Everyone"))}</span><span class="docker-hero-steps"><button type="button" data-hero-all="-1" ${tipName(tr("Hero.TakeAll"))}><i class="fa-solid fa-minus"></i></button><button type="button" data-hero-all="1" ${tipName(tr("Hero.GiveAll"))}><i class="fa-solid fa-plus"></i></button></span><small></small></div>`
    + `<div class="docker-xp-rows">${rows}</div><footer><span data-hero-sum>${esc(heroSum(members, tr))}</span><button type="button" class="docker-xp-go" data-hero-give>${esc(tr("Hero.Give"))}</button></footer>`;
}

/**
 * Opens the popup above `anchor` for `actors`. `points(actor)`: { key, value, max } or null; `write(actor, value)` sets
 * them. Give writes the changes and posts them; Enter gives, Escape or a click elsewhere closes. `step`: start with one
 * more (1) or one fewer (-1) for everyone already chosen.
 */
export function openHeroAward(anchor, actors, { tr, points, write, step = 0 }) {
  document.querySelector(".docker-menu")?.remove();
  const members = actors.map((actor) => {
    const p = points(actor);
    const value = Number(p?.value) || 0;
    return { id: actor.id, name: actor.name, img: actor.img, ring: ringOf(creatureHealth(actor, { reveal: true })), value, max: Number(p?.max) || 0, set: value, mythic: p?.key === "mythicPoints" };
  });
  if (step) stepAll(members, step);
  const box = document.createElement("div");
  box.className = "docker-menu docker-xp docker-hero-award";
  const draw = () => {
    box.innerHTML = heroAwardHtml(members, tr);
  };
  draw();
  document.body.append(box);
  const size = box.getBoundingClientRect();
  const rect = anchor?.isConnected ? anchor.getBoundingClientRect() : null;
  box.style.left = `${rect ? Math.max(8, Math.min(window.innerWidth - size.width - 8, rect.left)) : Math.round((window.innerWidth - size.width) / 2)}px`;
  box.style.top = `${!rect ? Math.round((window.innerHeight - size.height) / 2) : rect.top - size.height - 6 > 8 ? rect.top - size.height - 6 : rect.bottom + 6}px`;
  const controller = new AbortController();
  const close = () => {
    box.remove();
    controller.abort();
  };
  const give = async () => {
    close();
    const byId = new Map(actors.map((actor) => [actor.id, actor]));
    const writes = heroWrites(members);
    await Promise.all(writes.map(({ id, value }) => write(byId.get(id), value)));
    if (!writes.length) return;
    await ChatMessage.create({
      content: xpChatHtml(tr("Hero.Given"), writes.map(({ id, value, change }) => ({ name: byId.get(id)?.name, img: byId.get(id)?.img, text: `${signed(change)} → ${value}` })), "hand-sparkles"),
      speaker: ChatMessage.getSpeaker?.({ user: game.user }),
    });
  };
  box.addEventListener("click", (event) => {
    const pip = event.target.closest("[data-hero-pip]");
    const all = event.target.closest("[data-hero-all]");
    if (pip) {
      const m = members.find((x) => x.id === pip.dataset.heroPip);
      m.set = pipPick(m, Number(pip.dataset.index));
    } else if (all) stepAll(members, Number(all.dataset.heroAll));
    else if (event.target.closest("[data-hero-give]")) return void give();
    else return;
    draw();
    box.querySelector("[data-hero-give]")?.focus();
  }, { signal: controller.signal });
  // Its keys stay its own: Foundry would read digits as hotbar keys.
  box.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Enter" && !event.target.closest("[data-hero-pip], [data-hero-all]")) {
      event.preventDefault();
      void give();
    } else if (event.key === "Escape") close();
  }, { signal: controller.signal });
  document.addEventListener("pointerdown", (event) => {
    if (!box.contains(event.target) && !anchor?.contains(event.target)) close();
  }, { capture: true, signal: controller.signal });
  box.querySelector("[data-hero-give]")?.focus();
  return close;
}

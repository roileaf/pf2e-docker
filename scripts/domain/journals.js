// Journals for the GM: finding one by name, and the lists of pinned and recently opened ones. Pure.

/**
 * Every journal and page as one list to search: { uuid, name, kind: "entry"|"page", entry, path }. `entries`:
 * [{ uuid, name, path, pages: [{ uuid, name }] }], `path` the folders it sits in ("Adventure / Act 1").
 */
export function journalIndex(entries = []) {
  // What a search reads is folded once here, not on every key pressed.
  const item = (uuid, name, kind, e) => ({ uuid, name, kind, entry: e.name, path: e.path ?? "", key: fold(name), all: `${fold(name)} ${fold(e.name)} ${fold(e.path)}` });
  return entries.flatMap((e) => [item(e.uuid, e.name, "entry", e), ...(e.pages ?? []).map((p) => item(p.uuid, p.name, "page", e))]);
}

const fold = (text) => String(text ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const WORD_START = /[\s./_\-–—(,:]/;

/** How well one word fits a title: 0 at the start of one of its words, 1 inside one, 2 not in it. */
function fit(title, word) {
  let at = title.indexOf(word);
  if (at === -1) return 2;
  for (; at !== -1; at = title.indexOf(word, at + 1)) if (at === 0 || WORD_START.test(title[at - 1])) return 0;
  return 1;
}

const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * The index filtered by a search, best first. Every word must be found in the name, its journal or its folders. A page
 * is titled by its journal and its name. Words that start a word of the title come first ("hex 2" finds Hex 2.06
 * before Hex 0.02), then words inside it, then those found only in the folders; a journal before its pages, and
 * numbers in their order. At most `limit`.
 */
export function searchJournals(index, query, limit = 30) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored = [];
  for (const item of index) {
    const name = item.key ?? fold(item.name);
    const all = item.all ?? `${name} ${fold(item.entry)} ${fold(item.path)}`;
    if (!words.every((w) => all.includes(w))) continue;
    const title = item.kind === "page" ? `${fold(item.entry)} ${name}` : name;
    let rank = 0;
    for (const w of words) rank += fit(title, w);
    scored.push({ item, rank: rank * 2 + (item.kind === "page" ? 1 : 0), title });
  }
  return scored.sort((a, b) => a.rank - b.rank || natural.compare(a.title, b.title)).slice(0, limit).map((s) => s.item);
}

/** A list with `entry` ({ uuid, name }) first and no repeat of it, at most `max` long. */
export function pushRecent(list = [], entry, max = 8) {
  if (!entry?.uuid) return list;
  return [{ uuid: entry.uuid, name: entry.name }, ...list.filter((x) => x.uuid !== entry.uuid)].slice(0, max);
}

/** The pins with `entry` added at the end (or before `before`), or moved there if already pinned. */
export function placePin(list = [], entry, before = null) {
  if (!entry?.uuid) return list;
  const rest = list.filter((x) => x.uuid !== entry.uuid);
  const at = before ? rest.findIndex((x) => x.uuid === before) : -1;
  const item = { uuid: entry.uuid, name: entry.name };
  return at === -1 ? [...rest, item] : [...rest.slice(0, at), item, ...rest.slice(at)];
}

export const dropPin = (list = [], uuid) => list.filter((x) => x.uuid !== uuid);

const IMG = /<img\b[^>]*?\bsrc\s*=\s*(["'])(.*?)\1[^>]*>/gi;
const ALT = /\balt\s*=\s*(["'])(.*?)\1/i;
const unescape = (text) => String(text ?? "").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * The pictures in a journal's pages, in page order, each once: an image page's picture, and every <img> in a text
 * page. `pages`: [{ uuid, name, type, src, html }]. Gives [{ src, title, page }]: the image page's name, else the
 * picture's alt text, else its page's name.
 */
export function journalImages(pages = [], max = 24) {
  const seen = new Set();
  const out = [];
  const add = (src, title, page) => {
    const clean = unescape(src).trim();
    if (!clean || clean.startsWith("data:") || seen.has(clean) || out.length >= max) return;
    seen.add(clean);
    out.push({ src: clean, title: title || "", page });
  };
  for (const p of pages) {
    if (p.type === "image") add(p.src ?? "", p.name, p.uuid);
    else if (p.html) for (const m of String(p.html).matchAll(IMG)) add(m[2], unescape(ALT.exec(m[0])?.[2] ?? "") || p.name, p.uuid);
  }
  return out;
}

/**
 * Who a picture can be shown to: every player, by name, those online first, each marked when chosen and online.
 * `picked`: the chosen ones online; a picture cannot reach someone who is not connected.
 */
export function audience(users = [], chosen = new Set()) {
  const players = users
    .filter((u) => !u.isGM)
    .map((u) => ({ id: u.id, name: u.name, online: Boolean(u.active), on: Boolean(u.active) && chosen.has(u.id) }))
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
  return { players, picked: players.filter((p) => p.on).map((p) => p.id) };
}

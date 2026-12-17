// The GM's journals: the world's journals and pages to search, the ones pinned to the dock and the ones opened lately
// (kept on the user, so each GM has their own), and the journal linked to the scene.
import { MODULE_ID } from "../constants.js";
import { dropPin, journalImages, journalIndex, placePin, pushRecent } from "../domain/journals.js";

const FLAG = "journals";

const folderPath = (folder) => {
  const names = [];
  for (let f = folder; f; f = f.folder) names.unshift(f.name);
  return names.join(" / ");
};

let cached = null;

/** Every journal and page of the world, as journalIndex makes them; made again after any journal changes. */
export function worldJournals() {
  if (cached) return cached;
  const entries = (game.journal?.contents ?? []).filter((e) => e.testUserPermission(game.user, "OBSERVER"))
    .map((e) => ({ uuid: e.uuid, name: e.name, path: folderPath(e.folder), pages: e.pages.contents.sort((a, b) => a.sort - b.sort).map((p) => ({ uuid: p.uuid, name: p.name })) }));
  cached = journalIndex(entries);
  return cached;
}

/** Drops the index when a journal, page or folder changes, so the next search builds it afresh (once). */
export function watchJournalChanges(onChange = () => {}) {
  for (const hook of ["createJournalEntry", "updateJournalEntry", "deleteJournalEntry", "createJournalEntryPage", "updateJournalEntryPage", "deleteJournalEntryPage", "createFolder", "updateFolder", "deleteFolder"]) {
    Hooks.on(hook, (doc) => {
      if (hook.endsWith("Folder") && doc?.type !== "JournalEntry") return;
      cached = null;
      pictures.clear();
      onChange();
    });
  }
}

const stored = () => ({ pinned: [], recent: [], ...(game.user.getFlag(MODULE_ID, FLAG) ?? {}) });
const store = (change) => game.user.setFlag(MODULE_ID, FLAG, { ...stored(), ...change });

/** A journal or page to show: { uuid, name, sub, page, gone }; `sub` its journal (for a page) or its folders. */
export function journalCard(uuid, name = "") {
  let doc = null;
  try {
    doc = fromUuidSync(uuid);
  } catch {
    // a page inside a compendium: shown by its kept name
  }
  const page = doc ? doc.documentName === "JournalEntryPage" : uuid.includes(".JournalEntryPage.");
  return {
    uuid,
    name: doc?.name ?? name,
    sub: page ? doc?.parent?.name ?? "" : doc ? folderPath(doc.folder) : "",
    page,
    gone: !doc && !uuid.startsWith("Compendium."),
  };
}

/** The journal of the scene on screen and its page, as cards; [] when it has none. */
export function sceneJournal(scene = canvas?.scene) {
  const entry = scene?.journal;
  if (!entry) return [];
  const page = scene.journalEntryPage ? entry.pages.get(scene.journalEntryPage) : null;
  return [journalCard(entry.uuid), ...(page ? [journalCard(page.uuid)] : [])];
}

const pictures = new Map();

/**
 * The pictures of the scene's journal, its linked page's first: read from the pages once, then kept until a journal
 * changes, so the dock redraws without reading them again.
 */
export function sceneImages(scene = canvas?.scene) {
  const entry = scene?.journal;
  if (!entry) return [];
  const key = `${entry.id}:${scene.journalEntryPage ?? ""}`;
  if (pictures.has(key)) return pictures.get(key);
  const pages = entry.pages.contents.filter((p) => p.testUserPermission(game.user, "OBSERVER")).sort((a, b) => a.sort - b.sort);
  const first = pages.findIndex((p) => p.id === scene.journalEntryPage);
  if (first > 0) pages.unshift(...pages.splice(first, 1));
  const found = journalImages(pages.map((p) => ({ uuid: p.uuid, name: p.name, type: p.type, src: p.src, html: p.type === "text" ? p.text?.content : "" })));
  pictures.set(key, found);
  return found;
}

/** What the Journals tab shows: this scene's journal, the pins and the recent ones (less those already shown). */
export function journalTab() {
  const { pinned, recent } = stored();
  const scene = sceneJournal();
  const shown = new Set([...scene, ...pinned].map((x) => x.uuid));
  return {
    scene,
    images: sceneImages(),
    sceneName: canvas?.scene?.name ?? "",
    canLink: Boolean(canvas?.scene) && game.user.isGM,
    pinned: pinned.map((p) => journalCard(p.uuid, p.name)).filter((c) => !c.gone),
    recent: recent.filter((r) => !shown.has(r.uuid)).map((r) => journalCard(r.uuid, r.name)).filter((c) => !c.gone).slice(0, 6),
  };
}

/** Opens a journal, or the journal at a page. */
export async function openJournal(uuid) {
  const doc = await fromUuid(uuid);
  if (!doc) return;
  if (doc.documentName === "JournalEntryPage") return doc.parent.sheet.render({ force: true, pageId: doc.id });
  return doc.sheet.render({ force: true });
}

const nameOf = async (uuid) => (await fromUuid(uuid))?.name ?? "";

export const pinJournal = async (uuid, before = null) => store({ pinned: placePin(stored().pinned, { uuid, name: await nameOf(uuid) }, before) });
export const unpinJournal = (uuid) => store({ pinned: dropPin(stored().pinned, uuid) });
export const forgetJournal = (uuid) => store({ recent: dropPin(stored().recent, uuid) });
export const isPinned = (uuid) => stored().pinned.some((p) => p.uuid === uuid);

/** Notes a journal as opened, for the recent list. */
export function noteOpened(doc) {
  if (!game.user?.isGM || !doc?.uuid) return;
  const recent = pushRecent(stored().recent, { uuid: doc.uuid, name: doc.name });
  if (recent[0]?.uuid === stored().recent[0]?.uuid && recent.length === stored().recent.length) return;
  return store({ recent });
}

/** A journal or page dragged from the sidebar or a journal: its uuid, or null. */
export function droppedJournal(text) {
  try {
    const data = JSON.parse(text);
    return ["JournalEntry", "JournalEntryPage"].includes(data?.type) && data.uuid ? data.uuid : null;
  } catch {
    return null;
  }
}

/** Links a journal (or a journal at a page) to the scene; null unlinks it. */
export async function linkSceneJournal(scene, uuid) {
  if (!scene) return;
  if (!uuid) return scene.update({ journal: null, journalEntryPage: null });
  const doc = await fromUuid(uuid);
  if (!doc) return;
  const page = doc.documentName === "JournalEntryPage";
  return scene.update({ journal: (page ? doc.parent : doc).id, journalEntryPage: page ? doc.id : null });
}

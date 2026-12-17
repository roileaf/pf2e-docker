// The GM's journals in the dock (the Journals tab), the same search to link a journal to the scene, and a better
// journal picker in Foundry's scene settings, with a preview of the page.
import { I18N } from "../constants.js";
import { audience, searchJournals } from "../domain/journals.js";
import {
  droppedJournal, forgetJournal, isPinned, linkSceneJournal, noteOpened, openJournal, pinJournal, unpinJournal, watchJournalChanges, worldJournals,
} from "../foundry/journals.js";
import { esc, journalRowsHtml } from "./dock-view.js";
import { itemHtml, openMenu } from "./menu.js";

const t = (key) => game.i18n.localize(`${I18N}.Dock.${key}`);
const tj = (key) => t(`Journals.${key}`);

/* ---------- a search box over every journal and page ---------- */

/**
 * Wires `input` to fill `list` with matches as you type: once per frame at most, from the cached index, 30 rows at
 * most. Arrows move, Enter picks, Escape clears (then `onEscape`). `onPick(uuid, event)`.
 */
export function journalSearch(input, list, { onPick, onEscape = () => {}, signal } = {}) {
  let rows = [];
  let active = 0;
  let frame = 0;
  const draw = () => {
    frame = 0;
    const query = input.value.trim();
    rows = query ? searchJournals(worldJournals(), query) : [];
    active = 0;
    list.hidden = !query;
    list.innerHTML = query ? journalRowsHtml(rows, t, active) : "";
    list.dispatchEvent(new CustomEvent("docker-journal-results", { detail: { shown: Boolean(query) } }));
  };
  const light = () => list.querySelectorAll(".docker-journal-row").forEach((row, i) => {
    row.classList.toggle("docker-on", i === active);
    if (i === active) row.scrollIntoView({ block: "nearest" });
  });
  input.addEventListener("input", () => {
    if (!frame) frame = requestAnimationFrame(draw);
  }, { signal });
  input.addEventListener("keydown", (event) => {
    // Its keys stay its own: Foundry would read them as shortcuts.
    event.stopPropagation();
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!rows.length) return;
      active = (active + (event.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length;
      light();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (rows[active]) onPick(rows[active].uuid, event);
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (input.value) {
        input.value = "";
        draw();
      } else onEscape(event);
    }
  }, { signal });
  list.addEventListener("click", (event) => {
    const row = event.target.closest(".docker-journal-row");
    if (!row) return;
    event.preventDefault();
    event.stopPropagation();
    onPick(row.dataset.uuid, event);
  }, { signal });
  return { clear: () => { input.value = ""; draw(); } };
}

/* ---------- linking a journal to the scene, from the dock ---------- */

/** A small search popup above `anchor`: pick a journal or page for the scene on screen, or unlink its journal. */
export function openLinkPicker(anchor, scene = canvas?.scene) {
  if (!scene) return;
  document.querySelector(".docker-menu")?.remove();
  const box = document.createElement("div");
  box.className = "docker-menu docker-journal-pick";
  box.innerHTML = `<header>${esc(tj("LinkTitle").replace("{scene}", scene.name))}</header>
    <div class="docker-journal-find"><i class="fa-solid fa-magnifying-glass"></i><input type="search" class="docker-journal-search" placeholder="${esc(tj("Search"))}" autocomplete="off"></div>
    <div class="docker-journal-results" hidden></div>
    ${scene.journal ? `<button type="button" class="docker-journal-unlink"><i class="fa-solid fa-link-slash"></i> ${esc(tj("Unlink"))}</button>` : ""}`;
  document.body.append(box);
  const size = box.getBoundingClientRect();
  const rect = anchor?.getBoundingClientRect();
  box.style.left = `${rect ? Math.max(8, Math.min(window.innerWidth - size.width - 8, rect.left)) : 100}px`;
  box.style.top = `${rect ? Math.max(8, rect.top - 380) : 100}px`;
  const controller = new AbortController();
  const close = () => {
    box.remove();
    controller.abort();
  };
  const input = box.querySelector("input");
  journalSearch(input, box.querySelector(".docker-journal-results"), {
    signal: controller.signal,
    onEscape: close,
    onPick: (uuid) => {
      close();
      void linkSceneJournal(scene, uuid);
    },
  });
  box.querySelector(".docker-journal-unlink")?.addEventListener("click", () => {
    close();
    void linkSceneJournal(scene, null);
  }, { signal: controller.signal });
  document.addEventListener("pointerdown", (event) => {
    if (!box.contains(event.target) && !anchor?.contains(event.target)) close();
  }, { capture: true, signal: controller.signal });
  input.focus();
}

/* ---------- showing a journal's pictures ---------- */

/**
 * A picture of a journal, in Foundry's image window: to every player (`share`), only to you, or, with `users`, only
 * to those players.
 */
export function showJournalImage({ src, title = "", page = "" }, share = true, users = null) {
  const name = title || tj("Image");
  const popout = new foundry.applications.apps.ImagePopout({ src, uuid: page || undefined, showTitle: Boolean(title), window: { title: name } });
  if (!share) return popout.render({ force: true });
  if (!users) return popout.shareImage();
  // Foundry sends it to only these players, but its own notice would say all of them.
  game.socket.emit("shareImage", { image: src, title: name, uuid: page || undefined, showTitle: Boolean(title), users });
  const names = users.map((id) => game.users.get(id)?.name).filter(Boolean).join(", ");
  ui.notifications.info(game.i18n.format(`${I18N}.Dock.Journals.ShownTo`, { title: name, names }));
}

// The players ticked in the menu open; cleared once the picture is shown to them.
const chosen = new Set();

/**
 * Pointing at a picture shows it larger above it, after a short pause so passing over the row shows nothing. One
 * element, kept and moved, so hovering adds nothing to the page.
 */
function peekOnHover(root, signal) {
  let peek = null;
  let timer = 0;
  let current = null;
  const hide = () => {
    clearTimeout(timer);
    current = null;
    peek?.classList.remove("is-on");
  };
  const place = (thumb) => {
    const box = thumb.getBoundingClientRect();
    const own = peek.getBoundingClientRect();
    const left = Math.min(Math.max(8, box.left + box.width / 2 - own.width / 2), innerWidth - own.width - 8);
    const above = box.top - own.height - 8;
    peek.style.left = `${left}px`;
    peek.style.top = `${above >= 8 ? above : box.bottom + 8}px`;
  };
  const show = (thumb) => {
    peek ??= Object.assign(document.createElement("div"), { className: "docker-journal-peek", innerHTML: "<img alt=\"\"><span></span>" });
    if (!peek.isConnected) document.body.append(peek);
    const img = peek.querySelector("img");
    peek.querySelector("span").textContent = thumb.dataset.name ?? "";
    const ready = () => thumb === current && (peek.classList.add("is-on"), place(thumb));
    if (img.getAttribute("src") === thumb.dataset.src && img.complete) return ready();
    img.onload = ready;
    img.src = thumb.dataset.src;
  };
  root.addEventListener("pointerover", (event) => {
    const thumb = event.target.closest?.('[data-action="journalImage"]');
    if (!thumb || thumb === current) return;
    hide();
    current = thumb;
    timer = setTimeout(() => show(thumb), 250);
  }, { signal });
  root.addEventListener("pointerout", (event) => {
    if (current && !current.contains(event.relatedTarget)) hide();
  }, { signal });
  for (const type of ["pointerdown", "contextmenu", "wheel"]) root.addEventListener(type, hide, { signal, passive: true });
  signal?.addEventListener("abort", () => { hide(); peek?.remove(); });
}

/** Right-click a picture: show it to every player or only the ticked ones, look at it yourself, or open its page. */
function imageMenu(thumb) {
  const image = { src: thumb.dataset.src, title: thumb.dataset.name, page: thumb.dataset.page };
  const who = () => audience(game.users.contents, chosen);
  const body = () => {
    const { players, picked } = who();
    const some = players.length ? [
      `<p class="docker-menu-note">${esc(tj("OnlyTo"))}</p>`,
      ...players.map((p) => itemHtml({ value: `user:${p.id}`, label: p.name, cls: `docker-journal-who${p.on ? " is-on" : ""}`, icon: p.on ? "fa-solid fa-square-check" : "fa-regular fa-square" })),
      itemHtml({ value: "some", label: game.i18n.format(`${I18N}.Dock.Journals.ShowSome`, { count: picked.length }), icon: "fa-solid fa-user-check", disabled: !picked.length }),
    ] : [];
    return [
      itemHtml({ value: "share", label: tj("ShowImage"), icon: "fa-solid fa-eye" }),
      ...some,
      itemHtml({ value: "look", label: tj("LookImage"), icon: "fa-solid fa-magnifying-glass-plus" }),
      ...(image.page ? [itemHtml({ value: "page", label: tj("OpenPage"), icon: "fa-solid fa-file-lines" })] : []),
    ].join("");
  };
  openMenu(thumb, {
    title: image.title || tj("Image"),
    body,
    // Ticking a player keeps the menu open, to tick the next one.
    stays: (value) => value.startsWith("user:"),
    onPick: (value) => {
      if (value.startsWith("user:")) {
        const id = value.slice(5);
        return void (chosen.has(id) ? chosen.delete(id) : chosen.add(id));
      }
      if (value === "page") return void openJournal(image.page);
      if (value === "some") {
        const users = who().picked;
        chosen.clear();
        return void showJournalImage(image, true, users);
      }
      showJournalImage(image, value === "share");
    },
  });
}

/* ---------- the dock's Journals tab ---------- */

const dockHooked = new WeakSet();

/** Wires the tab onto the dock's element: the search, opening, pins (drop, reorder, right-click) and redraws. */
export function attachJournals(dock) {
  const root = dock.element;
  const inTab = () => dock.ui.tab === "journals";
  const signal = dock.lifetime?.signal;
  peekOnHover(root, signal);
  // The search lives in the pane: wired each time the pane is drawn, found by delegation.
  root.addEventListener("focusin", (event) => {
    const input = event.target.closest?.(".docker-journal-search");
    if (!input || input.dataset.wired || !inTab()) return;
    input.dataset.wired = "1";
    const pane = input.closest(".docker-pane");
    const list = pane.querySelector(".docker-journal-results");
    const lists = pane.querySelector(".docker-journal-lists");
    list.addEventListener("docker-journal-results", (e) => {
      if (lists) lists.hidden = e.detail.shown;
    });
    journalSearch(input, list, { onPick: (uuid, e) => void openFrom(uuid, e), onEscape: () => input.blur() });
  });
  const openFrom = (uuid, event) => (event?.shiftKey ? pinJournal(uuid) : openJournal(uuid));
  let dragged = null;
  root.addEventListener("dragstart", (event) => {
    const tile = event.target.closest?.('[data-action="journal"]');
    if (!tile) return;
    dragged = tile.dataset.where === "pin" ? tile.dataset.uuid : null;
    const kind = tile.dataset.uuid.includes(".JournalEntryPage.") ? "JournalEntryPage" : "JournalEntry";
    // Foundry's own form: a journal dragged out lands on the map as a note, or in a sheet.
    event.dataTransfer.setData("text/plain", JSON.stringify({ type: kind, uuid: tile.dataset.uuid }));
  });
  root.addEventListener("dragend", () => {
    dragged = null;
  });
  root.addEventListener("dragover", (event) => {
    if (inTab() && event.target.closest?.("[data-journal-drop]")) event.preventDefault();
  });
  root.addEventListener("drop", (event) => {
    const zone = event.target.closest?.("[data-journal-drop]");
    if (!zone || !inTab()) return;
    event.preventDefault();
    event.stopPropagation();
    const uuid = droppedJournal(event.dataTransfer.getData("text/plain"));
    if (!uuid) return void ui.notifications.warn(tj("OnlyJournals"));
    const before = event.target.closest?.('[data-where="pin"]')?.dataset.uuid ?? null;
    if (before !== uuid) void pinJournal(uuid, before === dragged ? null : before);
  });
  root.addEventListener("contextmenu", (event) => {
    const thumb = event.target.closest?.('[data-action="journalImage"]');
    if (thumb) {
      event.preventDefault();
      event.stopPropagation();
      return void imageMenu(thumb);
    }
    const tile = event.target.closest?.('[data-action="journal"]');
    if (!tile) return;
    event.preventDefault();
    event.stopPropagation();
    const { uuid, where } = tile.dataset;
    const pinned = isPinned(uuid);
    openMenu(tile, {
      title: tile.querySelector("b")?.textContent ?? "",
      items: [
        { value: "open", label: tj("Open"), icon: "fa-solid fa-book-open" },
        { value: "show", label: tj("Show"), icon: "fa-solid fa-eye" },
        pinned ? { value: "unpin", label: tj("Unpin"), icon: "fa-solid fa-thumbtack-slash" } : { value: "pin", label: tj("Pin"), icon: "fa-solid fa-thumbtack" },
        ...(canvas?.scene ? [{ value: "link", label: tj("LinkHere"), icon: "fa-solid fa-link" }] : []),
        ...(where === "recent" ? [{ value: "forget", label: tj("Forget"), icon: "fa-solid fa-xmark" }] : []),
      ],
      onPick: async (value) => {
        if (value === "open") return openJournal(uuid);
        if (value === "pin") return pinJournal(uuid);
        if (value === "unpin") return unpinJournal(uuid);
        if (value === "forget") return forgetJournal(uuid);
        if (value === "link") return linkSceneJournal(canvas.scene, uuid);
        if (value === "show") {
          const doc = await fromUuid(uuid);
          return doc && (foundry.documents.collections.Journal ?? globalThis.Journal)?.showDialog?.(doc);
        }
      },
    });
  }, { signal });
  if (dockHooked.has(dock)) return;
  dockHooked.add(dock);
  const redraw = () => {
    // Not while typing a search: the results would be lost.
    if (inTab() && !root.querySelector(".docker-journal-search:focus")) dock.scheduleRefresh();
  };
  Hooks.on("updateUser", (user, change) => {
    if (user === game.user && foundry.utils.hasProperty(change, "flags.pf2e-docker.journals")) redraw();
  });
  Hooks.on("canvasReady", redraw);
  Hooks.on("updateScene", (scene, change) => {
    if (scene === canvas?.scene && ("journal" in change || "journalEntryPage" in change)) redraw();
  });
  watchJournalChanges(redraw);
}

/** Notes each journal the GM opens, for the recent list: once per opening, not on every redraw of its window. */
export function watchOpenedJournals() {
  Hooks.on("renderJournalEntrySheet", (app, _element, _context, options) => {
    if (options?.isFirstRender) void noteOpened(app.document);
  });
}

/* ---------- the scene settings ---------- */

const PREVIEW_CHARS = 4000;

/** The page to preview: the one chosen, else the journal's first. Enriched, cut short when long. */
async function previewHtml(entryId, pageId) {
  const entry = game.journal.get(entryId);
  if (!entry) return "";
  const page = (pageId && entry.pages.get(pageId)) || entry.pages.contents.sort((a, b) => a.sort - b.sort)[0];
  if (!page) return `<p class="docker-sj-none">${esc(tj("NoPages"))}</p>`;
  const head = `<h4>${esc(page.name)}</h4>`;
  if (page.type === "image") return `${head}<img src="${esc(page.src)}" alt="">`;
  if (page.type !== "text") return `${head}<p class="docker-sj-none">${esc(tj("NoPreview"))}</p>`;
  let text = page.text?.content ?? "";
  if (text.length > PREVIEW_CHARS) text = `${text.slice(0, PREVIEW_CHARS)}…`;
  const html = await foundry.applications.ux.TextEditor.implementation.enrichHTML(text, { secrets: true, relativeTo: page });
  return `${head}${html}`;
}

/**
 * Puts one searchable picker in place of Foundry's two journal menus in a scene's settings, with Open and Clear and a
 * preview of the page. It sets Foundry's own menus underneath, so the form saves as before.
 */
export function enhanceSceneConfig(app, element) {
  const form = element?.querySelector?.("form") ?? element;
  const journalSelect = form?.querySelector?.('select[name="journal"]');
  const pageSelect = form?.querySelector?.('select[name="journalEntryPage"]');
  if (!journalSelect || !pageSelect || form.querySelector(".docker-sj")) return;
  const groups = [journalSelect, pageSelect].map((el) => el.closest(".form-group"));
  groups.forEach((g) => g?.classList.add("docker-sj-hidden"));
  const box = document.createElement("div");
  box.className = "form-group stacked docker-sj";
  groups[0]?.before(box);
  const current = () => {
    const entry = game.journal.get(journalSelect.value);
    const page = entry?.pages.get(pageSelect.value);
    return { entry, page };
  };
  let token = 0;
  const draw = async () => {
    const { entry, page } = current();
    const label = entry
      ? `<i class="fa-solid fa-${page ? "file-lines" : "book-open"}"></i><b>${esc(entry.name)}</b>${page ? `<span class="docker-sj-sep">›</span><b>${esc(page.name)}</b>` : ""}`
      : `<i class="fa-solid fa-book"></i><span class="docker-sj-placeholder">${esc(tj("NoneLinked"))}</span>`;
    box.innerHTML = `<label>${esc(tj("SceneField"))}</label>
      <div class="docker-sj-pick"><div class="docker-sj-row"><button type="button" class="docker-sj-field" aria-haspopup="listbox">${label}<i class="fa-solid fa-chevron-down docker-sj-caret"></i></button>
      ${entry ? `<button type="button" class="docker-sj-btn" data-sj="open" data-tooltip="${esc(tj("Open"))}" aria-label="${esc(tj("Open"))}"><i class="fa-solid fa-up-right-from-square"></i></button><button type="button" class="docker-sj-btn" data-sj="clear" data-tooltip="${esc(tj("Unlink"))}" aria-label="${esc(tj("Unlink"))}"><i class="fa-solid fa-xmark"></i></button>` : ""}</div>
      <div class="docker-sj-drop" hidden><div class="docker-journal-find"><i class="fa-solid fa-magnifying-glass"></i><input type="search" class="docker-journal-search" placeholder="${esc(tj("Search"))}" autocomplete="off"></div><div class="docker-journal-results" hidden></div></div></div>
      <p class="hint">${esc(tj("SceneHint"))}</p>
      <div class="docker-sj-preview"${entry ? "" : " hidden"}></div>`;
    wire();
    // Only the latest choice fills the preview.
    const mine = ++token;
    if (!entry) return;
    const html = await previewHtml(entry.id, page?.id);
    if (mine === token && box.isConnected) box.querySelector(".docker-sj-preview").innerHTML = html;
  };
  const choose = (uuid) => {
    const doc = uuid ? fromUuidSync(uuid) : null;
    const page = doc?.documentName === "JournalEntryPage" ? doc : null;
    const entry = page ? page.parent : doc;
    journalSelect.value = entry?.id ?? "";
    // Foundry fills the page menu again on this change, then the page can be set.
    journalSelect.dispatchEvent(new Event("change", { bubbles: true }));
    pageSelect.value = page?.id ?? "";
    pageSelect.dispatchEvent(new Event("change", { bubbles: true }));
    void draw();
  };
  let open = null;
  const wire = () => {
    open?.abort();
    open = new AbortController();
    const drop = box.querySelector(".docker-sj-drop");
    const input = drop.querySelector("input");
    const shut = () => {
      drop.hidden = true;
    };
    journalSearch(input, drop.querySelector(".docker-journal-results"), { signal: open.signal, onPick: (uuid) => choose(uuid), onEscape: shut });
    box.querySelector(".docker-sj-field").addEventListener("click", () => {
      drop.hidden = !drop.hidden;
      if (!drop.hidden) input.focus();
    }, { signal: open.signal });
    box.querySelector('[data-sj="open"]')?.addEventListener("click", () => {
      const { entry, page } = current();
      void openJournal((page ?? entry).uuid);
    }, { signal: open.signal });
    box.querySelector('[data-sj="clear"]')?.addEventListener("click", () => choose(""), { signal: open.signal });
    // A click elsewhere in the window closes the list.
    form.addEventListener("pointerdown", (event) => {
      if (!drop.hidden && !box.contains(event.target)) shut();
    }, { signal: open.signal });
  };
  void draw();
}

/** The scene settings get the picker each time Foundry draws them. */
export function registerSceneJournalPicker() {
  Hooks.on("renderSceneConfig", (app, element) => {
    try {
      enhanceSceneConfig(app, element);
    } catch (error) {
      console.warn("PF2e Docker | scene journal picker", error);
    }
  });
}

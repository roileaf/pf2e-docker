/**
 * Opens Foundry's sidebar on the chat, for a player who wants it open from the start. An open sidebar keeps the
 * tab it is on. True when it opened it.
 */
export function openSidebar(sidebar, wanted) {
  if (!wanted || !sidebar || sidebar.expanded) return false;
  sidebar.expand();
  sidebar.changeTab?.("chat", "primary");
  return true;
}

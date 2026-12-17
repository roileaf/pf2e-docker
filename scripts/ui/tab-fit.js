// When every tab's name doesn't fit on the dock's top edge, the last tabs move into a More menu at the strip's end,
// so the ones left keep their names in full. The open tab always stays on the strip.

const TAB = ":scope > button[data-key]";
const cut = (tabs) => tabs.some((button) => !button.classList.contains("docker-tab-out") && button.scrollWidth > button.clientWidth + 1);

/** Puts every tab back, then moves the last ones (never the open one) into More until the names fit. */
export function fitTabs(root) {
  const nav = root?.querySelector?.(".docker-tabs");
  const more = nav?.querySelector(".docker-tabs-more");
  if (!more) return;
  const tabs = [...nav.querySelectorAll(TAB)];
  for (const button of tabs) button.classList.remove("docker-tab-out");
  more.classList.remove("is-shown");
  if (!cut(tabs)) return;
  more.classList.add("is-shown");
  for (const button of tabs.toReversed()) {
    if (button.classList.contains("docker-on")) continue;
    button.classList.add("docker-tab-out");
    if (!cut(tabs)) break;
  }
}

/** The tabs moved into More: { key, label, disabled }. */
export function tabsOut(root) {
  return [...(root?.querySelectorAll?.(`.docker-tabs > button.docker-tab-out[data-key]`) ?? [])].map((button) => ({
    key: button.dataset.key,
    label: button.textContent.trim(),
    disabled: button.disabled,
  }));
}

// PF2e Combater's verdict on the dock's own buttons: what works from where the creature stands. Marks are
// put on the finished HTML, so a new verdict never redraws the dock. Nothing is ever disabled by them.

import { tipHtml } from "./dock-view.js";

const keyOf = (v) => (v.kind === "action" ? `action:${v.slug}` : v.kind === "strike" ? `strike:${v.itemId}:${v.slug}:${v.altUsage ?? ""}` : `item:${v.itemId}`);

/** Verdicts by the button they belong to. */
export const verdictIndex = (list) => new Map((list ?? []).map((v) => [keyOf(v), v]));

/** The hover text: target, average damage and range penalty first, then Combater's reasons. */
export function verdictText(v, t) {
  if (!v) return "";
  const facts = [
    v.target ? `${t("Verdict.Target")}: ${v.target.name}` : "",
    v.averageDamage ? `${t("Verdict.Damage")}: ${Math.round(v.averageDamage)}` : "",
    v.rangePenalty ? `${t("Verdict.Range")}: −${v.rangePenalty}` : "",
  ].filter(Boolean).join(" · ");
  return [facts, ...v.reasons].filter(Boolean).join("\n");
}

// Nearly always possible, so a dot on them says nothing.
const NO_DOT = new Set(["stride", "step", "recall-knowledge"]);
const STATES = ["docker-v-yes", "docker-v-no"];

function mark(element, v) {
  element.classList.remove(...STATES);
  // "poor" (legal, but not worth it now) only shows in the hover text; a dot means it can hit someone.
  if (v?.state === "no") element.classList.add("docker-v-no");
  else if (v?.state === "yes" && v.target && !NO_DOT.has(v.slug)) element.classList.add("docker-v-yes");
}

function markStrike(variants, v, t) {
  if (!variants) return;
  mark(variants, v);
  if (v?.rangePenalty) variants.dataset.range = `−${v.rangePenalty}`;
  else delete variants.dataset.range;
  const text = verdictText(v, t);
  for (const button of variants.querySelectorAll("button")) {
    button.dataset.plainTip ??= button.dataset.tooltip ?? "";
    button.dataset.tooltip = [button.dataset.plainTip, tipHtml(text)].filter(Boolean).join("<br>");
  }
}

/** Put the marks on a rendered dock; an empty index clears them. */
export function decorateVerdicts(root, actor, index, t) {
  const strikes = actor?.system?.actions ?? [];
  const strikeVerdict = (strike, altUsage) => index.get(`strike:${strike?.item?.id}:${strike?.slug}:${altUsage}`);
  for (const row of root.querySelectorAll(".docker-strike")) {
    const strike = strikes[Number(row.querySelector("[data-strike-drag]")?.dataset.strikeDrag)];
    markStrike(row.querySelector(":scope > .docker-strike-does > .docker-variants"), strikeVerdict(strike, ""), t);
    for (const variants of row.querySelectorAll(".docker-alt > .docker-variants")) {
      const alt = [...(strike?.altUsages ?? [])][Number(variants.querySelector("button")?.dataset.alt)];
      markStrike(variants, strikeVerdict(strike, alt?.item?.isRanged ? "thrown" : "melee"), t);
    }
  }
  for (const button of root.querySelectorAll(".docker-pane .docker-card[data-detail], .docker-pane .docker-chip[data-detail]")) {
    // Combater knows no rituals and would call them spells without an entry.
    const v = button.dataset.entry === "rituals" ? undefined : index.get(button.dataset.detail.replace(/^cast:/, "item:"));
    mark(button, v);
    // The hover card shows it (details.js).
    if (v) button.dataset.verdict = verdictText(v, t);
    else delete button.dataset.verdict;
  }
}

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recallFeats, recallVerdict, renderRecallCard } from "../scripts/ui/recall-card.js";

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url))).PF2E_DOCKER.RecallCard;
const colossus = [[34, 36, 39, 44], [32, 34, 36, 39, 44], [29, 32, 34, 36, 39, 44]];
const both = ["dubious", "unmistakable"];
const skill = (mod, rank = 0, lore = false) => ({ mod, rank, lore });
const row = (slug, label, mod, rank, lore) => ({ slug, label, ...skill(mod, rank, lore) });
const degree = (html) => html.match(/data-degree="(.*?)"/)?.[1];
const refs = (html) => html.match(/<sup class="rk-ref">(.*?)<\/sup>/)?.[1];
const results = (html) => [...html.matchAll(/<td class="rk-result"[^>]*>.*?<\/td>/gs)].map(([tag]) => tag);
const label = (html) => html.match(/data-tooltip-text="([^"]+)"/)?.[1];
function localize(key) {
  const name = key.split(".").at(-1);
  return key.startsWith("PF2E_DOCKER.") ? lang[name] :
    name.replace(/^\w|[A-Z]/g, (c, i) => i ? ` ${c}` : c.toUpperCase());
}

function card({ rows, tracks, allowed = rows.filter((r) => !r.lore).map((r) => r.slug), die = 7, feats = both, gm = true }) {
  const uuid = "Scene.s.Token.target";
  const [standard, ...lore] = tracks.map((progression) => ({ progression }));
  const target = { documentName: "Token", actor: { type: "npc", identificationDCs: { skills: allowed, standard, lore } } };
  globalThis.foundry = { utils: { fromUuidSync: (ref) => ref === uuid ? target : null } };
  const format = (key, values) => localize(key).replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const tooltip = {
    element: null,
    text: "",
    activate(target) { this.element = target; this.text = target.dataset.tooltipText; },
    deactivate() { this.element = null; this.text = ""; },
  };
  globalThis.game = { user: { isGM: gm }, settings: { get: (_, key) => key === "rollNeededShared" }, i18n: { lang: "en", localize, format }, tooltip };
  const feat = feats.map((id) => ({ slug: id === "dubious" ? "dubious-knowledge" : "unmistakable-lore" }));
  globalThis.ChatMessage = { implementation: { getSpeakerActor: () => ({ itemTypes: { feat } }) } };

  const node = () => ({ dataset: {}, matches: () => false, setAttribute(key, value) { this[key] = value; } });
  const groups = { skills: [], lore: [] };
  const versus = node(), notes = node();
  const section = Object.assign(new EventTarget(), {
    contains: (target) => dcs.includes(target) || Object.values(groups).flat().some(({ results }) => results.includes(target)),
    querySelector: (s) => ({ ".rk-subject .rk-toggle span": versus, ".rk-guidance": notes })[s],
    querySelectorAll: (selector) => ({
      "[data-rk-dc]": dcs,
      '[data-rk-group="skills"] .rk-check': groups.skills,
      '[data-rk-group="lore"] .rk-check': groups.lore,
      ".rk-dcs tr": [],
    })[selector],
  });
  const container = { firstElementChild: section };
  renderRecallCard({ getFlag: () => ({ label: "Recall", rows, targets: [uuid] }), isContentVisible: true, speaker: {}, rolls: [{ total: die }] }, {
    querySelector: (s) => s === ".docker-recall-mount" ? { replaceWith: (el) => assert.equal(el, container) } : null,
    ownerDocument: { createElement: () => container },
  });
  const html = container.innerHTML;
  for (const [, group, table] of html.matchAll(/data-rk-group="(\w+)">(.*?)<\/table>/gs)) {
    groups[group] = [...table.matchAll(/class="rk-check" data-rk-row="(\d+)">(.*?)<\/tr>/gs)].map(([, index, markup]) => {
      const cells = results(markup).map((tag) => ({ ...node(), dataset: { tooltipText: label(tag) } }));
      return { dataset: { rkRow: index }, results: cells, querySelectorAll: () => cells };
    });
  }
  const dcs = Array.from(html.matchAll(/<span class="rk-active-dc" data-rk-dc="(\d+)"[^>]*>/g), ([tag, i]) => ({
    ...node(), tag, dataset: { rkDc: i, ...(label(tag) ? { tooltipText: label(tag) } : {}) },
  }));
  const fire = (type, target, key) => {
    const event = new Event(type);
    Object.defineProperties(event, { target: { value: target }, key: { value: key } });
    section.dispatchEvent(event);
  };
  const select = (value) => fire("change", { value, matches: (s) => s === '.rk-dcs input[type="radio"]' });
  return { html, groups, dcs, versus, notes, select, fire, tooltip };
}

const missing = '<span class="rk-result-mark" aria-hidden="true"><span class="rk-missing">—</span></span>';
const explanations = (html) => [...html.matchAll(/<\/b> · (.*?)<\/span><\/li>/g)].map(([, description]) => description);

test("Amalgamation's recorded Religion 13 gets mixed answers at DC 15 but not DC 23", () => {
  const view = card({ tracks: [[15, 18, 23]], rows: [row("religion", "Religion", 5, 1)], die: 8, feats: ["dubious"] });
  assert.equal(degree(results(view.html)[0]), "failure");
  assert.match(view.html, /GM Notes/);
  assert.deepEqual(explanations(view.html), [lang.mixed]);
  view.select(2);
  const [result] = view.groups.skills[0].results;
  assert.equal(degree(result.innerHTML), "criticalFailure");
  assert.equal(refs(result.innerHTML), undefined);
  assert.equal(view.notes.innerHTML, "");
});

test("Animated Colossus keeps all four Mod headers plain and grades attempt four without rerolling", () => {
  const rows = [row("arcana", "Arcana", 23, 4), row("crafting", "Crafting", 0), row("undead", "Undead", 19, 2, true)];
  const view = card({ tracks: colossus, rows, die: 18, feats: ["dubious"] });
  const headers = [...view.html.matchAll(/<th\b[^>]*aria-sort="descending"[^>]*>(.*?)<\/th>/g)];
  assert.deepEqual(headers.map(([, label]) => label), ["Mod", "Mod", "Mod", "Mod"]);
  view.select(3);
  const { skills, lore } = view.groups;
  assert.deepEqual(skills.map(({ results }) => degree(results[0].innerHTML)), ["failure", "criticalFailure"]);
  assert.deepEqual(lore[0].results.map((result) => degree(result.innerHTML)), ["failure", "success"]);
  assert.deepEqual(explanations(view.notes.innerHTML), [lang.mixed]);
});

test("Animated Colossus grades both Lore tracks separately with all four feat loadouts", () => {
  const rows = [row("sailing", "Sailing Lore", 15, 2, true), row("warfare", "Warfare Lore", 15, 1, true)];
  for (const [feats, expected, notes] of [
    [[], ["criticalFailure", "failure"], []], [["dubious"], ["criticalFailure", "failure"], [lang.mixed]],
    [["unmistakable"], ["failure", "failure"], [lang.improved]], [both, ["failure", "failure"], [lang.improved, lang.mixed]],
  ]) {
    const view = card({ tracks: colossus, rows, feats });
    assert.deepEqual(results(view.html).map(degree), [...expected, ...expected]);
    assert.deepEqual(explanations(view.html), notes);
    if (feats === both) assert.deepEqual(results(view.html).map(refs), ["1,2", "2", "1,2", "2"]);
    view.select(5);
    const [broad, specific] = view.groups.lore[0].results;
    assert.equal(broad.innerHTML, missing);
    assert.equal(degree(specific.innerHTML), expected[0]);
    assert.match(broad["aria-label"], /No further attempts/);
  }
});

test("each verdict cell owns its tooltip, including marks and superscripts, without click actions", () => {
  const rows = [row("religion", 'Religion <b> & "Faith"', 19, 2), row("undead", "Undead Lore", 19, 2, true)];
  const { html, groups, fire, tooltip } = card({ tracks: colossus, rows, die: 13 });
  const cells = results(html);
  assert.deepEqual(cells.map(degree), ["failure", "success", "success"]);
  assert.match(cells[0], /<td class="rk-result" tabindex="0"[^>]*>.*>×<\/span><sup class="rk-ref">1<\/sup><\/span><\/td>$/s);
  const contexts = ["Religion &lt;b&gt; &amp; &quot;Faith&quot;", "Undead Lore · Broad Lore", "Undead Lore · Specific Lore"];
  assert.doesNotMatch(html, /Religion <b>/);
  assert.doesNotMatch(html, /data-tooltip-html|rk-breakdown|rk-lore-pair|Toggle roll breakdown|GM note reference/i);
  assert.equal((html.match(/<button\b/g) ?? []).length, 1, "only the attempt toggle is a button");
  for (const [index, cell] of [...groups.skills[0].results, ...groups.lore[0].results].entries()) {
    const tag = cells[index];
    assert.match(tag, /tabindex="0"/);
    assert.doesNotMatch(tag, /data-rk-toggle|aria-controls|aria-expanded/);
    assert.equal(tag.match(/aria-label="([^"]+)"/)[1], label(tag));
    assert.equal(label(tag).split("\n")[1], contexts[index]);
    fire("focusin", { ...cell, matches: (s) => s === ".rk-result:not(:focus-visible)" });
    assert.equal(tooltip.text, "");
    fire("focusin", cell);
    assert.equal(tooltip.text, label(tag));
    fire("keydown", cell, "Escape");
    assert.equal(tooltip.element, null);
    assert.equal(tooltip.text, "");
  }
});

test("Animated Colossus attempt five explains each expert Undead Lore verdict independently", () => {
  const view = card({ tracks: colossus, rows: [row("undead", "Undead Lore", 19, 2, true)], die: 13 });
  const [broad, specific] = view.groups.lore[0].results;
  view.fire("focusin", broad);
  view.select(4);
  const mixed = `Dubious Knowledge: ${lang.mixed}`;
  assert.equal(broad.dataset.tooltipText, ["Failure\nUndead Lore · Broad Lore",
    "Critical Failure → Failure (Unmistakable Lore).", mixed].join("\n\n"));
  assert.equal(view.tooltip.text, broad.dataset.tooltipText);
  assert.equal(specific.dataset.tooltipText, `Failure\nUndead Lore · Specific Lore\n\n${mixed}`);
  assert.deepEqual([broad, specific].map((cell) => refs(cell.innerHTML)), ["1,2", "2"]);
  assert.deepEqual(explanations(view.notes.innerHTML), [lang.improved, lang.mixed]);
  view.select(5);
  assert.equal(view.tooltip.text, `${lang.Exhausted}\nUndead Lore · Broad Lore`);
  assert.equal(broad["aria-label"], view.tooltip.text);
  assert.equal(broad.innerHTML, missing);
});

test("sorted skills and Lore keep their own grade and ascending note references on attempt changes", () => {
  const rows = [
    row("warfare", "Warfare Lore", 15, 1, true), row("primal", "Naturkunde", 8, 1),
    row("arcana", "Arcana", 18, 1), row("absent", "Society", 30, 3), row("dragons", "Draconic", 35, 3, true),
  ];
  const tracks = [[24, 26, 29, 34], [22, 24, 27, 32], [19, 21, 24, 29]];
  const view = card({ tracks, rows, allowed: ["primal", "arcana"] });
  assert.match(view.html, /data-rk-group="skills">.*?Arcana.*?Naturkunde.*?<\/table>.*?data-rk-group="lore">.*?Draconic.*?Warfare Lore.*?<\/table>/s);
  assert.doesNotMatch(view.html.match(/data-rk-group="skills">.*?<\/table>/s)[0], /Society/);
  assert.match(view.html, /rk-totals.*Society/);
  assert.deepEqual(explanations(view.html), [lang.mixed, lang.extra]);
  view.groups.skills.reverse();
  view.groups.lore.reverse();
  view.select(3);
  const [nature, arcana] = view.groups.skills.map(({ results: [r] }) => r);
  const [broad, specific] = view.groups.lore[0].results;
  assert.match(arcana["aria-label"], /^Failure\nArcana\n/);
  assert.equal(refs(arcana.innerHTML), "1");
  assert.match(nature["aria-label"], /^Critical Failure\nNaturkunde\n/);
  assert.match(broad["aria-label"], /^Failure\nWarfare Lore · Broad Lore/);
  assert.equal(refs(broad.innerHTML), "1,3");
  assert.equal(refs(specific.innerHTML), "1");
  assert.deepEqual(explanations(view.notes.innerHTML), [lang.mixed, lang.extra, lang.improved]);
  assert.match(view.versus.textContent, /vs\. Attempt 4/);
  view.select(0);
  assert.deepEqual(explanations(view.notes.innerHTML), [lang.mixed, lang.extra]);
  assert.equal(degree(arcana.innerHTML), "success");
});

test("a missing DC track leaves its skills in totals without an empty verdict table", () => {
  const rows = [row("nature", "Nature", 9), row("sailing", "Sailing Lore", 4, 1, true)];
  const standard = card({ rows, tracks: [[18], [], [null]] });
  assert.match(standard.html, /data-rk-group="skills"/);
  assert.doesNotMatch(standard.html, /data-rk-group="lore"/);
  assert.match(standard.html, /rk-totals.*Sailing Lore/);
  const lore = card({ rows, tracks: [[], [16], [13]] });
  assert.match(lore.html, /data-rk-group="lore"/);
  assert.doesNotMatch(lore.html, /data-rk-group="skills"/);
  assert.match(lore.html, /rk-totals.*Nature/);
});

test("DC headings only show explanatory hints and clear the active tooltip on ordinary attempts", () => {
  const rows = [row("religion", "Religion", 8), row("undead", "Undead Lore", 16, 3, true)];
  const { html, dcs: [standard, broad, specific], select, fire, tooltip } = card({ rows, tracks: [[22, 24], [20, null, 27], []] });
  assert.match(standard.tag, /aria-label="Skill DC: 22"/);
  assert.equal(label(standard.tag), undefined);
  assert.equal(label(specific.tag), lang.Unavailable);
  const radios = html.match(/<input type="radio"[^>]*>/g);
  assert.equal(radios.length, 3);
  assert.ok(radios.every((tag) => !label(tag)));
  assert.ok(radios[1].includes(`aria-label="Attempt 2 · Skill DC: 24. ${lang.Final} · Broad Lore: —. ${lang.Unavailable}"`));
  assert.ok(html.includes(`<span class="rk-dc rk-final" data-tooltip-text="${lang.Final}">24</span>`));
  assert.ok(html.includes(`<span class="rk-dc rk-exhausted" data-tooltip-text="${lang.Exhausted}">—</span>`));
  assert.ok(html.includes(`<span class="rk-dc rk-missing" data-tooltip-text="${lang.Unavailable}">—</span>`));
  assert.ok(html.includes(`data-tooltip-text="${lang.AttemptHint}"`));

  fire("focusin", standard);
  assert.equal(tooltip.element, null);
  select(1);
  assert.equal(standard.dataset.tooltipText, lang.Final);
  assert.equal(broad.dataset.tooltipText, lang.Unavailable);
  fire("focusin", standard);
  assert.equal(tooltip.text, lang.Final);
  select(2);
  assert.equal(standard.dataset.tooltipText, lang.Exhausted);
  assert.equal(tooltip.text, lang.Exhausted);
  select(0);
  assert.equal(standard["aria-label"], "Skill DC: 22");
  assert.ok(!Object.hasOwn(standard.dataset, "tooltipText"));
  assert.equal(tooltip.element, null);
  assert.equal(tooltip.text, "");
});

test("each DC track has its own final attempt", () => {
  const rows = [row("religion", "Religion", 8, 1), row("undead", "Undead Lore", 16, 3, true)];
  const tracks = [[22, 24, 27, 32], [20, 22, 24, 27, 32], [17, 20, 22, 24, 27, 32]];
  const view = card({ tracks, rows, die: 12 });
  assert.deepEqual(explanations(view.html), [lang.mixed, lang.extra]);
  for (const [index, expected] of [[3, ["final", "", ""]], [4, ["exhausted", "final", ""]], [5, ["exhausted", "exhausted", "final"]]]) {
    view.select(index);
    assert.deepEqual(view.dcs.map((cell) => cell.innerHTML.match(/rk-(final|exhausted)/)?.[1] ?? ""), expected);
  }
  const exhausted = view.groups.skills[0].results[0];
  assert.equal(exhausted.innerHTML, missing);
  assert.equal(exhausted["aria-label"], `${lang.Exhausted}\nReligion`);
  assert.equal(view.groups.lore[0].results[0].innerHTML, missing);
  assert.equal(degree(view.groups.lore[0].results[1].innerHTML), "failure");
  assert.deepEqual(explanations(view.notes.innerHTML), [lang.mixed]);
  const noLore = card({ tracks, rows: rows.slice(0, 1) });
  assert.doesNotMatch(noLore.html, /Broad Lore|Specific Lore|data-rk-group="lore"/);
  assert.equal((noLore.html.match(/type="radio"/g) ?? []).length, 4);
});

test("gaps and non-increasing DCs do not imply a final attempt", () => {
  const rows = [row("religion", "Religion", 8, 1), row("undead", "Undead Lore", 16, 3, true)];
  const partial = card({ tracks: [[22, null, 32], [], [17, 20, 20, 24]], rows });
  assert.doesNotMatch(partial.html, /<th scope="row">Broad Lore/);
  for (const i of [1, 2, 3]) {
    partial.select(i);
    assert.doesNotMatch(partial.dcs[0]["aria-label"], /final attempt|No further/);
    assert.match(partial.dcs[1]["aria-label"], /No identification DC available/);
    assert.equal(partial.groups.lore[0].results[0].dataset.tooltipText, `${lang.Unavailable}\nUndead Lore · Broad Lore`);
    if (i !== 2) assert.equal(partial.groups.skills[0].results[0].dataset.tooltipText, `${lang.Unavailable}\nReligion`);
    assert.doesNotMatch(partial.dcs[2]["aria-label"], /final attempt|No further/);
  }
});

test("lore identity and localized alphabetical ties do not depend on an English suffix", () => {
  const rows = [
    row("nature", "Zoologie", 3, 2), row("arcana", "Äther", 3, 1),
    row("dwarves", "ÜberlieferungderzwergischenStadtgeschichte", -2, 0, true),
  ];
  const view = card({ tracks: [[18], [16], [13]], rows });
  assert.match(view.html, /Äther.*Zoologie.*data-rk-group="lore".*ÜberlieferungderzwergischenStadtgeschichte/s);
  assert.match(label(results(view.html)[2]), /^Critical Failure\nÜberlieferungderzwergischenStadtgeschichte · Broad Lore\n\n/);
});

test("degree boundaries include the DC and both ten-point margins", () => {
  for (const [margin, expected] of [[-10, 0], [-9, 1], [-1, 1], [0, 2], [9, 2], [10, 3]]) {
    assert.equal(recallVerdict(20, 10, skill(10 + margin), []).degree, expected, `margin ${margin}`);
  }
});

test("natural rolls shift one degree without going beyond either extreme", () => {
  for (const [die, mod, expected] of [[1, 0, 0], [1, 17, 0], [1, 29, 2], [20, -1, 2], [20, 0, 3], [20, 10, 3]]) {
    assert.equal(recallVerdict(20, die, skill(mod), []).degree, expected, `${die} with modifier ${mod}`);
  }
});

test("verdict tooltips omit roll math and separate nonempty guidance blocks", () => {
  for (const [die, mod, gm, outcome, ...blocks] of [
    [1, 10, true, "Critical Failure", lang.criticalFailure],
    [20, 11, true, "Critical Success", lang.criticalSuccess],
    [20, 0, true, "Success", "Failure → Success (natural 20).", lang.success],
    [20, 1, true, "Critical Success", "Success → Critical Success (natural 20).", lang.criticalSuccess],
    [11, 1, true, "Failure", lang.failure],
    [11, 1, false, "Failure"],
    [20, 0, false, "Success", "Failure → Success (natural 20)."],
  ]) {
    const view = card({ rows: [row("religion", "Religion", mod)], tracks: [[21]], die, feats: [], gm });
    assert.equal(label(results(view.html)[0]), [`${outcome}\nReligion`, ...blocks].join("\n\n"));
  }
  const rows = [row("undead", "Undead Lore", 11, 3, true)];
  for (const [die, tracks, expected] of [
    [1, [[], [21], [2]], [
      ["Failure\nUndead Lore · Broad Lore", "Failure → Critical Failure (natural 1).\nCritical Failure → Failure (Unmistakable Lore).", `Dubious Knowledge: ${lang.mixed}`],
      ["Success\nUndead Lore · Specific Lore", "Critical Success → Success (natural 1).", lang.success],
    ]],
    [20, [[], [21]], [
      ["Critical Success\nUndead Lore · Broad Lore", lang.criticalSuccess, `Unmistakable Lore: ${lang.extra}`],
      [`${lang.Unavailable}\nUndead Lore · Specific Lore`],
    ]],
  ]) {
    assert.deepEqual(results(card({ rows, tracks, die }).html).map(label), expected.map((blocks) => blocks.join("\n\n")));
  }
});

test("Unmistakable Lore applies after the die shift and before Dubious Knowledge", () => {
  const check = (dc, die, row, expected) => {
    const { degree, notes } = recallVerdict(dc, die, row, both);
    assert.deepEqual([degree, ...notes], expected);
  };
  for (const rank of [0, 1, 2, 3, 4]) {
    const lore = skill(24, rank, true);
    check(29, 15, lore, rank >= 3 ? [3, "extra"] : [3]);
    check(32, 15, lore, [2]);
    check(29, 1, skill(23, rank, true), rank >= 1 ? [1, "improved", "mixed"] : [0]);
  }
  check(32, 20, skill(2, 3, true), [1, "mixed"]);
  check(32, 1, skill(31, 3, true), [1, "mixed"]);
  check(32, 10, skill(11, 4), [0]);
  check(29, 15, skill(24, 4), [3]);
  assert.equal(recallVerdict(null, 20, skill(10), both), null);
});

test("only active roller feat identities qualify", () => {
  const actor = { itemTypes: { feat: [
    { name: "Not the English feat name", sourceId: "Compendium.pf2e.feats-srd.Item.1Bt7uCW2WI4sM84P" },
    { name: "Unmistakable Lore" }, { slug: "unmistakable-lore", suppressed: true },
  ] } };
  assert.deepEqual(recallFeats(actor), ["dubious"]);
  actor.itemTypes.feat.push({ slug: "unmistakable-lore", name: "Localized" });
  assert.deepEqual(recallFeats(actor), both);
  assert.deepEqual(recallFeats(null), []);
});

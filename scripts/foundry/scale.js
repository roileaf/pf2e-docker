// Stat grades for NPCs, shown to the GM. The building tables come from "pf2e See Simple Scale Statistics"
// when that module is active; without it the dock shows no grades.
import { gradeStat } from "../domain/scale.js";

const SOURCE = "pf2e-see-simple-scale-statistics";
let tables = null;

export async function loadScaleTables() {
  if (tables || !game.modules.get(SOURCE)?.active) return tables;
  try {
    const mod = await import(`/modules/${SOURCE}/scripts/statistics_tables.js`);
    if (!Object.keys(mod.TABLES?.AC ?? {}).length) mod.initializeTables?.();
    tables = mod.TABLES;
  } catch (error) {
    console.warn("pf2e-docker | could not load stat scale tables", error);
  }
  return tables;
}

/** Grades for one NPC, or null when not applicable. */
export function npcScale(actor, data) {
  if (!tables || actor?.type !== "npc" || !game.user?.isGM) return null;
  const level = actor.level ?? 0;
  const g = (table, value) => gradeStat(tables[table], level, value);
  return {
    ac: g("AC", data.ac),
    hp: g("HP", data.hp.max),
    perception: g("PERCEPTION", data.perception),
    saves: Object.fromEntries(data.saves.map((s) => [s.slug, g("SAVES", s.mod)])),
    skills: Object.fromEntries(data.skills.filter((s) => s.trained !== false).map((s) => [s.slug, g("SKILLS", s.mod)])),
    strikes: Object.fromEntries(data.strikes.map((s) => [s.index, g("STRIKE_ATTACK", s.mod)])),
  };
}

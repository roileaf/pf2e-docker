// Every message the dock's use path shows has its text in en.json, so no raw key ever reaches a toast.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
const has = (path) => path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), lang) !== undefined;

test("each say(...) key in use.js is in en.json under PF2E_DOCKER", () => {
  const src = readFileSync(new URL("../scripts/foundry/use.js", import.meta.url), "utf8");
  const keys = [...src.matchAll(/say\("([\w.]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length > 0);
  for (const key of keys) assert.ok(has(`PF2E_DOCKER.${key}`), `PF2E_DOCKER.${key} is missing`);
});

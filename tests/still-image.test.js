import test from "node:test";
import assert from "node:assert/strict";
import { NO_FACE, stillImage } from "../scripts/ui/dock-view.js";

test("a face skips wildcard token paths and video tokens for a picture an <img> can show", () => {
  assert.equal(stillImage("tokens/heroes/devlin-*.webp", "actors/devlin.webp"), "actors/devlin.webp");
  assert.equal(stillImage("tokens/devlin.webm", "tokens/devlin-*.png", "actors/devlin.png"), "actors/devlin.png");
  assert.equal(stillImage("https://assets.forge-vtt.com/x/devlin.MP4?v=2", null, "a.webp"), "a.webp");
  assert.equal(stillImage(undefined, "", "tokens/devlin.webp"), "tokens/devlin.webp");
  assert.equal(stillImage("x/*.webp", "y.webm"), NO_FACE, "nothing still: the stock silhouette");
});

// Long sounds stream instead of being decoded and kept whole in memory, when the GM turns it on.
import test from "node:test";
import assert from "node:assert/strict";
import { streamLongSounds, STREAM_AFTER_S } from "../scripts/foundry/audio.js";

const fakeSound = () => ({ MAX_BUFFER_DURATION: 600 });

test("on: sounds longer than a minute stream; off: Foundry's own limit comes back", () => {
  const Sound = fakeSound();
  streamLongSounds(true, Sound);
  assert.equal(Sound.MAX_BUFFER_DURATION, STREAM_AFTER_S);
  assert.equal(STREAM_AFTER_S, 60);
  streamLongSounds(false, Sound);
  assert.equal(Sound.MAX_BUFFER_DURATION, 600);
});

test("off from the start leaves Foundry alone, and a missing Sound class is no error", () => {
  const Sound = fakeSound();
  streamLongSounds(false, Sound);
  assert.equal(Sound.MAX_BUFFER_DURATION, 600);
  assert.doesNotThrow(() => streamLongSounds(true, null));
});

test("on, already-kept long tracks that aren't playing leave the cache", () => {
  const Sound = fakeSound();
  const gone = [];
  const buffers = new Map([["long.ogg", { duration: 240 }], ["step.ogg", { duration: 1 }], ["now.ogg", { duration: 300 }]]);
  buffers.delete = (src) => gone.push(src);
  streamLongSounds(true, Sound, { buffers, playing: new Set(["now.ogg"]) });
  assert.deepEqual(gone, ["long.ogg"]);
});

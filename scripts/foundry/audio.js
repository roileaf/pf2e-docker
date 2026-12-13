// Foundry decodes every sound up to 10 minutes long whole and keeps it, up to 1 GB: a session of music tracks
// fills that. With the GM's "stream long sounds" on, anything over a minute streams instead (Foundry's own path
// for long sounds), and only short effects, footsteps and the like, stay decoded.

/** Sounds longer than this many seconds stream. */
export const STREAM_AFTER_S = 60;

let foundryLimit = null;

/**
 * Turns streaming of long sounds on or off. `Sound` is Foundry's Sound class; `buffers` and `playing` (sources now
 * playing) let tracks already kept leave the cache when it turns on.
 */
export function streamLongSounds(on, Sound = globalThis.foundry?.audio?.Sound, { buffers = globalThis.game?.audio?.buffers, playing } = {}) {
  if (!Sound) return;
  foundryLimit ??= Sound.MAX_BUFFER_DURATION;
  Sound.MAX_BUFFER_DURATION = on ? Math.min(foundryLimit, STREAM_AFTER_S) : foundryLimit;
  if (!on || !buffers?.entries) return;
  const now = playing ?? new Set([...(globalThis.game?.audio?.playing?.values?.() ?? [])].map((s) => s.src));
  const long = [...buffers.entries()].filter(([src, node]) => (node?.buffer?.duration ?? node?.duration ?? 0) > STREAM_AFTER_S && !now.has(src)).map(([src]) => src);
  for (const src of long) buffers.delete(src);
}

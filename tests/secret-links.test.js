// Docker's cards sit on the page, outside Foundry's windows, so PF2e's dark colors for secret and whispered rolls
// never reach them: a secret roll got a pale pink box behind light text.
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const css = readFileSync(new URL("../styles/docker.css", import.meta.url), "utf8");
const firstBlock = css.slice(css.indexOf("#pf2e-docker-dock,"), css.indexOf("}") + 1);

test("secret and whispered rolls in a card get PF2e's dark-theme colors", () => {
  assert.match(firstBlock, /\.docker-detail/);
  assert.match(firstBlock, /--color-blind-roll-background: #2b122be6;/);
  assert.match(firstBlock, /--color-whisper-roll-background: #12122be6;/);
  assert.match(firstBlock, /--visibility-gm-bg: var\(--color-cool-4\);/);
});

test("links and rolls in a card use Foundry's dark-theme colors", () => {
  assert.match(firstBlock, /--content-link-background: var\(--color-cool-5-90\);/);
  assert.match(firstBlock, /--content-link-text-color: var\(--color-light-2\);/);
});

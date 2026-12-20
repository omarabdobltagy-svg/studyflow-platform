/**
 * Keep one build's hashed files on the server.
 *
 * A deep link can be answered from an edge copy of the previous index.html,
 * whose chunks are content-hashed and were deleted by the new deploy: the
 * page then asks for a file that no longer exists and the app never boots.
 * Carrying the previous build's files forward for one generation makes an old
 * shell still resolve, so the worst case is one deploy behind instead of
 * broken. Only one generation is kept: the folder is replaced, not appended.
 */
import fs from "node:fs";

const DIST = "dist/public/assets";
const PREV = ".deploy-prev-assets";
if (!fs.existsSync(DIST)) {
  console.log("retain-prev-assets: no dist, nothing to do");
  process.exit(0);
}
fs.mkdirSync(PREV, { recursive: true });
const own = fs.readdirSync(DIST);
const ownCopy = ".deploy-own-assets";
fs.rmSync(ownCopy, { recursive: true, force: true });
fs.mkdirSync(ownCopy);
for (const f of own) fs.copyFileSync(`${DIST}/${f}`, `${ownCopy}/${f}`);
let added = 0;
for (const f of fs.readdirSync(PREV)) {
  if (!fs.existsSync(`${DIST}/${f}`)) {
    fs.copyFileSync(`${PREV}/${f}`, `${DIST}/${f}`);
    added += 1;
  }
}
fs.rmSync(PREV, { recursive: true, force: true });
fs.renameSync(ownCopy, PREV);
console.log(`retain-prev-assets: kept ${fs.readdirSync(PREV).length} files for the next deploy, carried ${added} forward`);

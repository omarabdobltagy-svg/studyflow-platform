/**
 * Keep the previous build's hashed files in the new upload.
 *
 * A deploy replaces the whole asset set, so the chunk names a cached HTML shell
 * still points at disappear the moment the new build lands. The browser then
 * asks for a chunk that is a 404, the import fails, and the route draws nothing:
 * a white page with the logo and no console error. Hashed files are immutable
 * and small, so the last build is carried forward instead of deleted.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";

const dist = "dist/public/assets";
const keep = ".asset-cache";
if (!existsSync(dist)) {
  console.log("keep-previous-assets: no dist, nothing to do");
  process.exit(0);
}

// carry the previous build's files into this one
if (existsSync(keep)) {
  mkdirSync(dist, { recursive: true });
  let carried = 0;
  for (const name of readdirSync(keep)) {
    if (existsSync(`${dist}/${name}`)) continue;
    cpSync(`${keep}/${name}`, `${dist}/${name}`);
    carried += 1;
  }
  console.log(`keep-previous-assets: carried ${carried} file(s) from the last build`);
}

// remember this build for the next one
rmSync(keep, { recursive: true, force: true });
mkdirSync(keep, { recursive: true });
for (const name of readdirSync(dist)) cpSync(`${dist}/${name}`, `${keep}/${name}`);
console.log("keep-previous-assets: saved this build's assets");

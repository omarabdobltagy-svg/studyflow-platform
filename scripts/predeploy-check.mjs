#!/usr/bin/env node
/**
 * Refuse to deploy a half-built tree.
 *
 * The client and the edge worker are two bundles. A deploy that rebuilds one
 * and not the other ships a fix that silently does not land: that happened on
 * 17 Dec 2026, when the API kept serving a programme string the source no
 * longer contained. This checks, before wrangler runs, that
 *   - tsc passes,
 *   - build.json carries HEAD,
 *   - sw.js carries HEAD,
 *   - edge-worker/worker.mjs is newer than every source file it is built from.
 * Any failure exits non-zero, so `&&` stops the deploy.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { readdirSync } from "node:fs";
import { join } from "node:path";

const fail = (msg) => {
  console.error(`predeploy: ${msg}`);
  process.exit(1);
};

// Types first: a bundle that compiles is not a bundle that runs. On 17 Dec 2026
// a missing `useRef` import built cleanly and threw in the theme provider on the
// live site for two minutes, because this guard only compared stamps.
try {
  execFileSync("npx", ["tsc", "--noEmit", "-p", "tsconfig.json"], { stdio: "inherit" });
} catch {
  fail("tsc reported type errors — the bundle would ship, so the deploy stops here");
}

const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

let build;
try {
  build = JSON.parse(readFileSync("dist/public/build.json", "utf8"));
} catch {
  fail("dist/public/build.json is missing — run the build first");
}
if (build.commit !== head) fail(`build.json says ${build.commit.slice(0, 12)} but HEAD is ${head.slice(0, 12)}`);

const sw = readFileSync("dist/public/sw.js", "utf8");
if (!sw.includes(head.slice(0, 12))) fail(`sw.js does not carry ${head.slice(0, 12)} — the browser would never install it`);

const workerMtime = statSync("edge-worker/worker.mjs").mtimeMs;
const sources = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.(ts|tsx)$/.test(entry.name)) sources.push(path);
  }
};
walk("core");
walk("edge-worker");
walk("shared");

const newer = sources.filter((path) => statSync(path).mtimeMs > workerMtime);
if (newer.length > 0) {
  fail(`edge-worker/worker.mjs is older than ${newer.length} source file(s), e.g. ${newer[0]} — rebuild the worker bundle`);
}

console.log(`predeploy: ok — client and worker both carry ${head.slice(0, 12)}`);

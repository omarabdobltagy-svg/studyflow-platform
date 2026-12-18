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

const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

// A stamp is only worth having if it cannot describe code that is not in the
// commit it names. On 17 Dec 2026 a deploy shipped a new stylesheet while
// build.json still said 37c60198: the stamp proves which commit was checked
// out, and the tree was dirty, so the two disagreed. Refuse that state instead
// of trusting the next reader to notice. edge-worker/worker.mjs is excluded
// because it is generated here, from sources that are covered.
const dirty = execFileSync(
  "git",
  [
    "status",
    "--porcelain",
    "--untracked-files=no",
    "--",
    ".",
    ":(exclude)edge-worker/worker.mjs",
    // Both of these are written by the build itself, after the commit that is
    // about to be deployed: refusing a tree where they changed would make the
    // stamp impossible to produce at all.
    ":(exclude)edge-worker/build-info.ts",
  ],
  { encoding: "utf8" },
).trim();
if (dirty) {
  fail(
    `the tree has uncommitted changes, so a build stamped ${head.slice(0, 12)} would ship code that is not in ${head.slice(0, 12)} — commit first:\n${dirty.split("\n").slice(0, 8).join("\n")}`,
  );
}

// Types next: a bundle that compiles is not a bundle that runs. On 17 Dec 2026
// a missing `useRef` import built cleanly and threw in the theme provider on the
// live site for two minutes, because this guard only compared stamps.
try {
  execFileSync("npx", ["tsc", "--noEmit", "-p", "tsconfig.json"], { stdio: "inherit" });
} catch {
  fail("tsc reported type errors — the bundle would ship, so the deploy stops here");
}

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

/**
 * Writes dist/public/build.json with the commit this build came from, so a
 * deployed URL can be checked against a branch without guessing from hashes.
 */
import { execSync } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";

const git = (args) => {
  try {
    return execSync(`git ${args}`, { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
};

const payload = {
  commit: git("rev-parse HEAD"),
  branch: git("rev-parse --abbrev-ref HEAD"),
  subject: git("log -1 --pretty=%s"),
  builtAt: new Date().toISOString(),
};

mkdirSync("dist/public", { recursive: true });
writeFileSync("dist/public/build.json", `${JSON.stringify(payload, null, 2)}\n`);
// The service worker carries the commit too, so its bytes differ every deploy
// and the browser actually installs the new one.
const swPath = "dist/public/sw.js";
if (existsSync(swPath)) {
  const sw = readFileSync(swPath, "utf8").replace("__SW_BUILD__", payload.commit.slice(0, 12));
  writeFileSync(swPath, sw);
}
console.log("build.json:", payload.commit.slice(0, 8), payload.branch);

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const publicDir = "/home/antigravity/studyflow-work/dist/public";
const seedFile = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/78ccf18d-2d1a-4745-9b02-602e4a42f587/scratch/edge-worker/seed-snapshot.json";
const outManifest = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/78ccf18d-2d1a-4745-9b02-602e4a42f587/scratch/edge-worker/assets-manifest.json";

const mimeMap = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
};

function walk(dir, prefix = "") {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    if (entry.name === ".gitkeep") continue;
    const full = path.join(dir, entry.name);
    const rel = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      results.push(...walk(full, rel));
    } else if (entry.isFile()) {
      results.push({ full, rel });
    }
  }
  return results;
}

const files = walk(publicDir);
files.push({ full: seedFile, rel: "/__preview_seed.json" });

const manifest = {};
const byHash = {};

for (const { full, rel } of files) {
  const buf = rel === "/__preview_seed.json"
    ? Buffer.from(JSON.stringify(JSON.parse(fs.readFileSync(full, "utf8"))))
    : fs.readFileSync(full);
  const ext = path.extname(rel).toLowerCase();
  const hash = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 32);
  manifest[rel] = { hash, size: buf.length };
  byHash[hash] = {
    rel,
    full,
    minifiedJson: rel === "/__preview_seed.json",
    size: buf.length,
    mimeType: mimeMap[ext] || "application/octet-stream",
  };
}

fs.mkdirSync(path.dirname(outManifest), { recursive: true });
fs.writeFileSync(outManifest, JSON.stringify({ manifest, byHash }, null, 2));
console.log(JSON.stringify({ fileCount: files.length, seedEntry: manifest["/__preview_seed.json"] }));

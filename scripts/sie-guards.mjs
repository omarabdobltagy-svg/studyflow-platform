import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const workDir = process.cwd();
const errors = [];

function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return { h, s: s * 100, l: l * 100 };
}

function parseHex(hex) {
  const clean = hex.replace("#", "");
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function checkColorViolations(filePath, content) {
  const rel = path.relative(workDir, filePath);
  const hexMatches = content.matchAll(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g);
  for (const m of hexMatches) {
    const hex = m[0].toLowerCase();
    if (hex === "#000" || hex === "#000000" || hex === "#fff" || hex === "#ffffff") {
      errors.push(`[pure-bw] ${rel} contains banned ${hex}`);
    }
    const rgb = parseHex(hex);
    if (rgb) {
      const { h, s } = rgbToHsl(rgb[0], rgb[1], rgb[2]);
      if (h >= 70 && h <= 190 && s > 15) {
        errors.push(`[green-hue] ${rel} has green-family color ${hex} (H=${h.toFixed(1)}, S=${s.toFixed(1)}%)`);
      }
    }
  }
  const rgbMatches = content.matchAll(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/g);
  for (const m of rgbMatches) {
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    const { h, s } = rgbToHsl(r, g, b);
    if (h >= 70 && h <= 190 && s > 15) {
      errors.push(`[green-rgb] ${rel} has green-family color rgb(${r},${g},${b})`);
    }
  }
  const kwMatches = content.matchAll(/:\s*[^;]*(?:\b(?:green|teal|mint|lime|emerald|cyan|olive)\b)/gi);
  for (const m of kwMatches) {
    errors.push(`[green-kw] ${rel} has banned color keyword: ${m[0].trim()}`);
  }
}

// 1. Check all SIE CSS & TSX/TS files
const sieFiles = walk(path.join(workDir, "client/src/sie"), [".css", ".ts", ".tsx"]);
for (const f of sieFiles) {
  const content = fs.readFileSync(f, "utf8");
  const rel = path.relative(workDir, f);
  if (f.endsWith(".css")) {
    checkColorViolations(f, content);

    if (/@keyframes\b/.test(content)) {
      errors.push(`[keyframes] ${rel} contains banned @keyframes`);
    }
    if (/\b(?:margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/.test(content)) {
      errors.push(`[physical-dir] ${rel} contains physical left/right property`);
    }
    if (/\btext-align\s*:\s*(?:left|right)\b/.test(content)) {
      errors.push(`[physical-align] ${rel} contains physical text-align left/right`);
    }
    if (/(?:^|[;\s{])(?:left|right)\s*:/.test(content)) {
      errors.push(`[physical-pos] ${rel} contains physical left:/right: positioning`);
    }
    if (/\btransition\s*:[^;]*(?:\bwidth\b|\bheight\b|\btop\b|\bleft\b)/.test(content)) {
      errors.push(`[layout-transition] ${rel} transitions layout property width/height/top/left`);
    }
  } else {
    // TSX/TS: ban heavy legacy deps
    const bannedPkgs = ["framer-motion", "three", "@react-three", "recharts", "next-themes", "vaul", "sonner"];
    for (const pkg of bannedPkgs) {
      if (new RegExp(`from\\s+["']${pkg}`).test(content)) {
        errors.push(`[banned-import] ${rel} imports ${pkg}`);
      }
    }
    if (!f.endsWith("tokens.css") && /#(?:000|000000|fff|ffffff)\b/i.test(content)) {
      errors.push(`[pure-bw-ts] ${rel} contains #000/#fff`);
    }
  }
}

// 2. Check App.tsx & main.tsx
for (const entry of ["client/src/App.tsx", "client/src/main.tsx"]) {
  const full = path.join(workDir, entry);
  const content = fs.readFileSync(full, "utf8");
  const banned = ["framer-motion", "three", "recharts", "next-themes", "vaul", "sonner", "@trpc"];
  for (const pkg of banned) {
    if (content.includes(pkg)) {
      errors.push(`[banned-entry] ${entry} references ${pkg}`);
    }
  }
}

// 3. Check Arabic copy & core text for internal codes, Arabic-Indic digits, and exclamation marks
const textFiles = [
  path.join(workDir, "client/src/sie/copy/ar.ts"),
  ...walk(path.join(workDir, "core"), [".ts"]).filter((p) => !p.includes("__tests__")),
];
for (const f of textFiles) {
  const content = fs.readFileSync(f, "utf8");
  const rel = path.relative(workDir, f);
  if (/\[SIE:/i.test(content)) errors.push(`[leak-token] ${rel} contains [SIE:`);
  if (/\b(?:ARB_G2_BAC|PROG_AI_G2_BAC|not_recorded)\b/.test(content) && !f.endsWith("catalog.ts") && !f.endsWith("engine.ts") && !f.endsWith("core.ts")) {
    // Allow internal subject IDs only inside catalog/engine
  }
  const strLiterals = content.matchAll(/(?:"([^"\\]*(?:\\.[^"\\]*)*)"|`([^`\\]*(?:\\.[^`\\]*)*)`)/g);
  for (const m of strLiterals) {
    const str = m[1] ?? m[2] ?? "";
    if (/\[SIE:|\bARB_G2_BAC\b|\bPROG_AI_G2_BAC\b|\bnot_recorded\b/.test(str)) {
      if (!f.endsWith("catalog.ts") && !f.endsWith("engine.ts") && !f.endsWith("scenarios.ts") && !f.endsWith("rules.ts") && !f.endsWith("pacing.ts") && !f.endsWith("llm.ts")) {
        errors.push(`[leak-str] ${rel} exposes internal key: ${str}`);
      }
      if (f.endsWith("ar.ts")) {
        errors.push(`[leak-copy] ${rel} contains internal key: ${str}`);
      }
    }
    if (/[٠-٩]/.test(str)) {
      errors.push(`[arabic-indic] ${rel} has Arabic-Indic numeral in: ${str}`);
    }
    if (/!/.test(str) && !(f.endsWith("catalog.ts") && str === "!")) {
      errors.push(`[exclamation] ${rel} has exclamation mark in string: ${str}`);
    }
  }
}

// 4. Check built dist/public bundle (CSS green check, banned runtime packages, gzip budget < 180 KB)
const distPublic = path.join(workDir, "dist/public");
if (fs.existsSync(distPublic)) {
  if (fs.existsSync(path.join(distPublic, "__preview_seed.json"))) {
    errors.push("[seed-leak] dist/public/__preview_seed.json must not exist");
  }
  const cssFiles = walk(path.join(distPublic, "assets"), [".css"]);
  for (const cf of cssFiles) {
    checkColorViolations(cf, fs.readFileSync(cf, "utf8"));
  }
  const jsFiles = walk(path.join(distPublic, "assets"), [".js"]);
  for (const jf of jsFiles) {
    const js = fs.readFileSync(jf, "utf8");
    const rel = path.relative(workDir, jf);
    if (js.includes("recharts") || js.includes("WebGLRenderer")) {
      errors.push(`[banned-bundle] ${rel} bundled recharts or three/WebGLRenderer`);
    }
  }

  const indexHtml = fs.readFileSync(path.join(distPublic, "index.html"), "utf8");
  const entryAssets = new Set();
  for (const m of indexHtml.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)) {
    entryAssets.add(m[1].replace(/^\//, ""));
  }
  let gzipBytes = 0;
  for (const assetRel of entryAssets) {
    const full = path.join(distPublic, assetRel);
    if (fs.existsSync(full)) {
      const gz = zlib.gzipSync(fs.readFileSync(full));
      gzipBytes += gz.length;
    }
  }
  const kb = (gzipBytes / 1024).toFixed(1);
  console.log(`[sie-guards] Initial / JS+CSS gzip size: ${kb} KB (${entryAssets.size} entry assets)`);
  if (gzipBytes >= 180 * 1024) {
    errors.push(`[budget] Initial / gzip payload ${kb} KB exceeds 180 KB limit`);
  }
}

if (errors.length > 0) {
  console.error("[sie-guards] FAILED with violations:");
  for (const e of errors) console.error(" -", e);
  process.exit(1);
}
console.log("[sie-guards] ALL STATIC GUARDS PASSED (0 violations).");

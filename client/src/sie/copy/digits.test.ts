import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { num, pct } from "./format";

/**
 * One numeral system, enforced instead of remembered.
 *
 * Omar's rule: every number the app prints is a Latin digit (0-9), never
 * Arabic-Indic. Two screens had grown their own converter and drifted back, so
 * this test reads the source that renders and fails on the first Arabic-Indic
 * digit it finds. A screen that formats numbers itself fails here.
 */

const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/;
const SCANNED_ROOTS = ["client/src", "core", "shared"];
const SCANNED_EXTENSIONS = [".ts", ".tsx", ".css"];
const NOT_SOURCE = /(\.test\.|\.spec\.|node_modules|dist|__snapshots__)/;

function walk(dir: string, found: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return found;
  }
  for (const entry of entries) {
    if (NOT_SOURCE.test(entry)) continue;
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) walk(full, found);
    else if (SCANNED_EXTENSIONS.some((extension) => entry.endsWith(extension))) found.push(full);
  }
  return found;
}

describe("digits", () => {
  it("prints Latin digits everywhere the app renders", () => {
    const root = process.cwd();
    const offenders: string[] = [];

    for (const scanned of SCANNED_ROOTS) {
      for (const file of walk(join(root, scanned))) {
        const text = readFileSync(file, "utf8");
        const lines = text.split("\n");
        lines.forEach((line, index) => {
          if (ARABIC_INDIC.test(line)) {
            offenders.push(`${relative(root, file)}:${index + 1}: ${line.trim().slice(0, 120)}`);
          }
        });
      }
    }

    expect(offenders, `Arabic-Indic digits belong nowhere in rendered output:\n${offenders.join("\n")}`).toEqual([]);
  });

  it("has no screen of its own that formats digits", () => {
    const root = process.cwd();
    // A local converter is how the drift started: the canvas screen carried a
    // digit table of its own and printed Arabic-Indic for months.
    const LOCAL_CONVERTER = /(AR_DIGITS|ARABIC_DIGITS|function\s+ar\s*\(|const\s+ar\s*=|toLocaleString\(\s*["'`]ar|Intl\.NumberFormat\(\s*["'`]ar|Intl\.DateTimeFormat\(\s*["'`]ar)/;
    const offenders: string[] = [];

    for (const file of walk(join(root, "client/src/sie"))) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (LOCAL_CONVERTER.test(line)) offenders.push(`${relative(root, file)}:${index + 1}: ${line.trim().slice(0, 120)}`);
      });
    }

    expect(offenders, `format numbers with copy/format, not with a converter of your own:\n${offenders.join("\n")}`).toEqual([]);
  });

  it("turns Arabic-Indic input into Latin digits instead of passing it through", () => {
    expect(num("\u0663\u0660")).toBe("30");
    expect(num(30)).toBe("30");
    expect(num("\u06F1\u06F4")).toBe("14");
    expect(pct(52)).toBe("52%");
    expect(ARABIC_INDIC.test(num("\u0661\u0662 \u0663"))).toBe(false);
  });
});

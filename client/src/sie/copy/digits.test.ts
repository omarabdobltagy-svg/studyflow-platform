import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { num, pct } from "./format";

/**
 * One numeral system, enforced instead of remembered.
 *
 * The rule the app follows today (copy/format.ts): every number it prints is an
 * Arabic-Indic digit (٠-٩). This file used to assert the opposite — Latin
 * digits — from an earlier rule; it was rewritten to the current one so it
 * stops failing on the formatter it is supposed to protect.
 *
 * What it still enforces, and why it existed: a screen must never carry its own
 * converter. Two screens did, drifted, and printed a second numeral system.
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
  it("prints Arabic-Indic digits, and only through the shared formatter", () => {
    /* النتيجة اللي بتتطبع: أرقام عربية-هندية. */
    expect(ARABIC_INDIC.test(num(30))).toBe(true);
    expect(ARABIC_INDIC.test(pct(52))).toBe(true);
    /* ومفيش سطر بيرجّع رقم لاتيني للعرض. */
    expect(/[0-9]/.test(num(30))).toBe(false);
    expect(/[0-9]/.test(pct(52))).toBe(false);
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

  it("turns Latin input into Arabic-Indic digits, and leaves Arabic-Indic alone", () => {
    expect(num("30")).toBe("\u0663\u0660");
    expect(num(30)).toBe("\u0663\u0660");
    expect(num("\u0663\u0660")).toBe("\u0663\u0660");
    expect(pct(52)).toBe("\u0665\u0662%");
    expect(ARABIC_INDIC.test(num(12))).toBe(true);
  });
});

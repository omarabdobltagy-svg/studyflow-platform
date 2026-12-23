import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  WeekAsideSkeleton,
  WeekMobileHeroSkeleton,
  WeekPrimarySkeleton,
} from "./WeekSkeleton";
import { WeekEmptyState } from "./WeekEmptyState";
import { WeekErrorState } from "./WeekErrorState";

const REPO_ROOT = path.resolve(import.meta.dirname, "../../../../..");
const WEEK_FEATURE_DIR = path.join(REPO_ROOT, "client/src/features/week");
const WEEK_SCREEN_FILES = [
  path.join(REPO_ROOT, "client/src/sie/screens/week/WeekScreen.tsx"),
  path.join(REPO_ROOT, "client/src/sie/screens/week/WeekScreen.module.css"),
];

function walkFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s: s * 100 };
}

function parseHex(hex: string): [number, number, number] | null {
  const c = hex.replace("#", "");
  if (c.length === 3) {
    return [
      parseInt(c[0] + c[0], 16),
      parseInt(c[1] + c[1], 16),
      parseInt(c[2] + c[2], 16),
    ];
  }
  if (c.length === 6) {
    return [
      parseInt(c.slice(0, 2), 16),
      parseInt(c.slice(2, 4), 16),
      parseInt(c.slice(4, 6), 16),
    ];
  }
  return null;
}

describe("Phase 6 — Edge States, Dark/Light Tokens & Motion Physics", () => {
  it("WeekSkeleton renders matched hero, primary (week & month), and desktop aside placeholders", () => {
    const mobileHero = renderToStaticMarkup(
      React.createElement(WeekMobileHeroSkeleton, { view: "week" }),
    );
    expect(mobileHero).toContain('data-week-skeleton="mobile-hero"');

    const primaryWeek = renderToStaticMarkup(
      React.createElement(WeekPrimarySkeleton, { view: "week", isWide: false }),
    );
    expect(primaryWeek).toContain('data-week-skeleton="primary"');
    expect(primaryWeek).toContain('aria-busy="true"');

    const primaryMonth = renderToStaticMarkup(
      React.createElement(WeekPrimarySkeleton, { view: "month", isWide: true }),
    );
    expect(primaryMonth).toContain('data-week-skeleton="primary"');

    const aside = renderToStaticMarkup(React.createElement(WeekAsideSkeleton));
    expect(aside).toContain('data-week-skeleton="aside"');
  });

  it("WeekEmptyState renders distinct empty-week and all-done-week states", () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(WeekEmptyState, {
        variant: "empty",
        onAction: () => {},
      }),
    );
    expect(emptyHtml).toContain('data-week-empty="empty"');
    expect(emptyHtml).toContain("أسبوعك فاضي لسه — تحب نوزّعلك مهام من المنهج؟");
    expect(emptyHtml).toContain('data-empty-action-btn="true"');

    const allDoneHtml = renderToStaticMarkup(
      React.createElement(WeekEmptyState, {
        variant: "allDone",
        doneTasks: 6,
        formattedDuration: "٣ ساعات",
        onNextWeek: () => {},
      }),
    );
    expect(allDoneHtml).toContain('data-week-empty="all-done"');
    expect(allDoneHtml).toContain("قفّلت مهام الأسبوع كله");
    expect(allDoneHtml).toContain("٦ مهام");
    expect(allDoneHtml).toContain("شوف الأسبوع الجاي");
  });

  it("WeekErrorState renders non-destructive banner and full error card with retry", () => {
    const bannerHtml = renderToStaticMarkup(
      React.createElement(WeekErrorState, {
        variant: "banner",
        onRetry: () => {},
      }),
    );
    expect(bannerHtml).toContain('role="alert"');
    expect(bannerHtml).toContain('data-week-error="banner"');
    expect(bannerHtml).toContain("حصلت مشكلة في التحديث");
    expect(bannerHtml).toContain("إعادة المحاولة");

    const fullHtml = renderToStaticMarkup(
      React.createElement(WeekErrorState, {
        variant: "full",
        onRetry: () => {},
      }),
    );
    expect(fullHtml).toContain('role="alert"');
    expect(fullHtml).toContain('data-week-error="full"');
    expect(fullHtml).toContain("إعادة المحاولة");
  });

  it("enforces token centralization, zero green, zero banned palette, zero linear easing, and logical RTL CSS", () => {
    const files = [
      ...walkFiles(WEEK_FEATURE_DIR, [".css", ".ts", ".tsx"]).filter(
        (f) => !f.endsWith(".test.ts"),
      ),
      ...WEEK_SCREEN_FILES,
    ];
    const violations: string[] = [];

    for (const file of files) {
      const rel = path.relative(REPO_ROOT, file);
      const txt = fs.readFileSync(file, "utf8");
      const isTokensFile = rel.endsWith("weekTokens.css");

      for (const m of txt.matchAll(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g)) {
        const hex = m[0].toLowerCase();
        if (!isTokensFile) {
          violations.push(`hardcoded-hex ${rel}: ${hex}`);
        }
        if (["#000", "#000000", "#fff", "#ffffff"].includes(hex)) {
          violations.push(`pure-bw ${rel}: ${hex}`);
        }
        if (["#0b0e14", "#131823", "#1a2130"].includes(hex)) {
          violations.push(`banned-cool-palette ${rel}: ${hex}`);
        }
        const rgb = parseHex(hex);
        if (rgb) {
          const { h, s } = rgbToHsl(...rgb);
          if (h >= 70 && h <= 190 && s > 15) {
            violations.push(`green-hex ${rel}: ${hex}`);
          }
        }
      }

      for (const m of txt.matchAll(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/g)) {
        const { h, s } = rgbToHsl(Number(m[1]), Number(m[2]), Number(m[3]));
        if (h >= 70 && h <= 190 && s > 15) {
          violations.push(`green-rgb ${rel}: ${m[0]}`);
        }
      }

      if (file.endsWith(".css")) {
        if (/@keyframes\b/.test(txt)) violations.push(`keyframes ${rel}`);
        if (/\b(?:transition|animation)[^;]*\blinear\b/i.test(txt)) {
          violations.push(`linear-easing ${rel}`);
        }
        if (/\b(?:margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/.test(txt)) {
          violations.push(`physical-dir ${rel}`);
        }
        if (/\btext-align\s*:\s*(?:left|right)\b/.test(txt)) {
          violations.push(`physical-align ${rel}`);
        }
        if (/(?:^|[;\s{])(?:left|right)\s*:/.test(txt)) {
          violations.push(`physical-pos ${rel}`);
        }
        if (/\btransition\s*:[^;]*(?:\bwidth\b|\bheight\b|\btop\b|\bleft\b)/.test(txt)) {
          violations.push(`layout-transition ${rel}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});

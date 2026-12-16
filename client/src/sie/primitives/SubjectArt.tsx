import React from "react";
import styles from "./SubjectArt.module.css";

/**
 * The subject's own mark: drawn art per material family, never a stock photo.
 * One SVG serves both sizes — a 12px glyph for a calendar cell, a 16:5 band for
 * a card's media area — so the same shape tells you "Arabic" in both places.
 *
 * The band is a quiet duotone: one dark base and one desaturated tint, at the
 * contrast of a photograph printed on the card rather than a lit panel. It must
 * never compete with the live accent, and two cards of the same subject get
 * different crops so they read as siblings, not copies.
 */

export type SubjectFamily = "arabic" | "english" | "history" | "code" | "math" | "science" | "other";

export function subjectFamily(subjectName: string): SubjectFamily {
  const name = subjectName || "";
  if (/عرب|نصوص|أدب|بلاغ/.test(name)) return "arabic";
  if (/إنجليز|انجليز|English/i.test(name)) return "english";
  if (/تاريخ|جغراف/.test(name)) return "history";
  if (/برمج|ذكاء|حاسب|كود/.test(name)) return "code";
  if (/رياض|جبر|هندس/.test(name)) return "math";
  if (/فيزي|كيم|أحياء|احياء|علوم/.test(name)) return "science";
  return "other";
}

function glyph(family: SubjectFamily) {
  switch (family) {
    case "arabic":
      return (
        <>
          <path d="M20 62c10-22 22-32 34-30 9 1 8 12 0 16-9 5-18-2-16-14 2-11 14-18 26-14" />
          <path d="M92 24v34M104 24v34M116 30c0 16-6 24-14 26" opacity="0.55" />
        </>
      );
    case "english":
      return (
        <>
          <path d="M22 60V28h10c7 0 11 4 11 10s-4 10-11 10H22" />
          <path d="M52 60V28M52 44h14M66 60V40" opacity="0.7" />
          <path d="M84 60V28l14 32 14-32v32" opacity="0.5" />
        </>
      );
    case "history":
      return (
        <>
          <path d="M26 60V32h20v28M26 40h20M26 50h20" />
          <path d="M22 64h28" />
          <path d="M62 60c0-18 8-28 18-28s18 10 18 28" opacity="0.6" />
          <path d="M110 34v26M124 34v26M138 34v26" opacity="0.4" />
        </>
      );
    case "code":
      return (
        <>
          <path d="M46 32 26 46l20 14" />
          <path d="M114 32l20 14-20 14" />
          <path d="M76 28l10 36" opacity="0.6" />
        </>
      );
    case "math":
      return (
        <>
          <path d="M30 32h26l-16 32h18" />
          <path d="M78 34l20 24M98 34 78 58" opacity="0.6" />
          <path d="M112 46h24" opacity="0.4" />
        </>
      );
    case "science":
      return (
        <>
          <ellipse cx="70" cy="46" rx="30" ry="12" />
          <ellipse cx="70" cy="46" rx="12" ry="30" opacity="0.5" />
          <circle cx="70" cy="46" r="4" />
          <path d="M118 30v32M104 46h28" opacity="0.4" />
        </>
      );
    default:
      return (
        <>
          <circle cx="56" cy="46" r="16" />
          <circle cx="86" cy="46" r="16" opacity="0.6" />
          <path d="M40 46h62" opacity="0.35" />
        </>
      );
  }
}

export function SubjectMark({ subject, size = 12, className = "" }: { subject: string; size?: number; className?: string }) {
  return (
    <svg
      className={[styles.mark, className].filter(Boolean).join(" ")}
      width={size}
      height={size}
      viewBox="0 0 160 90"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        {glyph(subjectFamily(subject))}
      </g>
    </svg>
  );
}

/** Four crops per family, chosen by a stable seed, so siblings differ. */
function cropFor(seed: number) {
  const crops = [
    { scale: 1.55, x: -6, y: -16, rotate: -6, opacity: 0.2 },
    { scale: 2.1, x: -58, y: -48, rotate: 4, opacity: 0.17 },
    { scale: 1.25, x: 18, y: -6, rotate: 0, opacity: 0.22 },
    { scale: 2.6, x: -110, y: -74, rotate: -3, opacity: 0.15 },
  ];
  return crops[Math.abs(seed) % crops.length];
}

export function SubjectArt({
  subject,
  seed = 0,
  className = "",
}: {
  subject: string;
  /** Any stable number per card. Same subject, different seed = different crop. */
  seed?: number;
  className?: string;
}) {
  const family = subjectFamily(subject);
  const uid = React.useId().replace(/:/g, "");
  const crop = cropFor(seed);
  return (
    <span className={[styles.band, className].filter(Boolean).join(" ")} aria-hidden="true">
      <svg className={styles.art} viewBox="0 0 160 60" preserveAspectRatio="xMidYMid slice" focusable="false">
        <defs>
          <linearGradient id={`${uid}_wash`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.1" />
            <stop offset="65%" stopColor="currentColor" stopOpacity="0.035" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.015" />
          </linearGradient>
        </defs>
        <rect width="160" height="60" fill={`url(#${uid}_wash)`} />
        <g
          transform={`translate(${crop.x} ${crop.y}) rotate(${crop.rotate} 80 30) scale(${crop.scale})`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          opacity={crop.opacity}
        >
          {glyph(family)}
        </g>
      </svg>
    </span>
  );
}

export default SubjectArt;

import React, { useMemo, useState } from "react";
import { arDigits } from "@/sie/copy/ar";
import type { MomentumSummary } from "../domain/types";
import styles from "./MomentumRibbon.module.css";

const BAR_COUNT = 14;
const SVG_W = 112;
const SVG_H = 24;

export function MomentumRibbon({ momentum }: { momentum: MomentumSummary }) {
  const [expanded, setExpanded] = useState(false);

  const geometry = useMemo(() => {
    const raw = momentum.points.slice(-BAR_COUNT);
    const padCount = Math.max(0, BAR_COUNT - raw.length);
    const points = [
      ...Array.from({ length: padCount }, (_, idx) => ({
        date: `pad_${idx}`,
        actualMin: 0,
        isToday: false,
      })),
      ...raw,
    ];

    const maxMin = Math.max(30, ...points.map((p) => p.actualMin));
    const step = SVG_W / BAR_COUNT;
    const barW = 4;

    const bars = points.map((point, index) => {
      const ratio = point.actualMin > 0 ? Math.min(1, point.actualMin / maxMin) : 0;
      const h = point.actualMin > 0 ? Math.max(5, Math.round(ratio * (SVG_H - 4))) : 3;
      const x = Math.round(index * step + (step - barW) / 2);
      const y = SVG_H - h;
      const cx = x + barW / 2;
      return {
        key: point.date,
        x,
        y,
        cx,
        h,
        active: point.actualMin > 0,
        isToday: point.isToday,
      };
    });

    const linePath = bars
      .map((bar, idx) => `${idx === 0 ? "M" : "L"}${bar.cx.toFixed(1)},${Math.max(2, bar.y).toFixed(1)}`)
      .join(" ");

    return { bars, linePath };
  }, [momentum.points]);

  return (
    <div className={styles.wrap} data-momentum-ribbon="true">
      <button
        type="button"
        className={styles.trigger}
        aria-expanded={expanded}
        aria-label={`نشاط آخر ١٤ يوم — ${momentum.comparisonTextAr}`}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <svg
          className={styles.svg}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-hidden="true"
        >
          {geometry.bars.map((bar) => (
            <rect
              key={bar.key}
              x={bar.x}
              y={bar.y}
              width={4}
              height={bar.h}
              rx={2}
              className={
                bar.isToday
                  ? styles.barToday
                  : bar.active
                    ? styles.barDone
                    : styles.barEmpty
              }
            />
          ))}
          <path d={geometry.linePath} className={styles.waveLine} />
        </svg>
        <span className={styles.caption}>
          {momentum.averageDailyMin > 0 ? `${arDigits(momentum.averageDailyMin)} د/يوم` : "١٤ يوم"}
        </span>
      </button>

      {expanded ? (
        <div className={styles.detail} role="status" data-momentum-detail="true">
          <span>{momentum.comparisonTextAr}</span>
        </div>
      ) : null}
    </div>
  );
}

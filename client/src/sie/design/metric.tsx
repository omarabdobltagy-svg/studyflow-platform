import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ProgressMetric } from "../screens/week/planClock";

/**
 * The one switch that decides how progress is measured, and with it whether the
 * plan carries a clock.
 *
 * - "task" (the default): finished steps. No screen prints a duration, a cap or
 *   a minute budget, and the plan gives one clear step a day.
 * - "time": minutes. Every screen that shows progress counts minutes, and the
 *   plan is shaped around a daily minute budget.
 *
 * There used to be two switches — a plan mode on the server and a metric kept
 * on the device — and neither governed everything. Now this is the only one the
 * student sees: it drives every screen, and the plan's own mode follows it (the
 * settings screen sends it to the server when the student picks it).
 *
 * Curriculum coverage (the percentage) is a third, independent number and is
 * not affected by this.
 */
export type SieMetric = ProgressMetric;

interface MetricCtxValue {
  metric: SieMetric;
  /** True once this device has a stored choice (or adopted the plan's mode). */
  chosen: boolean;
  setMetric: (next: SieMetric) => void;
  /** Adopt the plan's own mode, once, on a device that never chose. */
  adopt: (next: SieMetric) => void;
}

const MetricContext = createContext<MetricCtxValue | null>(null);
const STORAGE_KEY = "sie-progress-metric";

function readStored(): SieMetric | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "time" || val === "task" ? val : null;
  } catch {
    return null;
  }
}

export function SieMetricProvider({ children }: { children: React.ReactNode }) {
  const [metric, setMetricState] = useState<SieMetric>(() => readStored() ?? "task");
  const [chosen, setChosen] = useState<boolean>(() => readStored() !== null);

  useEffect(() => {
    document.documentElement.dataset.metric = metric;
  }, [metric]);

  const setMetric = useCallback((next: SieMetric) => {
    setMetricState(next);
    setChosen(true);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore storage quota */
    }
  }, []);

  // A device that never chose follows the plan it is looking at, so the switch
  // never says "task" over a plan that was built with a clock.
  const adopt = useCallback((next: SieMetric) => {
    setMetricState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore storage quota */
    }
  }, []);

  return (
    <MetricContext.Provider value={{ metric, chosen, setMetric, adopt }}>{children}</MetricContext.Provider>
  );
}

export function useSieMetric(): MetricCtxValue {
  const ctx = useContext(MetricContext);
  if (!ctx) {
    return { metric: "task", chosen: false, setMetric: () => {}, adopt: () => {} };
  }
  return ctx;
}

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

/**
 * How the app measures progress.
 * - "task" (default): completed lessons / finished tasks. Omar's choice — he does not
 *   want productivity measured in minutes.
 * - "time": minutes studied.
 * Curriculum coverage (the percentage) is a third thing and is not affected by this.
 */
export type SieMetric = "task" | "time";

interface MetricCtxValue {
  metric: SieMetric;
  setMetric: (next: SieMetric) => void;
}

const MetricContext = createContext<MetricCtxValue | null>(null);
const STORAGE_KEY = "sie-progress-metric";

function readStored(): SieMetric {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "time" ? "time" : "task";
  } catch {
    return "task";
  }
}

export function SieMetricProvider({ children }: { children: React.ReactNode }) {
  const [metric, setMetricState] = useState<SieMetric>(readStored);

  useEffect(() => {
    document.documentElement.dataset.metric = metric;
    try {
      localStorage.setItem(STORAGE_KEY, metric);
    } catch {
      /* ignore storage quota */
    }
  }, [metric]);

  const setMetric = useCallback((next: SieMetric) => setMetricState(next), []);

  return <MetricContext.Provider value={{ metric, setMetric }}>{children}</MetricContext.Provider>;
}

export function useSieMetric(): MetricCtxValue {
  const ctx = useContext(MetricContext);
  if (!ctx) return { metric: "task", setMetric: () => {} };
  return ctx;
}

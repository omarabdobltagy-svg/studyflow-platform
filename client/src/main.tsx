import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { registerMehwarServiceWorker } from "./lib/pwa";
import { SieThemeProvider } from "./sie/design/theme";
import { ThemeProvider } from "./sie/theme/ThemeProvider";
import { SieMetricProvider } from "./sie/design/metric";
import { applyDemoFromUrl } from "./sie/core/demo";
import { clearLegacyDeviceVault } from "./sie/core/deviceVault";
import { guardBuild } from "./lib/buildGuard";
import { bootMark } from "./lib/bootMarks";
import { CrashBoundary } from "./sie/shell/CrashBoundary";

bootMark("entry-exec");

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 0,
    },
  },
});

// ?demo=1 opens the whole platform with a full plan behind it and no account.
// It is read here, once, before anything asks who is signed in.
applyDemoFromUrl();

/* الخزنة القديمة اللي كانت بتحفظ كلمة سر المنصة كنص مكشوف بتتشال من أول
   تحميل، من غير ما نستنى حد يسجل خروج. جهاز عليه نسخة قديمة مينفعش يفضل
   شايل كلمة سر لحد ما صاحبه يفتكر. */
clearLegacyDeviceVault();

// A page still running an older entry reloads itself once onto the current one.
guardBuild();

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <QueryClientProvider client={queryClient}>
      <SieThemeProvider>
        {/* الثيم بره كل حاجة تانية: تبديله مايعملش reload ولا يلمس أي query. */}
        <ThemeProvider>
          <SieMetricProvider>
            {/* لو أي شاشة وقعت في الرندر، الطالب بيشوف كلام صادق وزرار،
                مش صفحة بيضا. */}
            <CrashBoundary>
              <App />
            </CrashBoundary>
          </SieMetricProvider>
        </ThemeProvider>
      </SieThemeProvider>
    </QueryClientProvider>,
  );
}

// Offline support: the app is installed on the phone and must open without a
// network. Registration runs after the first paint and never blocks it.
registerMehwarServiceWorker();

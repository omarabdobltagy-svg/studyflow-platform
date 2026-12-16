import React, { Component, type ReactNode } from "react";
import { Router as WouterRouter } from "wouter";
import { AR } from "./sie/copy/ar";
import { SieRoutes } from "./sie/shell/routes";

type BoundaryState = { hasError: boolean };

class SieErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          dir="rtl"
          className="container-sie"
          style={{
            minHeight: "100dvh",
            display: "grid",
            placeItems: "center",
            paddingBlock: "var(--s-6)",
          }}
        >
          <section
            style={{
              width: "100%",
              maxWidth: "var(--sheet-w)",
              backgroundColor: "var(--surface)",
              border: "1px solid var(--line-active)",
              borderRadius: "var(--r-card)",
              padding: "var(--card-pad)",
              display: "flex",
              flexDirection: "column",
              gap: "var(--s-4)",
            }}
          >
            <h1 className="t-h2">{AR.states.errorTitle}</h1>
            <div style={{ display: "flex", gap: "var(--s-2)", flexWrap: "wrap" }}>
              <a
                href="/"
                style={{
                  minHeight: "var(--ctrl-h)",
                  paddingInline: "var(--s-5)",
                  borderRadius: "var(--r-pill)",
                  backgroundColor: "var(--signal)",
                  color: "var(--obsidian)",
                  display: "inline-flex",
                  alignItems: "center",
                  fontWeight: 600,
                }}
              >
                {AR.nav.workflow}
              </a>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  minHeight: "var(--ctrl-h)",
                  paddingInline: "var(--s-5)",
                  borderRadius: "var(--r-pill)",
                  border: "1px solid var(--line-active)",
                  color: "var(--text)",
                }}
              >
                {AR.states.errorRetry}
              </button>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <SieErrorBoundary>
      <WouterRouter>
        <SieRoutes />
      </WouterRouter>
    </SieErrorBoundary>
  );
}

export default App;

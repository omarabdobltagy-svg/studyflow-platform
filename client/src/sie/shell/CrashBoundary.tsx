import React from "react";

/**
 * آخر خط دفاع في الواجهة.
 *
 * لو أي كومبوننت وقع في الرندر، رياكت بيمسح الشجرة كلها ويسيب صفحة فاضية —
 * والطالب بيشوف بياض ومش عارف يعمل إيه. الشاشة دي بتقول اللي حصل بصدق، وبتقول
 * إن المشكلة عندنا مش في حسابه، وبنديله زرار واحد يعيد المحاولة. مفيش تفاصيل
 * تقنية على الشاشة: البلاغ بيروح للسيرفر، مش للطالب.
 */
interface Props {
  children: React.ReactNode;
}

interface State {
  failed: boolean;
}

export class CrashBoundary extends React.Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    try {
      void fetch("/api/client-error", {
        method: "POST",
        headers: { "content-type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          message: String(error?.message ?? "unknown").slice(0, 500),
          name: String(error?.name ?? "Error").slice(0, 80),
          component: String(info?.componentStack ?? "").slice(0, 800),
          path: typeof location !== "undefined" ? location.pathname : "",
        }),
      }).catch(() => {});
    } catch {
      /* الشبكة وقعت: مفيش بلاغ، والشاشة شغالة. */
    }
  }

  render(): React.ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        dir="rtl"
        style={{
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: 24,
          background: "#0f1113",
          color: "#f2efe9",
          fontFamily: "inherit",
        }}
      >
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 20, fontWeight: 800, margin: "0 0 10px" }}>
            حصل خطأ في الصفحة — مش في حسابك
          </h1>
          <p style={{ fontSize: 14, lineHeight: 1.9, color: "#b9b3a9", margin: "0 0 18px" }}>
            بياناتك وخطتك محفوظة زي ما هي. جرّب تفتح الصفحة تاني، ولو رجع تاني قوللنا وإحنا بنصلّحها.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: "10px 18px",
              borderRadius: 12,
              border: "1px solid #3a3f45",
              background: "#1a1d21",
              color: "#f2efe9",
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            جرّب تاني
          </button>
        </div>
      </div>
    );
  }
}

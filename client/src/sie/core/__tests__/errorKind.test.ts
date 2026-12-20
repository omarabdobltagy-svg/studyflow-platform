import { describe, expect, it } from "vitest";
import { bootstrapDecision, classify, classifyError, failureFor } from "../errorKind";

describe("classify", () => {
  it("429 is rate limited, never offline", () => {
    expect(classify(429, false)).toBe("rate_limited");
    expect(classify(429, true)).toBe("rate_limited");
  });
  it("401 and 403 are auth", () => {
    expect(classify(401)).toBe("auth");
    expect(classify(403)).toBe("auth");
  });
  it("5xx is a server error", () => {
    expect(classify(503)).toBe("server_error");
  });
  it("status 0 with the browser offline is offline", () => {
    expect(classify(0, false)).toBe("offline");
  });
  it("status 0 while online is a server error, not offline", () => {
    expect(classify(0, true)).toBe("server_error");
  });
  it("a fetch TypeError is offline only when the browser is offline", () => {
    expect(classifyError(new TypeError("Failed to fetch"), false)).toBe("offline");
    expect(classifyError(new TypeError("Failed to fetch"), true)).toBe("offline");
    expect(classifyError(new Error("boom"), true)).toBe("server_error");
  });
});

describe("failureFor", () => {
  it("only offline may show the saved copy", () => {
    expect(failureFor("offline").canShowCached).toBe(true);
    expect(failureFor("rate_limited").canShowCached).toBe(false);
    expect(failureFor("server_error").canShowCached).toBe(false);
    expect(failureFor("auth").canShowCached).toBe(false);
  });
  it("rate limited never says there is no connection", () => {
    const f = failureFor("rate_limited");
    expect(f.message).not.toMatch(/اتصال/);
    expect(f.message).toMatch(/السيرفر/);
  });
  it("every kind has a message and an action", () => {
    (["offline", "rate_limited", "server_error", "auth"] as const).forEach((k) => {
      const f = failureFor(k);
      expect(f.message.length).toBeGreaterThan(10);
      expect(f.action.length).toBeGreaterThan(2);
    });
  });
});

describe("bootstrapDecision — النسخة المحفوظة في offline بس", () => {
  it("offline ومعانا نسخة محفوظة: نعرضها", () => {
    const d = bootstrapDecision("offline", true);
    expect(d.useCached).toBe(true);
    expect(d.failure.canShowCached).toBe(true);
  });

  it("offline ومفيش نسخة محفوظة: منعرضش حاجة", () => {
    expect(bootstrapDecision("offline", false).useCached).toBe(false);
  });

  it("429 ومعانا نسخة محفوظة: مش نعرضها، والرسالة مش «مفيش اتصال»", () => {
    const d = bootstrapDecision("rate_limited", true);
    expect(d.useCached).toBe(false);
    expect(d.failure.message).not.toMatch(/اتصال|نت/);
  });

  it("5xx ومعانا نسخة محفوظة: مش نعرضها", () => {
    expect(bootstrapDecision("server_error", true).useCached).toBe(false);
  });

  it("auth: زرار الدخول، ومفيش نسخة محفوظة", () => {
    const d = bootstrapDecision("auth", true);
    expect(d.useCached).toBe(false);
    expect(d.failure.action).toBe("تسجيل الدخول");
  });
});

import { describe, expect, it } from "vitest";
import { toAssistantDisplayText, toSafeDisplayText, toUserErrorMessage } from "./safe-display";

describe("safe display text", () => {
  it("does not expose serialized teacher updates or monthly exam scope state", () => {
    const raw = '{"teacherPublicUpdates":[{"externalId":"youtube:abc123","teacherId":"T_AR_TEST","matchedSignals":2}],"monthlyExamScopes":{"ARB_G2_BAC::2026-11-29":{"includedNodeIds":["ARB_U2_N3"]}}}';
    expect(toSafeDisplayText(raw, "تفاصيل غير متاحة")).toBe("تفاصيل غير متاحة");
  });

  it("does not expose database query diagnostics with serialized selection parameters", () => {
    const raw = 'Failed query: update studentProfiles set selectionJson = ? where userId = ? params: [{"teacherPublicUpdates":[],"monthlyExamScopes":{}},42]';
    expect(toUserErrorMessage(new Error(raw))).toContain("حدث خطأ");
    expect(toUserErrorMessage(new Error(raw))).not.toContain("teacherPublicUpdates");
  });

  it("preserves ordinary Arabic user-facing status text", () => {
    expect(toSafeDisplayText("جارٍ تحليل الفيديو وربطه بالدرس.", "غير متاح"))
      .toBe("جارٍ تحليل الفيديو وربطه بالدرس.");
  });

  it("keeps readable context while dropping an appended internal payload", () => {
    expect(toSafeDisplayText('تعذّر حفظ التحديث. {"monthlyExamScopes":{}}', "غير متاح"))
      .toBe("تعذّر حفظ التحديث");
  });

  it("replaces a raw assistant payload with a clear user-facing fallback", () => {
    expect(toAssistantDisplayText('{"externalId":"youtube:abc","verificationState":"pending"}'))
      .toContain("تعذّر عرض هذا الرد");
  });
});

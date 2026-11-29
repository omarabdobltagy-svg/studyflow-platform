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

  it("hides MySQL TEXT capacity failures even when the ORM omits its SQL prefix", () => {
    const raw = "Data too long for column 'selectionJson' at row 1";
    expect(toUserErrorMessage(new Error(raw))).toBe("حدث خطأ أثناء تنفيذ الطلب. لم يتم حذف بياناتك المحفوظة.");
    expect(toSafeDisplayText(raw, "تفاصيل غير متاحة")).toBe("تفاصيل غير متاحة");
  });

  it("hides SQLSTATE 22001 and raw MySQL driver errors", () => {
    expect(toUserErrorMessage(new Error("ER_DATA_TOO_LONG: SQLSTATE 22001"))).toContain("حدث خطأ");
    expect(toUserErrorMessage(new Error("Error: Data too long for column"))).not.toContain("selectionJson");
  });

  it("catches database capacity errors regardless of driver capitalization", () => {
    expect(toSafeDisplayText("MYSQL2 Error: Data Too Long For Column selectionJson", "غير متاح"))
      .toBe("غير متاح");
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

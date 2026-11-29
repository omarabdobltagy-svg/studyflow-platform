import { describe, expect, it } from "vitest";
import { getCairoExamUnitTwoFocus } from "./cairo-baccalaureate-exam-calendar";

describe("Cairo exam review topics", () => {
  it("shows each Arabic root lesson once and hides continuation/application aliases", () => {
    const focus = getCairoExamUnitTwoFocus("ARB_G2_BAC");
    const titles = focus.lessons.map(lesson => lesson.title);
    const ids = focus.lessons.map(lesson => lesson.nodeId);

    expect(ids.filter(id => id === "ARB_U2_N1")).toHaveLength(1);
    expect(titles.filter(title => title === "الممنوع من الصرف وعلل منعه")).toHaveLength(1);
    expect(titles).not.toContain("تابع الممنوع من الصرف وعلل منعه");
    expect(titles).not.toContain("تطبيق على الممنوع من الصرف وعلل منعه");

    // Independent lesson entries remain visible in the review topics.
    expect(ids).toContain("ARB_U2_L1");
    expect(ids).toContain("ARB_U2_L2");
    expect(ids).toContain("ARB_U2_L3");
    expect(ids).toContain("ARB_SPELL_U2_MIDDLE_HAMZA");
  });

  it("does not collapse unrelated English topic entries", () => {
    const focus = getCairoExamUnitTwoFocus("ENG1_G2_BAC");
    expect(focus.lessons.length).toBeGreaterThan(0);
    expect(new Set(focus.lessons.map(lesson => lesson.nodeId)).size).toBe(focus.lessons.length);
  });
});

/**
 * The focus recommendation is a rule, not a mood: every branch has a fact that
 * chose it, and the sentence it shows has to match that fact.
 */
import { describe, expect, it } from "vitest";
import { FOCUS_SYSTEMS, recommendFocus } from "../focus";

const base = { title: "درس", kind: "lecture", estimateMinutes: 45, subjectName: "عربي", missedStreak: 0, capMinutes: 150 };

describe("focus", () => {
  it("offers the systems he named, without eat-the-frog", () => {
    const ids = FOCUS_SYSTEMS.map((s) => s.id);
    expect(ids).toContain("pomodoro");
    expect(ids).toContain("flowtime");
    expect(ids).toContain("two_minutes");
    expect(ids.join(",")).not.toContain("frog");
  });

  it("sends a two-minute item to the two-minute rule, not to a session", () => {
    const rec = recommendFocus({ ...base, estimateMinutes: 2 });
    expect(rec.system.id).toBe("two_minutes");
    expect(rec.whyAr).toContain("دقيقتين");
  });

  it("starts small after two missed days", () => {
    const rec = recommendFocus({ ...base, missedStreak: 2 });
    expect(rec.system.id).toBe("pomodoro");
    expect(rec.whyAr).toContain("آخر يومين");
  });

  it("gives a long lecture a 52 minute block", () => {
    const rec = recommendFocus({ ...base, kind: "lecture", estimateMinutes: 60 });
    expect(rec.system.id).toBe("fifty_two");
  });

  it("says what to do in the break and what not to do", () => {
    const rec = recommendFocus(base);
    expect(rec.breakAr).toContain("الراحة");
    expect(rec.breakAr).toContain("مت");
  });
});

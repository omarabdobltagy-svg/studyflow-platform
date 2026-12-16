import { describe, expect, it } from "vitest";
import {
  SIE_CANONICAL_BRANCHES,
  SIE_CHECKPOINT_CHOICES,
  canonicalBranchTitle,
  getSubjectsAwaitingSource,
  LESSON_SOURCE_TAGS,
  subjectBranchCount,
} from "./sie-catalog";

describe("canonical curriculum branches", () => {
  it("gives Arabic exactly four branches and drops reading as a branch", () => {
    const arabic = SIE_CANONICAL_BRANCHES.ARB_G2_BAC;
    expect(arabic).toEqual(["نحو", "بلاغة", "نصوص", "تعبير"]);
    expect(arabic).not.toContain("القراءة");
    const readingLessons = SIE_CHECKPOINT_CHOICES.ARB_G2_BAC.filter(l => l.branchId === "ARB_READING");
    expect(readingLessons.length).toBeGreaterThan(0);
    for (const lesson of readingLessons) {
      expect(canonicalBranchTitle("ARB_G2_BAC", lesson)).toBe("نصوص");
    }
    for (const lesson of SIE_CHECKPOINT_CHOICES.ARB_G2_BAC) {
      expect(arabic).toContain(canonicalBranchTitle("ARB_G2_BAC", lesson));
    }
  });

  it("gives English exactly four branches", () => {
    expect(SIE_CANONICAL_BRANCHES.ENG1_G2_BAC).toEqual(["Vocabulary", "Grammar", "GRE", "Story"]);
  });

  it("keeps النعت and البدل as two separate lessons, never one merged node", () => {
    const arabic = SIE_CHECKPOINT_CHOICES.ARB_G2_BAC;
    const naat = arabic.filter(l => l.title === "النعت");
    const badal = arabic.filter(l => l.title === "البدل");
    expect(naat).toHaveLength(1);
    expect(badal).toHaveLength(1);
    expect(naat[0].nodeId).not.toBe(badal[0].nodeId);
    expect(canonicalBranchTitle("ARB_G2_BAC", naat[0])).toBe("نحو");
    expect(canonicalBranchTitle("ARB_G2_BAC", badal[0])).toBe("نحو");
  });
});

describe("lesson source tags", () => {
  it("tags every lesson with exactly one of the four states", () => {
    for (const lessons of Object.values(SIE_CHECKPOINT_CHOICES)) {
      for (const lesson of lessons) {
        expect(LESSON_SOURCE_TAGS).toContain(lesson.sourceTag);
      }
    }
  });

  it("never guesses: a lesson with no source field is tagged unavailable", () => {
    const untagged = SIE_CHECKPOINT_CHOICES.ENG1_G2_BAC.filter(l => !l.sourceLabel);
    expect(untagged.length).toBeGreaterThan(0);
    for (const lesson of untagged) expect(lesson.sourceTag).toBe("المصدر غير متاح");
  });
});

describe("subjects awaiting a source", () => {
  it("lists exactly the subjects the catalog has no index for", () => {
    const awaiting = getSubjectsAwaitingSource();
    expect(awaiting.length).toBeGreaterThan(0);
    for (const subject of awaiting) {
      expect(SIE_CHECKPOINT_CHOICES[subject.subjectId]?.length ?? 0).toBe(0);
    }
    for (const [subjectId, lessons] of Object.entries(SIE_CHECKPOINT_CHOICES)) {
      if (lessons.length > 0) {
        expect(awaiting.some(a => a.subjectId === subjectId)).toBe(false);
      }
    }
  });
});

describe("subject card branch count", () => {
  it("prints the canonical count for Arabic, English and History", () => {
    expect(subjectBranchCount("ARB_G2_BAC")).toBe(SIE_CANONICAL_BRANCHES.ARB_G2_BAC.length);
    expect(subjectBranchCount("ARB_G2_BAC")).toBe(4);
    expect(subjectBranchCount("ENG1_G2_BAC")).toBe(SIE_CANONICAL_BRANCHES.ENG1_G2_BAC.length);
    expect(subjectBranchCount("ENG1_G2_BAC")).toBe(4);
    expect(subjectBranchCount("HIS_G2_BAC")).toBe(SIE_CANONICAL_BRANCHES.HIS_G2_BAC.length);
    expect(subjectBranchCount("HIS_G2_BAC")).toBe(1);
  });

  it("prints zero for a subject still awaiting a source", () => {
    for (const subject of getSubjectsAwaitingSource()) {
      expect(subjectBranchCount(subject.subjectId)).toBe(0);
    }
  });

  it("never reports more branches than the canonical list for an indexed subject", () => {
    for (const [subjectId, lessons] of Object.entries(SIE_CHECKPOINT_CHOICES)) {
      if (lessons.length === 0) continue;
      expect(subjectBranchCount(subjectId)).toBeLessThanOrEqual(SIE_CANONICAL_BRANCHES[subjectId].length);
    }
  });
});

import { describe, expect, it } from "vitest";
import { CATALOG_LESSONS, CATALOG_SUBJECTS } from "../catalog";

/**
 * A lesson you cannot open is a lesson he cannot study. Every id in the catalog
 * has to be unique, and every subject has to be reachable lesson by lesson.
 */
describe("catalog ids", () => {
  it("are unique across the whole catalog", () => {
    const ids = CATALOG_LESSONS.map((l) => l.id);
    const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect([...new Set(duplicates)]).toEqual([]);
  });

  it("account for every lesson row the books carry", () => {
    const bySubject = new Map<string, number>();
    for (const lesson of CATALOG_LESSONS) {
      bySubject.set(lesson.subjectId, (bySubject.get(lesson.subjectId) ?? 0) + 1);
    }
    for (const subject of CATALOG_SUBJECTS) {
      expect(bySubject.get(subject.id) ?? 0).toBeGreaterThan(0);
    }
  });
});

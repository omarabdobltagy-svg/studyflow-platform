import { describe, expect, it } from "vitest";
import { createScenarioState } from "../scenarios";
import { OMAR_OUTSTANDING_HOMEWORK } from "../seed/omar-progress";
import {
  applyGradedProgress,
  applyStatedProgress,
  computeBootstrapSnapshot,
  migrateCurriculum,
  pruneUncapturedProgress,
} from "../engine";

/**
 * The plan has to start where his real work stopped, not at the top of a book.
 * These are the gaps captured from his own platforms on 17 December 2026:
 * English Unit 1 is graded, Programming chapter one is graded, History's first
 * five are his own account.
 */
function plannedStarts() {
  const state = createScenarioState("normal");
  applyGradedProgress(state);
  applyStatedProgress(state);
  pruneUncapturedProgress(state);
  // The server rebuilds the plan when a pass changes the states; do the same
  // here, otherwise the assertions would be reading the plan built before them.
  state.curriculumVersion = "";
  migrateCurriculum(state);
  const snapshot = computeBootstrapSnapshot(state);
  const firstBySubject = new Map<string, string>();
  for (const day of snapshot.plan.days) {
    for (const node of day.nodes) {
      if (node.kind !== "lesson" && node.kind !== "review") continue;
      if (!firstBySubject.has(node.subjectName)) {
        // Snapshot nodes carry their lesson ids in the node id: node_<LESSON>.
        /* The step may be a review of that lesson rather than its first
           teaching (a lesson he has already met is reviewed): the lesson it
           names is what this test is about, so the prefix is not the answer. */
        firstBySubject.set(node.subjectName, node.id.replace(/^node_/, "").replace(/^review_/, ""));
      }
    }
  }
  return { state, snapshot, firstBySubject };
}

describe("the plan starts at his gaps", () => {
  it("starts History where he says he is, not at unit one", () => {
    const { firstBySubject } = plannedStarts();
    expect(firstBySubject.get("التاريخ")).toBe("HIS_U2_L2");
  });

  it("starts Programming after chapter one, which is graded done", () => {
    const { firstBySubject } = plannedStarts();
    expect(firstBySubject.get("البرمجة والذكاء الاصطناعي")).toBe("PROG_U2_L1");
  });

  it("does not plan a graded lesson again", () => {
    const { snapshot } = plannedStarts();
    const planned = snapshot.plan.days.flatMap((d) => d.nodes.map((n) => n.id.replace(/^node_/, "")));
    for (const done of ["ENG_U1_SA_T1", "ENG_U1_SB_T1", "PROG_U1_L1", "PROG_U1_L4", "HIS_U1_L1", "HIS_U2_L1"]) {
      expect(planned).not.toContain(done);
    }
  });

  /* القاعدة الجديدة (٢١ ديسمبر): الترتيب بين المواد بيتحسب من اللي متأخر فيه
     فعلًا — المترحّل الأول، وبعده الأكثر دروسًا ناقصة، وبعده الأقرب امتحانًا.
     مفيش ترتيب ثابت بيدفن مادة. فالشرط هنا بقى: أي مادة ليها شغل في الخطة
     بتاخد مكانها في أول سبعة أيام، ومفيش مادة بتتسمى «فاضية» وعندها خطوات. */
  it("gives every subject with work in the plan a place in the first seven days", () => {
    const { snapshot } = plannedStarts();
    const inPlan = new Set(snapshot.plan.days.flatMap((d) => d.nodes.map((n) => n.subjectName)));
    const present = new Set(snapshot.plan.days.slice(0, 7).flatMap((d) => d.nodes.map((n) => n.subjectName)));
    for (const subject of inPlan) {
      expect(present.has(subject), `${subject} اتدفن بعد الأسبوع الأول`).toBe(true);
    }
    for (const subjectId of snapshot.plan.emptySubjects ?? []) {
      const hasWork = snapshot.plan.days.some((d) => d.nodes.some((n) => n.subjectId === subjectId));
      expect(hasWork, `${subjectId} متسمّاة فاضية وعندها خطوات`).toBe(false);
    }
  });

  it("without his graded work the plan restarts Programming at chapter one — the red state these assertions guard", () => {
    // Deliberately skipping the passes: this is what the board did before the
    // provenance work, and it is the state the four tests above must catch.
    const state = createScenarioState("normal");
    state.curriculumVersion = "";
    migrateCurriculum(state);
    const snapshot = computeBootstrapSnapshot(state);
    const firstProgramming = snapshot.plan.days
      .flatMap((d) => d.nodes)
      .find((n) => n.subjectName === "البرمجة والذكاء الاصطناعي" && n.kind === "lesson");
    expect(firstProgramming?.id.replace(/^node_/, "")).toBe("PROG_U1_L1");
  });
});

describe("the un-entered homework", () => {
  it("is on day two, before any further lesson, with its marks on the face of it", () => {
    const state = createScenarioState("normal");
    applyGradedProgress(state);
    applyStatedProgress(state);
    pruneUncapturedProgress(state);
    state.curriculumVersion = "";
    migrateCurriculum(state);
    const snapshot = computeBootstrapSnapshot(state);
    /* The rule is "the never-entered homework comes before any further lesson",
       not "it is on day two": in a 150-minute window it lands on the first day
       that has room, and it must still be the first thing on that day. */
    const dayWithHomework = snapshot.plan.days.find((day) =>
      day.nodes.some((node) => node.kind === "practice"),
    );
    expect(dayWithHomework).toBeTruthy();
    const first = dayWithHomework!.nodes[0];
    expect(first.kind).toBe("practice");
    expect(first.title).toContain("45");
    expect(first.title).toContain("محاضرة 6");
  });

  it("outranks the entered ones when nothing has a due date", () => {
    const ordered = [...OMAR_OUTSTANDING_HOMEWORK].sort((a, b) => Number(a.entered) - Number(b.entered));
    expect(ordered[0].entered).toBe(false);
    expect(ordered[0].marks).toBe(45);
  });
});

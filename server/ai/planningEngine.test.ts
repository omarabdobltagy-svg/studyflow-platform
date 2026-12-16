import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  invokeLLM: vi.fn(),
  invokeNvidiaLLM: vi.fn(),
  getStudentProfile: vi.fn(),
  saveAiPlan: vi.fn(),
}));

vi.mock("../_core/llm", () => ({
  invokeLLM: mocks.invokeLLM,
  invokeNvidiaLLM: mocks.invokeNvidiaLLM,
}));

vi.mock("../db", () => ({
  getStudentProfile: mocks.getStudentProfile,
  listTasks: vi.fn(async () => []),
  saveAiPlan: mocks.saveAiPlan,
}));

vi.mock("../textbook-retrieval", () => ({
  formatTextbookEvidence: () => "",
  getCurriculumBranchPriorityGuidance: () => undefined,
  orderPlanStepsByCurriculumDependencies: <T>(plan: T) => plan,
  retrieveTextbookEvidence: () => ({ passages: [], coverageNotes: [] }),
}));

import { getSIECheckpointProgressBranches } from "../../shared/sie-catalog";
import { generatePersonalPlan } from "../planGenerator";
import {
  buildDeterministicAcademicPlan,
  validatePlanIntegrity,
} from "./planningEngine";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.saveAiPlan.mockResolvedValue(undefined);
  mocks.getStudentProfile.mockResolvedValue(null);
});

describe("deterministic academic planning engine (zero-cost local)", () => {
  it("builds a valid task-based plan with minutes=0 by default and zero external API keys", () => {
    const profile = {
      studentName: "أحمد",
      educationSystem: "baccalaureate",
      gradeYear: "2",
      track: "general",
      subjectIds: ["ARB_G2_BAC", "HIS_G2_BAC"],
      teacherSelections: {},
      backlog: {},
      obstacle: "",
      selection: {
        learningCourseProgress: {
          ARB_G2_BAC: {
            branches: {
              ARB_NAHW: {
                lastCompletedLessonId: "ARB_U1_N3",
                teacherTeachingFrontierId: "ARB_U3_N1_NAAT",
                lessonStateModelVersion: 1,
                lessonStates: {
                  ARB_U1_N3: { state: "studied", source: "student_self_report" },
                  ARB_U2_N3: { state: "not_watched", source: "student_self_report" },
                  ARB_U3_N1_NAAT: { state: "not_watched", source: "student_self_report" },
                },
              },
            },
          },
          HIS_G2_BAC: {
            branches: {
              "HIS_G2_BAC:FULL": {
                lastCompletedLessonId: "HIS_U1_L1",
                teacherTeachingFrontierId: "HIS_U1_L3",
                lessonStateModelVersion: 1,
                lessonStates: {
                  HIS_U1_L1: { state: "studied", source: "student_self_report" },
                  HIS_U1_L2: { state: "not_watched", source: "student_self_report" },
                },
              },
            },
          },
        },
      },
    };

    const plan = buildDeterministicAcademicPlan({
      profile,
      planningMode: "smart",
      scope: "daily",
      pace: "balanced",
      horizonDays: 7,
      startDate: "2026-12-08",
    });

    expect(plan.steps.length).toBeGreaterThanOrEqual(2);
    expect(plan.steps.every(step => step.minutes === 0)).toBe(true);
    expect(plan.summary).toContain("محرك التخطيط الأكاديمي الحتمي المحلي");
    expect(plan.executionStrategy?.phases?.length).toBe(5);

    const nodeIds = plan.steps.flatMap(step => step.curriculumNodeIds);
    expect(nodeIds).not.toContain("ARB_U1_N3");
    expect(nodeIds).not.toContain("HIS_U1_L1");
    expect(nodeIds).toContain("ARB_U2_N3");
    expect(nodeIds).toContain("HIS_U1_L2");

    const integrity = validatePlanIntegrity(plan, {
      subjectIds: ["ARB_G2_BAC", "HIS_G2_BAC"],
      completedNodeIds: ["ARB_U1_N3", "HIS_U1_L1"],
      completedChoices: [
        { nodeId: "ARB_U1_N3", title: "الأسماء الخمسة" },
        { nodeId: "HIS_U1_L1", title: "الحضارة المصرية القديمة" },
      ],
    });
    expect(integrity).toEqual({ valid: true, violations: [] });
  });

  it("never reschedules lessons marked completed or confirmed_mastery in 7-state records", () => {
    const nahwChoices = getSIECheckpointProgressBranches("ARB_G2_BAC")
      .find(b => b.branchId === "ARB_NAHW")!.choices;
    const completedNode = nahwChoices[0].nodeId;
    const masteredNode = nahwChoices[1].nodeId;
    const nextNode = nahwChoices[2].nodeId;

    const plan = buildDeterministicAcademicPlan({
      profile: {
        subjectIds: ["ARB_G2_BAC"],
        selection: {
          learningCourseProgress: {
            ARB_G2_BAC: {
              branches: {
                ARB_NAHW: {
                  lastCompletedLessonId: masteredNode,
                  teacherTeachingFrontierId: nahwChoices[4]?.nodeId ?? nextNode,
                  lessonStateModelVersion: 1,
                },
              },
            },
          },
        },
      },
      lessonProgressRecords: [
        {
          subjectId: "ARB_G2_BAC",
          branchId: "ARB_NAHW",
          nodeId: completedNode,
          state: "completed",
        },
        {
          subjectId: "ARB_G2_BAC",
          branchId: "ARB_NAHW",
          nodeId: masteredNode,
          state: "confirmed_mastery",
          masteryConfirmed: true,
        },
        {
          subjectId: "ARB_G2_BAC",
          branchId: "ARB_NAHW",
          nodeId: nextNode,
          state: "not_started",
        },
      ],
      startDate: "2026-12-08",
    });

    const plannedNodeIds = plan.steps.flatMap(step => step.curriculumNodeIds);
    expect(plannedNodeIds).not.toContain(completedNode);
    expect(plannedNodeIds).not.toContain(masteredNode);
    expect(plannedNodeIds).toContain(nextNode);
  });

  it("links existing open tasks without creating duplicate tasks or duplicate curriculum nodes", () => {
    const plan = buildDeterministicAcademicPlan({
      profile: {
        subjectIds: ["ARB_G2_BAC"],
        selection: {
          learningCourseProgress: {
            ARB_G2_BAC: {
              branches: {
                ARB_NAHW: {
                  lastCompletedLessonId: "ARB_U1_N3",
                  teacherTeachingFrontierId: "ARB_U3_N1_NAAT",
                  lessonStateModelVersion: 1,
                  lessonStates: {
                    ARB_U1_N3: { state: "studied" },
                    ARB_U2_N3: { state: "not_watched" },
                  },
                },
              },
            },
          },
        },
      },
      existingCurriculumTasks: [
        {
          taskId: 42,
          taskTitle: "متابعة درس الممنوع من الصرف وعلل منعه",
          status: "todo",
          subjectId: "ARB_G2_BAC",
          branchId: "ARB_NAHW",
          branchTitle: "النحو",
          nodeId: "ARB_U2_N3",
          title: "الممنوع من الصرف وعلل منعه",
          confidence: "exact",
          dueAt: "2026-12-09T12:00:00.000Z",
        },
      ],
      existingTasks: [
        {
          id: 42,
          title: "متابعة درس الممنوع من الصرف وعلل منعه",
          status: "todo",
          priority: "high",
          dueAt: "2026-12-09T12:00:00.000Z",
        },
        {
          id: 99,
          title: "تسليم كشكول التاريخ للمراجعة",
          status: "todo",
          priority: "medium",
          dueAt: "2026-12-10T12:00:00.000Z",
        },
      ],
      startDate: "2026-12-08",
    });

    const task42Steps = plan.steps.filter(step => step.existingTask?.id === 42);
    expect(task42Steps).toHaveLength(1);
    expect(task42Steps[0].curriculumNodeIds).toContain("ARB_U2_N3");
    expect(plan.steps.filter(step => step.existingTask?.id === 99)).toHaveLength(1);
  });

  it("inserts explicit pre-lecture homework & exam gates BEFORE the gated lesson", () => {
    const plan = buildDeterministicAcademicPlan({
      profile: {
        subjectIds: ["ARB_G2_BAC"],
        selection: {
          learningCourseProgress: {
            ARB_G2_BAC: {
              branches: {
                ARB_NAHW: {
                  lastCompletedLessonId: "ARB_U1_N3",
                  teacherTeachingFrontierId: "ARB_U3_N1_NAAT",
                  lessonStateModelVersion: 1,
                  lessonStates: {
                    ARB_U1_N3: { state: "studied" },
                    ARB_U2_N3: { state: "not_watched" },
                  },
                },
              },
            },
          },
        },
      },
      teacherFactsBySubject: {
        ARB_G2_BAC: {
          homeworkPolicy: "yes",
          homeworkRequiredBeforeNextLecture: "yes",
          preLectureExamRequired: "yes",
        },
      },
      lessonProgressRecords: [
        {
          subjectId: "ARB_G2_BAC",
          branchId: "ARB_NAHW",
          nodeId: "ARB_U2_N3",
          state: "awaiting_homework",
          homeworkCompleted: false,
          examPassed: false,
        },
      ],
      startDate: "2026-12-08",
    });

    const lessonIdx = plan.steps.findIndex(step => step.curriculumNodeIds.includes("ARB_U2_N3"));
    const hwGateIdx = plan.steps.findIndex(
      step => step.category.includes("متطلب ما قبل المحاضرة") && step.title.includes("واجب"),
    );
    const examGateIdx = plan.steps.findIndex(
      step => step.category.includes("متطلب ما قبل المحاضرة") && step.title.includes("امتحان"),
    );

    expect(lessonIdx).toBeGreaterThan(0);
    expect(hwGateIdx).toBeGreaterThanOrEqual(0);
    expect(examGateIdx).toBeGreaterThanOrEqual(0);
    expect(hwGateIdx).toBeLessThan(lessonIdx);
    expect(examGateIdx).toBeLessThan(lessonIdx);

    const integrity = validatePlanIntegrity(plan, {
      subjects: [
        {
          subjectId: "ARB_G2_BAC",
          nameAr: "اللغة العربية",
          homeworkRequiredBeforeNextLecture: "yes",
          preLectureExamRequired: "yes",
          branches: [
            {
              branchId: "ARB_NAHW",
              branchTitle: "النحو",
              lessons: [
                {
                  nodeId: "ARB_U1_N3",
                  title: "تطبيق على الأسماء الخمسة",
                  canonicalState: "completed",
                },
                {
                  nodeId: "ARB_U2_N3",
                  title: "الممنوع من الصرف وعلل منعه",
                  canonicalState: "awaiting_homework",
                  awaitingHomework: true,
                  homeworkCompleted: false,
                },
              ],
            },
          ],
        },
      ],
    });
    expect(integrity).toEqual({ valid: true, violations: [] });
  });

  it("orders prerequisite curriculum lessons before dependent lessons", () => {
    const progBranch = getSIECheckpointProgressBranches("PROG_AI_G2_BAC")[0];
    const plan = buildDeterministicAcademicPlan({
      profile: {
        subjectIds: ["PROG_AI_G2_BAC"],
        selection: {
          learningCourseProgress: {
            PROG_AI_G2_BAC: {
              branches: {
                [progBranch.branchId]: {
                  lastCompletedLessonId: "PROG_1_1",
                  teacherTeachingFrontierId: "PROG_1_4",
                  lessonStateModelVersion: 1,
                  lessonStates: {
                    PROG_1_1: { state: "studied" },
                    PROG_1_2: { state: "not_watched" },
                    PROG_1_3: { state: "not_watched" },
                  },
                },
              },
            },
          },
        },
      },
      startDate: "2026-12-08",
    });

    const p2Idx = plan.steps.findIndex(s => s.curriculumNodeIds.includes("PROG_1_2"));
    const p3Idx = plan.steps.findIndex(s => s.curriculumNodeIds.includes("PROG_1_3"));
    expect(p2Idx).toBeGreaterThanOrEqual(0);
    expect(p3Idx).toBeGreaterThan(p2Idx);
  });

  it("detects violations in validatePlanIntegrity for assessments, duplicates, completed nodes, and missing gates", () => {
    const badPlan = {
      title: "خطة غير صالحة",
      summary: "خطة اختبارية للتحقق من اكتشاف المخالفات.",
      durationLabel: "يومان",
      steps: [
        {
          day: "اليوم 1",
          title: "اختبار ذاتي",
          detail: "حل اختبار قصير لقياس المستوى.",
          minutes: 30,
          category: "اختبار",
          curriculumNodeIds: ["ARB_U2_N3"],
          existingTask: { id: 5, title: "مهمة", status: "todo" as const, confidence: "exact" as const },
          priority: "high" as const,
          difficulty: "unknown" as const,
          lessonSize: "unknown" as const,
          difficultyBasis: "unknown" as const,
          difficultyConfidence: "low" as const,
          sourcePages: [],
        },
        {
          day: "اليوم 1",
          title: "اختبار ذاتي",
          detail: "حل اختبار قصير مكرر.",
          minutes: 30,
          category: "اختبار",
          curriculumNodeIds: ["ARB_U1_N3"],
          existingTask: { id: 5, title: "مهمة", status: "todo" as const, confidence: "exact" as const },
          priority: "high" as const,
          difficulty: "unknown" as const,
          lessonSize: "unknown" as const,
          difficultyBasis: "unknown" as const,
          difficultyConfidence: "low" as const,
          sourcePages: [],
        },
      ],
      habits: [],
    };

    const result = validatePlanIntegrity(badPlan, {
      subjects: [
        {
          subjectId: "ARB_G2_BAC",
          homeworkRequiredBeforeNextLecture: "yes",
          branches: [
            {
              branchId: "ARB_NAHW",
              branchTitle: "النحو",
              lessons: [
                { nodeId: "ARB_U1_N3", title: "تطبيق على الأسماء الخمسة", canonicalState: "completed" },
                { nodeId: "ARB_U2_N3", title: "الممنوع من الصرف وعلل منعه", canonicalState: "awaiting_homework" },
              ],
            },
          ],
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.violations.length).toBeGreaterThanOrEqual(4);
    expect(result.violations.some(v => v.includes("اختبار"))).toBe(true);
    expect(result.violations.some(v => v.includes("تكرار المهمة"))).toBe(true);
    expect(result.violations.some(v => v.includes("مكتمل"))).toBe(true);
    expect(result.violations.some(v => v.includes("متطلب ما قبل المحاضرة"))).toBe(true);
  });
});

describe("generatePersonalPlan zero-cost fallback hook", () => {
  it("falls back to buildDeterministicAcademicPlan when allowZeroCostFallback=true and both API keys are unconfigured", async () => {
    mocks.invokeLLM.mockRejectedValue(new Error("AI_API_KEY is not configured"));
    mocks.invokeNvidiaLLM.mockRejectedValue(new Error("NVIDIA_API_KEY is not configured"));

    mocks.getStudentProfile.mockResolvedValue({
      userId: 7,
      studentName: "أحمد",
      educationSystem: "baccalaureate",
      gradeYear: "2",
      track: "general",
      subjects: ["ARB_G2_BAC"],
      subjectIds: ["ARB_G2_BAC"],
      teacherSelections: {},
      backlog: {},
      obstacle: "",
      selection: {
        learningCourseProgress: {
          ARB_G2_BAC: {
            branches: {
              ARB_NAHW: {
                lastCompletedLessonId: "ARB_U1_N3",
                teacherTeachingFrontierId: "ARB_U3_N1_NAAT",
                lessonStateModelVersion: 1,
                lessonStates: {
                  ARB_U1_N3: { state: "studied" },
                  ARB_U2_N3: { state: "not_watched" },
                },
              },
            },
          },
        },
      },
    });

    const plan = await generatePersonalPlan(
      7,
      "رتب لي خطة للأيام القادمة",
      true,
      {
        dailyMinutes: 120,
        allowZeroCostFallback: true,
        startDate: "2026-12-08",
      },
    );

    expect(mocks.invokeLLM).toHaveBeenCalledOnce();
    expect(mocks.invokeNvidiaLLM).toHaveBeenCalledOnce();
    expect(mocks.saveAiPlan).toHaveBeenCalledOnce();
    expect(plan.steps.length).toBeGreaterThanOrEqual(1);
    expect(plan.steps.some(s => s.curriculumNodeIds.includes("ARB_U2_N3"))).toBe(true);
    expect(plan.steps.some(s => s.curriculumNodeIds.includes("ARB_U1_N3"))).toBe(false);
    expect(plan.quality).toBeDefined();
    expect(plan.summary).toContain("محرك التخطيط الأكاديمي الحتمي المحلي");
  });

  it("still throws when allowZeroCostFallback is false (default) and keys are unconfigured", async () => {
    mocks.invokeLLM.mockRejectedValue(new Error("AI_API_KEY is not configured"));
    mocks.invokeNvidiaLLM.mockRejectedValue(new Error("NVIDIA_API_KEY is not configured"));

    await expect(
      generatePersonalPlan(7, "خطة المراجعة", false, { dailyMinutes: 120 }),
    ).rejects.toThrow("مفتاح NVIDIA الاحتياطي غير مهيأ");

    expect(mocks.saveAiPlan).not.toHaveBeenCalled();
  });
});

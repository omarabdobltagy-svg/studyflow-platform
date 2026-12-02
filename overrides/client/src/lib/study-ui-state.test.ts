import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeStudySearch, shouldForceLessonViewForProgressGuide } from "./study-ui-state";
import { buildExecutionWaypoints } from "./home-study-map";

describe("Study page progress guide state", () => {
  const base = {
    setupCoachmarkVersion: 1,
    progressPickerGuideCompletedAt: null,
    progressGuideDismissed: false,
    hasVisibleBranches: true,
    studyViewMode: "units" as const,
  };

  it("opens lesson view for first-run guidance", () => {
    expect(shouldForceLessonViewForProgressGuide(base)).toBe(true);
  });

  it("does not trap the student in lessons after choosing remind me later", () => {
    expect(shouldForceLessonViewForProgressGuide({ ...base, progressGuideDismissed: true })).toBe(false);
  });

  it("does not reopen after guide completion", () => {
    expect(shouldForceLessonViewForProgressGuide({ ...base, progressPickerGuideCompletedAt: "2026-11-28T12:00:00.000Z" })).toBe(false);
  });

  it("does not force lessons if a curriculum branch is unavailable", () => {
    expect(shouldForceLessonViewForProgressGuide({ ...base, hasVisibleBranches: false })).toBe(false);
  });
});

describe("Study page Arabic search", () => {
  it("normalizes Arabic variants, diacritics and repeated whitespace", () => {
    expect(normalizeStudySearch("  أَحْمَد   وَفَاطِمَة  ")).toBe("احمد وفاطمه");
  });

  it("keeps English lesson identifiers searchable", () => {
    expect(normalizeStudySearch("Lesson   03 Vocabulary")).toBe("lesson 03 vocabulary");
  });
});

describe("Study page UI regression contract", () => {
  it("keeps active custom Study controls represented in the Liquid Glass stylesheet", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");
    const glassStyles = readFileSync(resolve(directory, "../liquid-glass.css"), "utf8");
    const studyStyles = readFileSync(resolve(directory, "../experience-refinement.css"), "utf8");
    const glassSelectors = [
      "sf-study-hero",
      "sf-study-subject-selector",
      "sf-study-subject-option",
      "sf-study-curriculum-card",
      "sf-study-progress-card",
      "sf-study-view-tabs",
      "sf-study-view-count",
      "sf-study-unit-count",
      "sf-progress-position-pickers",
      "sf-lesson-state-panel",
      "sf-lesson-frontier-badge",
    ];
    const studySelectors = [
      "sf-english-unit-toggle",
      "sf-english-unit-map",
      "sf-english-unit-lessons",
      "sf-english-skill-group",
      "sf-english-lesson-copy",
      "sf-english-lesson-sequence",
      "sf-english-lesson-name",
      "sf-english-section-tag",
      "sf-study-progress-ring-shell",
      "sf-study-progress-ring-value",
    ];

    expect(studyPage).toContain('data-testid="study-page"');
    expect(studyPage).toContain('data-testid="study-overview"');
    expect(studyPage).toContain("aria-expanded={englishUnitExpanded}");
    expect(studyPage).toContain("function normalizeFrontierSearch");
    expect(studyPage).toContain('data-testid={testId ? testId + "-option-"');
    expect(studyPage).not.toContain('data-testid={testId ? testId + "-select"');
    for (const selector of glassSelectors) {
      expect(studyPage).toContain(selector);
      expect(glassStyles).toContain("." + selector);
    }
    for (const selector of studySelectors) {
      expect(studyPage).toContain(selector);
      expect(studyStyles).toContain("." + selector);
    }
  });

  it("uses scoped mobile layout and motion-safe interactions", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const glassStyles = readFileSync(resolve(directory, "../liquid-glass.css"), "utf8");
    const studyStyles = readFileSync(resolve(directory, "../experience-refinement.css"), "utf8");
    expect(glassStyles).toContain(".sf-study-hero");
    expect(glassStyles).toContain("@media (max-width:640px)");
    expect(glassStyles).toContain("sf-black-smoke-drift");
    expect(glassStyles).toContain("@media (prefers-reduced-motion:reduce)");
    expect(studyStyles).toContain(".sf-study-progress-ring-shell");
    expect(studyStyles).toContain("aspect-ratio:1/1");
    expect(studyStyles).toContain("transition:stroke-dashoffset");
    expect(studyStyles).toContain(".sf-english-unit-skill-columns");
  });
});

describe("SIE home execution map regression contract", () => {
  it("renders every step from the live daily plan instead of truncating after six", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const homePage = readFileSync(resolve(directory, "../pages/Home.tsx"), "utf8");
    const mapComponent = readFileSync(resolve(directory, "../components/HomeStudyMap3D.tsx"), "utf8");

    expect(homePage).toContain("const homeStudySteps = plan?.steps ?? []");
    expect(homePage).toContain("homeStudySteps.map((step: any, index: number)");
    expect(homePage).not.toContain("homeStudySteps.slice(0, 6)");
    expect(mapComponent).toContain('useState<"map" | "route">("map")');
    expect(mapComponent).toContain("الخريطة ثلاثية الأبعاد");
    expect(mapComponent).toContain("قائمة المسار");
    expect(mapComponent).toContain('aria-pressed={viewMode === "map"}');
    expect(mapComponent).toContain('aria-pressed={selectedIndex === index}');
  });

  it("keeps the post-class follow-up available after dismissing its sheet", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const followup = readFileSync(resolve(directory, "../components/TeacherClassFollowup.tsx"), "utf8");

    expect(followup).toContain("const [sheetOpen, setSheetOpen] = useState(false)");
    expect(followup).toContain("setSheetOpen(true)");
    expect(followup).toContain("sf-class-followup-reopen");
    expect(followup).toContain("onOpenChange={open => setSheetOpen(open)}");
    expect(followup).not.toContain("onOpenChange={open => { if (!open && active && !busyKey) defer(); }}");
    expect(followup).toContain('submit("cancelled")');
  });

  it("keeps English lesson sequence, official unit labels, GRE and Story paths visible", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");

    expect(studyPage).toContain("Lesson {choice.courseSequenceNumber ?? choice.lessonNumber ?? choice.unitNumber ?? unit.unitNumber} · Vocabulary");
    expect(studyPage).toContain("Lesson {choice.courseSequenceNumber ?? choice.lessonNumber} · Grammar");
    expect(studyPage).toContain("sf-english-lesson-unit");
    expect(studyPage).toContain('choice.displayBranchId === "ENG_GRE" || choice.displayBranchId === "ENG_STORY"');
    expect(studyPage).toContain('"Checkpoint " + sequence + " · GRE"');
    expect(studyPage).toContain('"Chapter " + sequence + " · Story"');
  });

  it("recalculates plan quality for the latest draft and ignores stale scoring responses", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const plannerPage = readFileSync(resolve(directory, "../pages/Planner.tsx"), "utf8");

    expect(plannerPage).toContain("const requestVersion = ++qualityRequestVersion.current");
    expect(plannerPage).toContain("previewQuality.mutate({");
    expect(plannerPage).toContain("if (requestVersion !== qualityRequestVersion.current) return;");
    expect(plannerPage).toContain("setPlan(current => current ? { ...current, quality } : current)");
    expect(plannerPage).toContain("qualityUpdating={qualityUpdating}");
    expect(plannerPage).toContain("plan.quality.score.toLocaleString(\"ar-EG\")");
  });

  it("uses a single clamped percentage and exact SVG circumference for progress rings", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const plannerPage = readFileSync(resolve(directory, "../pages/Planner.tsx"), "utf8");
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");
    const ringStyles = readFileSync(resolve(directory, "../experience-refinement.css"), "utf8");

    expect(plannerPage).toContain("Math.max(0, Math.min(100");
    expect(plannerPage).toContain("const planRingCircumference = Math.PI * 100");
    expect(plannerPage).toContain("const ringCircumference = Math.PI * 100");
    expect(plannerPage).toContain("completedPercent === null ? \"—\"");
    expect(plannerPage).toContain("is-indeterminate");
    expect(studyPage).toContain("const studyProgressCircumference = Math.PI * 100");
    expect(studyPage).toContain("Math.max(0, Math.min(100");
    expect(ringStyles).toContain("314.1592653589793");
    expect(ringStyles).toContain("animation:none !important");
  });

  it("keeps the entry transition single-stage and styles recoverable plan-generation errors", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const layout = readFileSync(resolve(directory, "../components/DashboardLayout.tsx"), "utf8");
    const plannerPage = readFileSync(resolve(directory, "../pages/Planner.tsx"), "utf8");
    const experienceStyles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");

    expect(layout).not.toContain("StudyFlowAtmosphere");
    expect(layout).toContain("sf-page-loading");
    expect(plannerPage).toContain('className="sf-planner-ai-error"');
    expect(experienceStyles).toContain(".sf-planner-ai-error");
    expect(experienceStyles).toContain("sf-subject-card-enter");
    expect(experienceStyles).toContain(".sf-class-followup-reopen");
    expect(experienceStyles).toContain(".sf-study-page .sf-study-hero-visual");
    expect(experienceStyles).toContain(".sf-study-page .sf-study-progress-ring-shell");
  });

describe("StudyFlow 3D execution waypoint density", () => {
  const makeSteps = (count: number, dayFor: (index: number) => string) =>
    Array.from({ length: count }, (_, index) => ({
      id: "task-" + index,
      title: "مهمة " + (index + 1),
      status: (index === 3 ? "current" : index < 3 ? "completed" : "upcoming") as "completed" | "current" | "upcoming",
      dayLabel: dayFor(index),
    }));

  it("keeps every original task while limiting a dense single-day route to eight stations", () => {
    const steps = makeSteps(23, () => "الأحد");
    const groups = buildExecutionWaypoints(steps, 8);

    expect(groups).toHaveLength(8);
    expect(groups.every(group => group.count >= 2)).toBe(true);
    expect(groups.flatMap(group => group.steps.map(step => step.id))).toEqual(steps.map(step => step.id));
    expect(groups[0].startIndex).toBe(0);
    expect(groups[groups.length - 1].endIndex).toBe(22);
    expect(groups.some(group => group.status === "current")).toBe(true);
    for (let index = 1; index < groups.length; index += 1) {
      expect(groups[index].startIndex).toBe(groups[index - 1].endIndex + 1);
    }
  });

  it("groups a multi-day plan by its actual consecutive day labels", () => {
    const steps = makeSteps(15, index => "اليوم " + (Math.floor(index / 3) + 1));
    const groups = buildExecutionWaypoints(steps, 8);

    expect(groups).toHaveLength(5);
    expect(groups.map(group => group.count)).toEqual([3, 3, 3, 3, 3]);
    expect(groups.map(group => group.dayLabel)).toEqual(["اليوم 1", "اليوم 2", "اليوم 3", "اليوم 4", "اليوم 5"]);
  });

  it("keeps small routes one-to-one and never exceeds the waypoint cap", () => {
    const small = makeSteps(6, index => "اليوم " + (index + 1));
    expect(buildExecutionWaypoints(small, 8).map(group => group.steps[0].id)).toEqual(small.map(step => step.id));
    expect(buildExecutionWaypoints(makeSteps(40, index => "اليوم " + index), 8)).toHaveLength(8);
  });
});

describe("English lessons tab catalogue", () => {
  it("renders every official unit and the vocabulary, grammar, textbook, GRE and story tracks", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");
    const styles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");

    expect(studyPage).toContain('className="sf-english-catalog-panel');
    expect(studyPage).toContain("units.filter(unit => unit.isOfficialUnit).map(unit =>");
    expect(studyPage).toContain('choice.lessonType === "vocabulary"');
    expect(studyPage).toContain('choice.lessonType === "grammar"');
    expect(studyPage).toContain('choice.lessonType === "topic"');
    expect(studyPage).toContain('unitBranch.branchId === "ENG_GRE" || unitBranch.branchId === "ENG_STORY"');
    expect(studyPage).toContain('"Checkpoint " + sequence + " · GRE"');
    expect(studyPage).toContain('"Chapter " + sequence + " · Story"');
    expect(studyPage).toContain('data-testid={"english-catalog-lesson-" + choice.nodeId}');
    expect(studyPage).toContain("لا يعلّمه كمكتمل ولا يغيّر تقدمك المحفوظ");
    expect(styles).toContain(".sf-english-catalog-unit");
    expect(styles).toContain(".sf-english-catalog-row");
  });
});
});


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
      "sf-english-section-toggle",
      "sf-english-unit-sections",
      "sf-english-section-lessons",
      "sf-english-section-group",
      "sf-english-lesson-copy",
      "sf-english-lesson-sequence",
      "sf-english-lesson-name",
      "sf-english-section-tag",
      "sf-study-progress-ring-shell",
      "sf-study-progress-ring-value",
    ];

    expect(studyPage).toContain('data-testid="study-page"');
    expect(studyPage).toContain('data-testid="study-overview"');
    expect(studyPage).toContain("aria-expanded={sectionExpanded}");
    expect(studyPage).toContain("function normalizeFrontierSearch");
    expect(studyPage).toContain('data-testid={testId ? testId + "-option-"');
    expect(studyPage).not.toContain('data-testid={testId ? testId + "-select"');
    for (const selector of glassSelectors) {
      expect(studyPage).toContain(selector);
      expect(glassStyles).toContain("." + selector);
    }
    for (const selector of studySelectors) {
      expect(studyPage).toContain(selector);
      if (["sf-english-section-group", "sf-english-section-toggle", "sf-english-unit-sections", "sf-english-section-lessons"].includes(selector)) {
        const cinematicStyles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");
        expect(cinematicStyles).toContain("." + selector);
      } else {
        expect(studyStyles).toContain("." + selector);
      }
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

  it("keeps English Part 1 section sequence and textbook lesson titles visible", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");

    expect(studyPage).toContain('const sectionLabel = "Section " + sectionLetter');
    expect(studyPage).toContain('const sectionExpanded = expandedEnglishSectionIds.has(unitBranch.branchId)');
    expect(studyPage).toContain("const allEnglishSectionsExpanded = ENGLISH_PART_ONE_SECTION_IDS.every");
    expect(studyPage).toContain("createEnglishPartOneSectionSet()");
    expect(studyPage).toContain('className="sf-english-section-toggle"');
    expect(studyPage).toContain('className="sf-english-section-group"');
    expect(studyPage).toContain('<strong className="sf-english-lesson-sequence">Lesson {choice.lessonNumber}</strong>');
    expect(studyPage).toContain('<span className="sf-english-lesson-name">{choice.title}</span>');
    expect(studyPage).toContain('data-testid={"study-lesson-" + choice.nodeId}');
    expect(studyPage).toContain('data-testid={"study-toggle-english-section-" + unitBranch.branchId}');
    expect(studyPage).toContain('id={"study-english-section-lessons-" + unitBranch.branchId}');
    expect(studyPage).not.toContain("expandedEnglishUnitId");
    expect(studyPage).not.toContain("sf-english-supplemental-lessons");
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

    const app = readFileSync(resolve(directory, "../App.tsx"), "utf8");
    const routeSkeleton = readFileSync(resolve(directory, "../components/RouteContentSkeleton.tsx"), "utf8");
    const authHook = readFileSync(resolve(directory, "../_core/hooks/useAuth.ts"), "utf8");
    expect(layout).not.toContain("StudyFlowAtmosphere");
    expect(layout).toContain("sf-session-check-loading");
    expect(layout).toContain("PersistentDashboardPageContext");
    expect(layout).toContain('data-testid="studyflow-persistent-shell"');
    expect(layout).not.toContain("key={location}");
    expect(layout).not.toContain("autoAlpha: 0");
    expect(app).toContain("<PersistentDashboardLayout>");
    expect(app).toContain("<Suspense fallback={<RouteContentSkeleton />}>");
    expect(app).not.toContain("PageLoading");
    expect(app).not.toContain("sf-route-transition");
    expect(routeSkeleton).toContain('role="status"');
    expect(routeSkeleton).toContain('dir="rtl"');
    expect(routeSkeleton).toContain("motion-safe:animate-pulse");
    expect(authHook).toContain("loading: meQuery.isLoading && !lookupTimedOut");
    expect(plannerPage).toContain('className="sf-planner-ai-error"');
    expect(experienceStyles).toContain(".sf-planner-ai-error");
    expect(experienceStyles).toContain("sf-subject-card-enter");
    expect(experienceStyles).toContain(".sf-class-followup-reopen");
    expect(experienceStyles).toContain(".sf-study-page .sf-study-hero-visual");
    expect(experienceStyles).toContain(".sf-study-page .sf-study-progress-ring-shell");
  });
});

describe("StudyFlow finite map and daily task affordances", () => {
  const directory = dirname(fileURLToPath(import.meta.url));

  it("exposes a bounded map expansion control and finite lane geometry", () => {
    const map = readFileSync(resolve(directory, "../components/HomeStudyMap3D.tsx"), "utf8");
    const helper = readFileSync(resolve(directory, "./home-study-map.ts"), "utf8");
    const geometryTest = readFileSync(resolve(directory, "./home-study-map.test.ts"), "utf8");
    expect(map).toContain("عرض الخريطة كاملة");
    expect(map).toContain("getFiniteMapLaneOffset");
    expect(map).toContain('role={isExpanded ? "dialog" : undefined}');
    expect(helper).toContain("getFiniteMapLaneOffset");
    expect(geometryTest).toContain("large plans");
  });

  it("renders today's tasks from actual task data and preserves task deep links", () => {
    const planner = readFileSync(resolve(directory, "../pages/Planner.tsx"), "utf8");
    const tasks = readFileSync(resolve(directory, "../pages/Tasks.tsx"), "utf8");
    expect(planner).toContain("tasksQuery.data");
    expect(planner).toContain("todayAllTaskRows");
    expect(planner).toContain("مهام اليوم");
    expect(planner).toContain("/tasks?taskId=");
    expect(tasks).toContain('get("taskId")');
  });
});

describe("StudyFlow finite map and daily task affordances", () => {
  const directory = dirname(fileURLToPath(import.meta.url));

  it("exposes bounded map expansion and camera controls", () => {
    const map = readFileSync(resolve(directory, "../components/HomeStudyMap3D.tsx"), "utf8");
    const helper = readFileSync(resolve(directory, "./home-study-map.ts"), "utf8");
    const geometryTest = readFileSync(resolve(directory, "./home-study-map.test.ts"), "utf8");
    expect(map).toContain("عرض الخريطة كاملة");
    expect(map).toContain("setMapZoom");
    expect(map).toContain("resetMapView");
    expect(map).toContain("getFiniteMapLaneOffset");
    expect(helper).toContain("getFiniteMapLaneOffset");
    expect(geometryTest).toContain("large plans");
  });

  it("builds today's tasks from the task query and preserves task detail deep links", () => {
    const planner = readFileSync(resolve(directory, "../pages/Planner.tsx"), "utf8");
    const tasks = readFileSync(resolve(directory, "../pages/Tasks.tsx"), "utf8");
    expect(planner).toContain("tasksQuery.data");
    expect(planner).toContain("todayAllTaskRows");
    expect(planner).toContain("مهام اليوم");
    expect(planner).toContain("/tasks?taskId=");
    expect(tasks).toContain('get("taskId")');
  });

  it("uses the Part 1 printed page references and consolidation reviews", () => {
    const catalog = readFileSync(resolve(directory, "../../../shared/sie-catalog.ts"), "utf8");
    const study = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");
    expect(catalog).toContain('lessonNumber: "1.1", pageNumber: 15');
    expect(catalog).toContain('lessonNumber: "5.4", pageNumber: 162');
    expect(study).toContain("Consolidation Review A");
    expect(study).toContain("Consolidation Review B");
  });
});

describe("StudyFlow daily map keeps tasks individually selectable", () => {
  const makeSteps = (count: number, dayFor: (index: number) => string) =>
    Array.from({ length: count }, (_, index) => ({
      id: "task-" + index,
      title: "مهمة " + (index + 1),
      status: (index === 3 ? "current" : index < 3 ? "completed" : "upcoming") as "completed" | "current" | "upcoming",
      dayLabel: dayFor(index),
    }));

  it("keeps one map item for every task, even when a single day has many tasks", () => {
    const steps = makeSteps(43, () => "الأحد");
    const items = buildExecutionWaypoints(steps, 8);

    expect(items).toHaveLength(steps.length);
    expect(items.map(item => item.id)).toEqual(steps.map(step => step.id));
    expect(items.map(item => item.title)).toEqual(steps.map(step => step.title));
    expect(items.map(item => item.status)).toEqual(steps.map(step => step.status));
    expect(items.every(item => item.count === 1 && item.steps.length === 1 && item.startIndex === item.endIndex)).toBe(true);
    expect(items.map(item => item.steps[0])).toEqual(steps);
  });

  it("does not merge tasks from different days or replace them with numbered ranges", () => {
    const steps = makeSteps(18, index => "اليوم " + (Math.floor(index / 3) + 1));
    const items = buildExecutionWaypoints(steps);

    expect(items).toHaveLength(18);
    expect(items.map(item => item.dayLabel)).toEqual(steps.map(step => step.dayLabel));
    expect(items.every(item => item.title.startsWith("مهمة "))).toBe(true);
    expect(items.every(item => !/المهام\s+\d+\s*[–-]/.test(item.title))).toBe(true);
  });

  it("renders individually selectable task beacons on a 3D route with a clear start and semantic branches", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const component = readFileSync(resolve(directory, "../components/HomeStudyMap3D.tsx"), "utf8");
    const mapStyles = readFileSync(resolve(directory, "../components/home-study-map-3d.css"), "utf8");

    expect(component).toContain("const routeBranches = useMemo<RouteBranch[]>");
    expect(component).toContain("const routeStart = new THREE.Vector3");
    expect(component).toContain("const routeFinish = new THREE.Vector3");
    expect(component).toContain("branchLabelPositions");
    expect(component).toContain("drawRouteTube");
    expect(component).toContain('data-route-start');
    expect(component).toContain('data-route-finish');
    expect(component).toContain('data-route-branch-index={index}');
    expect(component).toContain('data-route-index={index}');
    expect(component).toContain('sceneWaypoints.map((waypoint, index) => (');
    expect(component).toContain('onClick={() => selectTask(index)}');
    expect(component).toContain('aria-pressed={selectedWaypointIndex === index}');
    expect(component).toContain('aria-label={"المهمة "');
    expect(component).toContain('key={selected.id}');
    expect(component).not.toContain("selectedCluster");
    expect(component).not.toContain("selectedClusterStart");
    expect(component).not.toContain("المهام 1–8");
    expect(mapStyles).toContain(".sf-home-map3d-branch-label");
    expect(mapStyles).toContain(".sf-home-map3d-start-marker");
    expect(mapStyles).toContain(".sf-home-map3d-node.is-current");
  });
});

describe("English lesson-first entry and mobile top-bar layout", () => {
  it("opens English on the textbook unit index and preserves explicit lesson deep links", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");

    expect(studyPage).toContain('initialStudyParams?.get("branch") ? "lessons" : "units"');
    expect(studyPage).toContain('data-testid="study-view-units"');
    expect(studyPage).toContain('id="sf-study-units-tab"');
    expect(studyPage).toContain('id="sf-study-units-panel"');
    expect(studyPage).toContain('setStudyViewMode("units")');
    expect(studyPage).not.toContain('if (subjectId === "ENG1_G2_BAC" && studyViewMode !== "lessons")');
  });

  it("constrains the phone header controls to the viewport width", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const styles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");
    expect(styles).toContain("Final phone header layout");
    expect(styles).toContain("grid-template-columns: minmax(0, 1fr) 38px 38px");
    expect(styles).toContain("max-width: 100%");
    expect(styles).toContain("env(safe-area-inset-left");
  });
});

describe("Daily 3D map stations keep readable task labels", () => {
  it("renders the real task title and state on each independently selectable station", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const mapComponent = readFileSync(resolve(directory, "../components/HomeStudyMap3D.tsx"), "utf8");
    const mapStyles = readFileSync(resolve(directory, "../components/home-study-map-3d.css"), "utf8");

    expect(mapComponent).toContain('className="sf-home-map3d-node-copy" aria-hidden="true"');
    expect(mapComponent).toContain("<b>{waypoint.title}</b>");
    expect(mapComponent).toContain("{statusLabel(waypoint)}");
    expect(mapStyles).toContain("width: clamp(116px,38vw,154px) !important;");
    expect(mapStyles).not.toContain("Override the legacy wide task-card button geometry");
    expect(mapStyles).not.toContain(".sf-home-map3d-node .sf-home-map3d-node-copy");
  });
});

describe("English deep-link selection remains synchronized", () => {
  it("restores the exact catalog lesson from a Home-map URL", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");

    expect(studyPage).toContain('initialStudyParams?.get("lesson")');
    expect(studyPage).toContain("initialEnglishLessonHydratedRef");
    expect(studyPage).toContain("branch.choices.some(choice => choice.nodeId === initialEnglishLessonId)");
    expect(studyPage).toContain("nodeId: targetChoice.nodeId");
    expect(studyPage).toContain("title: targetChoice.title");
    expect(studyPage).toContain('targetBranch.branchId === "ENG_VOCABULARY"');
    expect(studyPage).toContain('targetBranch.branchId === "ENG_GRAMMAR"');
    expect(studyPage).toContain('targetBranch.branchId === "ENG_GRE"');
    expect(studyPage).toContain('targetBranch.branchId === "ENG_STORY"');
  });

  it("clears an old lesson selection after navigating to a different branch", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");

    expect(studyPage).toContain("selectedEnglishLesson.branchId !== currentBranchId");
    expect(studyPage).toContain("selectedEnglishLesson?.branchId === currentBranchId");
  });
});

describe("English lessons use the shared study progress flow", () => {
  it("presents English Part 1 as five textbook units with Section A/B and lesson titles", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");
    expect(studyPage).toContain('initialStudyParams?.get("branch") ? "lessons" : "units"');
    expect(studyPage).toContain('/^ENG_U[1-5]_SEC_[AB]$/');
    expect(studyPage).toContain('unit.unitNumber <= 5');
    expect(studyPage).toContain('const unitSectionBranches = unit.branches');
    expect(studyPage).toContain('"Section " + sectionLetter');
    expect(studyPage).toContain('className="sf-english-section-group"');
    expect(studyPage).toContain('data-testid={"study-lesson-" + choice.nodeId}');
    expect(studyPage).toContain('subjectId !== "ENG1_G2_BAC" && branches.length > 1');
    expect(studyPage).not.toContain('Vocabulary {unitVocabularyLessons.length}');
    expect(studyPage).not.toContain("sf-english-supplemental-lessons");
    expect(studyPage).not.toContain('if (subjectId === "ENG1_G2_BAC" && studyViewMode !== "lessons")');
  });

  it("makes the chosen English lesson obvious in the common progress table", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");
    const styles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");

    expect(studyPage).toContain('aria-pressed={selectedEnglishLesson?.nodeId === choice.nodeId}');
    expect(studyPage).toContain('className="sf-english-lesson-open">{selectedEnglishLesson?.nodeId === choice.nodeId ? "محدد" : "اختيار الدرس"}');
    expect(studyPage).toContain("isEnglishSelection");
    expect(studyPage).toContain("is-english-selected");
    expect(studyPage).toContain("الدرس المختار");
    expect(studyPage).toContain("scrollIntoView");
    expect(styles).toContain('.sf-english-lesson-row[aria-pressed="true"]');
    expect(styles).toContain(".sf-english-lesson-selection");
    expect(styles).toContain(".sf-english-selected-badge");
  });
});

describe("StudyFlow navigation, tablet spacing and plan progress presentation", () => {
  it("keeps route loading inside the persistent shell and separates it from session bootstrap", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const layout = readFileSync(resolve(directory, "../components/DashboardLayout.tsx"), "utf8");
    const app = readFileSync(resolve(directory, "../App.tsx"), "utf8");
    const routeSkeleton = readFileSync(resolve(directory, "../components/RouteContentSkeleton.tsx"), "utf8");
    const authHook = readFileSync(resolve(directory, "../_core/hooks/useAuth.ts"), "utf8");

    expect(app).toContain("<PersistentDashboardLayout>");
    expect(app).toContain("<Suspense fallback={<RouteContentSkeleton />}>");
    expect(app).not.toContain("PageLoading");
    expect(app).not.toContain("sf-route-transition");
    expect(layout).toContain("sf-session-check-loading");
    expect(layout).toContain("PersistentDashboardPageContext");
    expect(layout).not.toContain("key={location}");
    expect(routeSkeleton).toContain('role="status"');
    expect(routeSkeleton).toContain('dir="rtl"');
    expect(routeSkeleton).toContain("motion-safe:animate-pulse");
    expect(authHook).toContain("loading: meQuery.isLoading && !lookupTimedOut");
  });

  it("reserves tablet gutters and raises text and border contrast in both themes", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const styles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");
    expect(styles).toContain("@media (min-width: 641px) and (max-width: 1100px)");
    expect(styles).toContain("padding-left: clamp(26px, 3.2vw, 38px)");
    expect(styles).toContain("--muted-foreground: #60564F");
    expect(styles).toContain("--muted-foreground: #D0C7BD");
    expect(styles).toContain("--border: #CDC1B7");
    expect(styles).toContain("--border: #5A4C44");
  });

  it("keeps plan-generation stages in two columns on tablets and one column on phones", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const styles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");

    const tabletRuleStart = styles.lastIndexOf("@media (max-width: 1050px) {");
    const tabletRuleEnd = styles.indexOf("@media (max-width: 760px) {", tabletRuleStart);
    const tabletRule = styles.slice(tabletRuleStart, tabletRuleEnd);

    expect(tabletRule).not.toContain(".sf-plan-loading-stages");
    const phoneRuleStart = styles.lastIndexOf("@media (max-width: 640px) {");
    const phoneRule = styles.slice(phoneRuleStart);
    expect(phoneRuleStart).toBeGreaterThan(-1);
    expect(phoneRule).toContain(".sf-plan-loading-stages");
    expect(phoneRule).toContain("grid-template-columns: minmax(0, 1fr) !important;");
    expect(styles).toContain("grid-template-columns:repeat(2,minmax(0,1fr)) !important;");
  });

  it("keeps study and plan progress indicators visually empty at exactly zero percent", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const studyPage = readFileSync(resolve(directory, "../pages/Study.tsx"), "utf8");
    const plannerPage = readFileSync(resolve(directory, "../pages/Planner.tsx"), "utf8");
    const styles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");
    expect(studyPage).toContain('currentStudyPercent === 0 ? " is-zero" : ""');
    expect(styles).toContain(".sf-study-hero-track.is-zero > i");
    expect(styles).toContain(".sf-study-progress-ring-value.is-zero");
    expect(plannerPage).toContain('completedPercent === 0 ? " is-zero" : ""');
    expect(plannerPage).toContain('planProgress === 0 ? " is-zero" : ""');
    expect(styles).toContain(".sf-plan-loading-progress.is-zero > span");
    expect(styles).toContain(".sf-plan-loading-ring-value.is-zero");
  });

  it("keeps planner map failure copy inside a padded, margin-safe error surface", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const plannerPage = readFileSync(resolve(directory, "../pages/Planner.tsx"), "utf8");
    const styles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");
    expect(plannerPage).toContain("sf-map-empty-state");
    expect(plannerPage).toContain("sf-map-empty-error");
    expect(styles).toContain(".sf-sp-empty.sf-map-empty-state");
    expect(styles).toContain(".sf-sp-empty.sf-map-empty-state .sf-map-empty-error");
    expect(styles).toContain(".sf-main-planner .sf-execution-board");
    expect(styles).toContain("width:calc(100% - clamp(20px,2.6vw,36px))");
    expect(styles).toContain("width:calc(100% - 20px) !important;");
    expect(styles).toContain("margin:0 !important;");
    expect(styles).toContain("overflow-wrap:anywhere !important;");
  });

  it("styles the full progressive AI panel and separates pending re-plan from active generation", () => {
    const directory = dirname(fileURLToPath(import.meta.url));
    const plannerPage = readFileSync(resolve(directory, "../pages/Planner.tsx"), "utf8");
    const styles = readFileSync(resolve(directory, "../studyflow-cinematic-experience.css"), "utf8");

    expect(plannerPage).toContain("isPlanGenerationRunning");
    expect(plannerPage).toContain("<PlanLoading");
    expect(plannerPage).toContain("sf-sp-replan-pending");
    expect(plannerPage).toContain("إعادة مواءمة الخطة");
    expect(styles).toContain(".sf-plan-loading {");
    expect(styles).toContain(".sf-plan-loading-stages");
    expect(styles).toContain(".sf-plan-loading-ring");
    expect(styles).toContain(".sf-plan-loading-progress");
    expect(styles).toContain(".sf-sp-generation-in-distribution");
    expect(styles).toContain(".sf-sp-generation-active");
    expect(styles).toContain(".sf-sp-replan-pending");
    expect(styles).toContain("@media (max-width: 1050px)");
  });
});

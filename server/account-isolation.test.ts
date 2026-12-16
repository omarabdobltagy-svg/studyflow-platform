import { afterEach, describe, expect, it, vi } from "vitest";
import { setDbForTests } from "./db";
import { appRouter } from "./routers";

function extractEqPairs(expr: unknown, pairs: Array<{ column: string; value: unknown }> = []): Array<{ column: string; value: unknown }> {
  if (!expr || typeof expr !== "object") return pairs;
  const anyExpr = expr as { queryChunks?: unknown[] };
  if (Array.isArray(anyExpr.queryChunks)) {
    const chunks = anyExpr.queryChunks;
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i] as Record<string, unknown> | undefined;
      if (chunk && typeof chunk === "object" && "queryChunks" in chunk) {
        extractEqPairs(chunk, pairs);
      } else if (
        chunk
        && typeof chunk === "object"
        && typeof chunk.name === "string"
        && chunk.table
      ) {
        // Scan adjacent chunks for the Param value in Drizzle `eq(col, val)`.
        for (let j = i + 1; j < Math.min(chunks.length, i + 4); j++) {
          const next = chunks[j] as Record<string, unknown> | undefined;
          if (next && typeof next === "object" && "value" in next && next.constructor?.name === "Param") {
            pairs.push({ column: chunk.name, value: next.value });
            break;
          }
        }
      }
    }
  }
  return pairs;
}

function tableNameOf(table: unknown): string {
  if (!table || typeof table !== "object") return "unknown";
  const sym = Symbol.for("drizzle:Name");
  const rec = table as Record<symbol | string, unknown>;
  return String(rec[sym] ?? rec._.name ?? "unknown");
}

function createIsolatedTablesDbMock() {
  const existingUserId = 1;
  let nextUserId = 100;

  const tables: Record<string, Array<Record<string, unknown>>> = {
    users: [
      {
        id: existingUserId,
        openId: "studyflow-user-omar",
        username: "omar.student",
        name: "عمر أحمد",
        phone: "+201012345678",
        passwordHash: "hash",
        loginMethod: "local",
        role: "user",
        sessionVersion: 0,
        lastSignedIn: new Date(),
      },
    ],
    student_profiles: [
      {
        id: 1,
        userId: existingUserId,
        studentName: "عمر أحمد",
        educationSystem: "البكالوريا المصرية",
        gradeYear: "الصف الثاني الثانوي",
        track: "الشعبة العلمية",
        subjectsJson: JSON.stringify(["ARB_G2_BAC", "ENG1_G2_BAC", "HIS_G2_BAC", "PROG_AI_G2_BAC"]),
        teacherSelectionsJson: JSON.stringify({ ARB_G2_BAC: "MOHAMED_SALAH" }),
        selectionJson: JSON.stringify({
          subjectIds: ["ARB_G2_BAC", "ENG1_G2_BAC", "HIS_G2_BAC", "PROG_AI_G2_BAC"],
          learningCourseProgress: { ARB_G2_BAC: { branches: { ARB_NAHW: { lastCompletedLessonId: "ARB_U1_N2" } } } },
        }),
        onboardingCompletedAt: new Date(),
      },
    ],
    tasks: [
      {
        id: 10,
        userId: existingUserId,
        title: "[SIE:ARB_G2_BAC] مراجعة النحو",
        notes: null,
        category: "مذاكرة",
        priority: "high",
        status: "done",
        dueAt: null,
        goalId: null,
        bookId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    goals: [{ id: 20, userId: existingUserId, title: "هدف خاص بعمر", status: "active", category: "عام", targetDate: null }],
    routines: [{ id: 30, userId: existingUserId, title: "روتين عمر", period: "morning", isActive: true }],
    routine_items: [],
    routine_completions: [],
    books: [{ id: 40, userId: existingUserId, title: "كتاب عمر", author: null, subject: "اللغة العربية", totalPages: 120, status: "reading", progress: 40, coverColor: "amber", updatedAt: new Date() }],
    book_chapters: [],
    calendar_events: [{ id: 50, userId: existingUserId, title: "امتحان عمر", startAt: new Date(Date.now() + 86_400_000), endAt: null, category: "study" }],
    ai_plans: [{ id: 60, userId: existingUserId, title: "خطة عمر", planJson: "{}", createdAt: new Date() }],
    student_activity_events: [],
    planner_reconciliation_jobs: [],
  };

  function makeQuery(rows: Array<Record<string, unknown>>) {
    let filtered = [...rows];
    let limited: number | null = null;
    const apply = () => (limited === null ? filtered : filtered.slice(0, limited));
    const builder: Record<string, unknown> = {
      from(tbl: unknown) {
        filtered = [...(tables[tableNameOf(tbl)] ?? [])];
        return builder;
      },
      where(expr: unknown) {
        const pairs = extractEqPairs(expr);
        for (const { column, value } of pairs) {
          filtered = filtered.filter(row => row[column] === value);
        }
        return builder;
      },
      orderBy() {
        return builder;
      },
      limit(n: number) {
        limited = n;
        return builder;
      },
      then(resolve: (val: Array<Record<string, unknown>>) => unknown, reject?: (err: unknown) => unknown) {
        try {
          return Promise.resolve(apply()).then(resolve, reject);
        } catch (err) {
          return Promise.reject(err).then(resolve, reject);
        }
      },
    };
    return builder;
  }

  return {
    db: {
      select() {
        return makeQuery([]);
      },
      insert(tbl: unknown) {
        const name = tableNameOf(tbl);
        return {
          async values(payload: Record<string, unknown>) {
            const list = (tables[name] ??= []);
            const id = typeof payload.id === "number" ? payload.id : ++nextUserId;
            list.push({ id, sessionVersion: 0, ...payload });
            return [{ insertId: id }];
          },
        };
      },
    },
    tables,
  };
}

afterEach(() => {
  setDbForTests(undefined);
});

describe("per-account student data isolation", () => {
  it("gives a newly registered student 0 subjects, 0 tasks, 0 goals, and 0 lessons isolated from existing students", async () => {
    const prevSecret = process.env.LOCAL_AUTH_JWT_SECRET;
    process.env.LOCAL_AUTH_JWT_SECRET = "test-isolation-secret-2026";
    try {
      const mock = createIsolatedTablesDbMock();
      setDbForTests(mock.db as never);

      const cookiesSet: string[] = [];
      const publicCaller = appRouter.createCaller({
        user: null,
        req: { headers: {}, protocol: "https" } as never,
        res: { cookie: (_name: string, val: string) => cookiesSet.push(val) } as never,
      });

      const registered = await publicCaller.auth.register({
        name: "يوسف شريف",
        phone: "+201099887766",
        password: "YoussefSecret2026!",
      });

      expect(registered.name).toBe("يوسف شريف");
      expect(registered.id).not.toBe(1);
      expect(cookiesSet.length).toBe(1);

      const newUserCaller = appRouter.createCaller({
        user: {
          id: registered.id,
          openId: registered.openId ?? "studyflow-user-youssef",
          name: registered.name,
          phone: registered.phone,
          role: "user",
        } as never,
        req: { headers: {}, protocol: "https" } as never,
        res: {} as never,
      });

      const [profile, tasks, goals, routines, books, calendar, plans, currentDaily, summary] = await Promise.all([
        newUserCaller.studentProfile.get(),
        newUserCaller.tasks.list(),
        newUserCaller.goals.list(),
        newUserCaller.routines.list(),
        newUserCaller.books.list(),
        newUserCaller.calendar.list(),
        newUserCaller.plans.list(),
        newUserCaller.plans.currentDaily(),
        newUserCaller.dashboard.summary({ timeZone: "Africa/Cairo" }),
      ]);

      expect(profile).toBeNull();
      expect(tasks).toEqual([]);
      expect(goals).toEqual([]);
      expect(routines).toEqual([]);
      expect(books).toEqual([]);
      expect(calendar).toEqual([]);
      expect(plans).toEqual([]);
      expect(currentDaily.plan).toBeNull();
      expect(currentDaily.taskCount).toBe(0);
      expect(summary.tasks).toEqual([]);
      expect(summary.taskStats).toEqual({ total: 0, completed: 0, remaining: 0 });
      expect(summary.goalStats).toEqual({ active: 0, total: 0 });
      expect(summary.bookStats).toEqual({ total: 0 });
      expect(summary.routineStats).toEqual({ total: 0, completed: 0 });
      await expect(newUserCaller.learning.get()).rejects.toMatchObject({ code: "NOT_FOUND" });
    } finally {
      if (prevSecret === undefined) delete process.env.LOCAL_AUTH_JWT_SECRET;
      else process.env.LOCAL_AUTH_JWT_SECRET = prevSecret;
      vi.restoreAllMocks();
    }
  });
});

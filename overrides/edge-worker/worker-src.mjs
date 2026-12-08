import superjson from "superjson";
import seedSnapshot from "./seed-snapshot.json";

const MEM_STORE = new Map();
const COOKIE_NAME = "sf_preview_sid";

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function makeSid() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

function deserializeSnap(key) {
  const raw = seedSnapshot.procedures[key];
  if (!raw) return null;
  return superjson.deserialize(raw);
}

function createInitialState() {
  const user = deserializeSnap("auth.me");
  const profile = deserializeSnap("studentProfile.get");
  const dashboardSummary = deserializeSnap("dashboard.summary");
  const dashboardAnalytics = deserializeSnap("dashboard.analytics");
  const tasks = deserializeSnap("tasks.list") || [];
  const goals = deserializeSnap("goals.list") || [];
  const routines = deserializeSnap("routines.list") || [];
  const calendar = deserializeSnap("calendar.list") || [];
  const books = deserializeSnap("books.list") || [];
  const learning = deserializeSnap("learning.get");
  const currentDailyPlan = deserializeSnap("plans.currentDaily");
  const plansList = deserializeSnap("plans.list") || [];
  const aiInbox = deserializeSnap("ai.inbox") || { items: [], unreadCount: 0 };
  const aiThreads = deserializeSnap("ai.threads.list") || [];
  const aiActivity = deserializeSnap("ai.activity") || { active: [], recent: [] };
  const aiCapabilities = deserializeSnap("ai.capabilities") || {
    youtubeMonitoring: false,
    teacherVideoAnalysis: false,
    proactiveInbox: true,
  };
  const followups = deserializeSnap("teacherClassFollowups.due") || [];
  const remindersSettings = deserializeSnap("reminders.settings");
  const remindersNotifications = deserializeSnap("reminders.notifications") || [];
  const notes = deserializeSnap("notes.list") || [];
  const progressList = deserializeSnap("progress.list");
  const progressSummary = deserializeSnap("progress.summary");

  return {
    loggedIn: false,
    dirty: false,
    nextId: 500,
    lastUndoTask: null,
    user,
    profile,
    dashboardSummary,
    dashboardAnalytics,
    tasks,
    goals,
    routines,
    calendar,
    books,
    bookDetails: {},
    learning,
    activeExternalSession: null,
    currentDailyPlan,
    plansList,
    aiInbox,
    aiThreads,
    aiActivity,
    aiCapabilities,
    followups,
    remindersSettings,
    remindersNotifications,
    notes,
    progressList,
    progressSummary,
  };
}

function syncDashboardSummary(state) {
  if (!state.dashboardSummary) return;
  const tasks = state.tasks || [];
  const completed = tasks.filter(t => t.status === "done" || t.completed).length;
  const total = tasks.length;
  const pending = Math.max(0, total - completed);
  state.dashboardSummary.tasks = tasks.slice(0, 12);
  if (state.dashboardSummary.taskStats) {
    state.dashboardSummary.taskStats = {
      ...state.dashboardSummary.taskStats,
      total,
      completed,
      done: completed,
      pending,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  }
  const goals = state.goals || [];
  state.dashboardSummary.goals = goals.slice(0, 8);
  if (state.dashboardSummary.goalStats) {
    const activeGoals = goals.filter(g => g.status !== "completed" && g.status !== "archived").length;
    const completedGoals = goals.filter(g => g.status === "completed").length;
    state.dashboardSummary.goalStats = {
      ...state.dashboardSummary.goalStats,
      total: goals.length,
      active: activeGoals,
      completed: completedGoals,
    };
  }
  state.dashboardSummary.books = (state.books || []).slice(0, 6);
  state.dashboardSummary.routines = state.routines || [];
}

async function loadSession(sid, env) {
  if (sid) {
    if (env.PREVIEW_KV) {
      try {
        const raw = await env.PREVIEW_KV.get(`sess:${sid}`);
        if (raw) {
          const parsed = superjson.parse(raw);
          MEM_STORE.set(sid, parsed);
          return parsed;
        }
      } catch {
        // Fallback to memory store
      }
    }
    if (MEM_STORE.has(sid)) {
      return MEM_STORE.get(sid);
    }
  }
  return createInitialState();
}

async function saveSession(sid, state, env) {
  MEM_STORE.set(sid, state);
  if (env.PREVIEW_KV) {
    try {
      await env.PREVIEW_KV.put(`sess:${sid}`, superjson.stringify(state), { expirationTtl: 604800 });
    } catch {
      // Ignore KV write error in fallback mode
    }
  }
}

function buildOperationalReply(state, promptText) {
  const firstName = (state.user?.name || "عمر").split(" ")[0];
  const pendingTasks = (state.tasks || []).filter(t => t.status !== "done" && !t.completed);
  const doneCount = (state.tasks || []).length - pendingTasks.length;
  const topTask = pendingTasks[0]?.title || "الإيجاز في البلاغة";
  const nextStep = state.currentDailyPlan?.plan?.steps?.[0]?.title || topTask;
  const q = (promptText || "").trim();

  return [
    `أهلًا يا **${firstName}** — بناءً على حالتك التشغيلية الحالية في StudyFlow:`,
    `- **إنجاز اليوم:** أكملت **${doneCount}** من إجمالي **${(state.tasks || []).length}** مهام مسجلة.`,
    `- **الأولوية المباشرة الآن:** \`${nextStep}\``,
    pendingTasks.length > 1
      ? `- **المهمة التالية بعدها:** ${pendingTasks[1].title}`
      : `- جميع المهام المتبقية تحت السيطرة ويمكنك الانتقال للمراجعة السريعة.`,
    q
      ? `\n### بخصوص سؤالك: "${q.slice(0, 90)}"\nأنصحك بالبدء بجلسة مركّزة لمدة **35 دقيقة** على الخطوة الأولى في خطة المذاكرة، ثم تسجيل تقدمك في **خريطة المنهج التفاعلية (3D)** حتى يعيد محرك التخطيط موازنة المتراكم تلقائيًا قبل موعد الاختبار القادم.`
      : "",
  ].filter(Boolean).join("\n");
}

function handleProcedure(proc, input, state) {
  if (proc === "auth.me") {
    return state.loggedIn ? state.user : null;
  }
  if (proc === "auth.login") {
    const id = String(input?.identifier || "").trim().toLowerCase();
    const pass = String(input?.password || "");
    if (!id || !pass) {
      const err = new Error("يرجى إدخال اسم المستخدم وكلمة المرور.");
      err.code = "BAD_REQUEST";
      throw err;
    }
    if (
      (id === "omar.student" || id === "+201012345678" || id === "01012345678") &&
      pass !== "StudyFlow2026!"
    ) {
      const err = new Error("بيانات الدخول غير صحيحة. استخدم زر الدخول التجريبي الفوري أو كلمة المرور StudyFlow2026!");
      err.code = "UNAUTHORIZED";
      throw err;
    }
    state.loggedIn = true;
    state.dirty = true;
    return { success: true, user: state.user };
  }
  if (proc === "auth.register") {
    const name = String(input?.name || "طالب StudyFlow").trim();
    const phone = String(input?.phone || "+201000000000").trim();
    const username = String(input?.username || name.replace(/\s+/g, ".").toLowerCase() || "student").trim();
    state.user = {
      ...state.user,
      id: state.nextId++,
      name,
      phone,
      username,
      lastSignedIn: new Date(),
    };
    if (state.profile) {
      state.profile = { ...state.profile, studentName: name };
    }
    state.loggedIn = true;
    state.dirty = true;
    return { success: true, user: state.user };
  }
  if (proc === "auth.logout") {
    state.loggedIn = false;
    state.dirty = true;
    return { success: true };
  }
  if (proc === "auth.changePassword") {
    return { success: true };
  }
  if (proc === "auth.deleteAccount") {
    state.loggedIn = false;
    state.dirty = true;
    return { success: true };
  }

  if (!state.loggedIn) {
    const err = new Error("يرجى تسجيل الدخول للمتابعة.");
    err.code = "UNAUTHORIZED";
    throw err;
  }

  switch (proc) {
    case "studentProfile.get":
      return state.profile;
    case "studentProfile.complete":
      state.profile = { ...state.profile, ...(input || {}), onboardingCompleted: true };
      state.dirty = true;
      return state.profile;
    case "studentProfile.completeWelcomeGuide":
      if (state.profile) state.profile.welcomeGuideCompleted = true;
      state.dirty = true;
      return { success: true };
    case "studentProfile.completeProgressPickerGuide":
      if (state.profile) state.profile.progressPickerGuideCompleted = true;
      state.dirty = true;
      return { success: true };
    case "studentProfile.markMonthlyExamCompleted":
    case "studentProfile.saveMonthlyExamScope":
    case "studentProfile.updateTeacherSelection":
      state.profile = { ...state.profile, ...(input || {}) };
      state.dirty = true;
      return { success: true, profile: state.profile };

    case "dashboard.summary":
      syncDashboardSummary(state);
      return state.dashboardSummary;
    case "dashboard.analytics":
      return state.dashboardAnalytics;

    case "tasks.list":
      return state.tasks;
    case "tasks.create": {
      const now = new Date();
      const created = {
        id: state.nextId++,
        userId: state.user?.id || 1,
        title: input?.title || "مهمة دراسية جديدة",
        notes: input?.notes ?? null,
        category: input?.category || "مذاكرة",
        priority: input?.priority || "medium",
        status: "todo",
        completed: false,
        dueDate: input?.dueDate ? new Date(input.dueDate) : now,
        estimatedMinutes: input?.estimatedMinutes || 45,
        createdAt: now,
        updatedAt: now,
      };
      state.tasks = [created, ...(state.tasks || [])];
      syncDashboardSummary(state);
      state.dirty = true;
      return created;
    }
    case "tasks.update": {
      state.tasks = (state.tasks || []).map(t =>
        t.id === input?.id ? { ...t, ...input, updatedAt: new Date() } : t
      );
      syncDashboardSummary(state);
      state.dirty = true;
      return state.tasks.find(t => t.id === input?.id) || { success: true };
    }
    case "tasks.toggle": {
      let updated = null;
      state.tasks = (state.tasks || []).map(t => {
        if (t.id !== input?.id) return t;
        const nextDone = typeof input?.completed === "boolean" ? input.completed : t.status !== "done";
        updated = {
          ...t,
          status: nextDone ? "done" : "todo",
          completed: nextDone,
          completedAt: nextDone ? new Date() : null,
          updatedAt: new Date(),
        };
        return updated;
      });
      syncDashboardSummary(state);
      state.dirty = true;
      return updated || { success: true };
    }
    case "tasks.delete": {
      const target = (state.tasks || []).find(t => t.id === input?.id);
      if (target) state.lastUndoTask = target;
      state.tasks = (state.tasks || []).filter(t => t.id !== input?.id);
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    }
    case "tasks.undo": {
      if (state.lastUndoTask) {
        state.tasks = [state.lastUndoTask, ...(state.tasks || [])];
        state.lastUndoTask = null;
        syncDashboardSummary(state);
        state.dirty = true;
      }
      return { success: true };
    }
    case "tasks.reportNotCompleted":
      return { success: true };

    case "goals.list":
      return state.goals;
    case "goals.create": {
      const now = new Date();
      const g = {
        id: state.nextId++,
        userId: state.user?.id || 1,
        title: input?.title || "هدف جديد",
        description: input?.description || null,
        category: input?.category || "دراسة",
        targetValue: input?.targetValue ?? 100,
        currentValue: input?.currentValue ?? 0,
        unit: input?.unit || "%",
        color: input?.color || "amber",
        status: "active",
        targetDate: input?.targetDate ? new Date(input.targetDate) : null,
        createdAt: now,
        updatedAt: now,
      };
      state.goals = [g, ...(state.goals || [])];
      syncDashboardSummary(state);
      state.dirty = true;
      return g;
    }
    case "goals.update": {
      state.goals = (state.goals || []).map(g =>
        g.id === input?.id ? { ...g, ...input, updatedAt: new Date() } : g
      );
      syncDashboardSummary(state);
      state.dirty = true;
      return state.goals.find(g => g.id === input?.id) || { success: true };
    }
    case "goals.setStatus": {
      state.goals = (state.goals || []).map(g =>
        g.id === input?.id ? { ...g, status: input?.status || "completed", updatedAt: new Date() } : g
      );
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    }
    case "goals.delete": {
      state.goals = (state.goals || []).filter(g => g.id !== input?.id);
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    }

    case "routines.list":
      return state.routines;
    case "routines.create": {
      const r = {
        id: state.nextId++,
        title: input?.title || "روتين يومي",
        period: input?.period || "morning",
        items: (input?.items || []).map((it, idx) => ({
          id: state.nextId + idx,
          title: typeof it === "string" ? it : it.title,
          completed: false,
        })),
        createdAt: new Date(),
      };
      state.nextId += 10;
      state.routines = [r, ...(state.routines || [])];
      syncDashboardSummary(state);
      state.dirty = true;
      return r;
    }
    case "routines.update": {
      state.routines = (state.routines || []).map(r => (r.id === input?.id ? { ...r, ...input } : r));
      state.dirty = true;
      return { success: true };
    }
    case "routines.toggleItem": {
      state.routines = (state.routines || []).map(r => ({
        ...r,
        items: (r.items || []).map(it =>
          it.id === input?.itemId ? { ...it, completed: !it.completed } : it
        ),
      }));
      state.dirty = true;
      return { success: true };
    }
    case "routines.delete": {
      state.routines = (state.routines || []).filter(r => r.id !== input?.id);
      state.dirty = true;
      return { success: true };
    }

    case "calendar.list":
      return state.calendar;
    case "calendar.create": {
      const ev = {
        id: state.nextId++,
        title: input?.title || "موعد دراسي",
        type: input?.type || "study",
        date: input?.date || new Date().toISOString().slice(0, 10),
        startTime: input?.startTime || "16:00",
        endTime: input?.endTime || "17:30",
        notes: input?.notes || null,
        createdAt: new Date(),
      };
      state.calendar = [ev, ...(state.calendar || [])];
      state.dirty = true;
      return ev;
    }
    case "calendar.update": {
      state.calendar = (state.calendar || []).map(ev => (ev.id === input?.id ? { ...ev, ...input } : ev));
      state.dirty = true;
      return { success: true };
    }
    case "calendar.delete": {
      state.calendar = (state.calendar || []).filter(ev => ev.id !== input?.id);
      state.dirty = true;
      return { success: true };
    }

    case "books.list":
      return state.books;
    case "books.detail": {
      const bid = String(input?.id ?? "");
      if (state.bookDetails?.[bid]) return state.bookDetails[bid];
      const base = (state.books || []).find(b => String(b.id) === bid);
      if (!base) return null;
      return { ...base, chapters: base.chapters || [], attachments: base.attachments || [] };
    }
    case "books.create": {
      const b = {
        id: state.nextId++,
        title: input?.title || "كتاب جديد",
        author: input?.author || null,
        subject: input?.subject || "دراسة",
        totalPages: input?.totalPages || 100,
        coverColor: input?.coverColor || "amber",
        progress: 0,
        notes: null,
        chapters: [],
        attachments: [],
        createdAt: new Date(),
      };
      state.books = [b, ...(state.books || [])];
      state.bookDetails[String(b.id)] = b;
      syncDashboardSummary(state);
      state.dirty = true;
      return b;
    }
    case "books.update": {
      const bid = String(input?.id ?? "");
      state.books = (state.books || []).map(b => (String(b.id) === bid ? { ...b, ...input } : b));
      if (state.bookDetails[bid]) state.bookDetails[bid] = { ...state.bookDetails[bid], ...input };
      state.dirty = true;
      return { success: true };
    }
    case "books.delete": {
      const bid = String(input?.id ?? "");
      state.books = (state.books || []).filter(b => String(b.id) !== bid);
      delete state.bookDetails[bid];
      state.dirty = true;
      return { success: true };
    }
    case "books.addChapter": {
      const bid = String(input?.bookId ?? "");
      const detail = state.bookDetails[bid] || (state.books || []).find(b => String(b.id) === bid);
      if (detail) {
        const ch = {
          id: state.nextId++,
          bookId: Number(bid),
          title: input?.title || "فصل جديد",
          totalPages: input?.totalPages || 25,
          completedPages: 0,
          notes: null,
        };
        detail.chapters = [...(detail.chapters || []), ch];
        state.bookDetails[bid] = detail;
        state.dirty = true;
        return ch;
      }
      return { success: true };
    }
    case "books.updateChapter":
    case "books.updateChapterProgress":
    case "books.deleteChapter":
    case "books.uploadAttachment":
    case "books.deleteAttachment":
      return { success: true };

    case "learning.get":
      return {
        ...state.learning,
        activeExternalSession: state.activeExternalSession,
      };
    case "learning.activeExternalSession":
      return state.activeExternalSession;
    case "learning.startExternalSession": {
      state.activeExternalSession = {
        id: state.nextId++,
        subjectId: input?.subjectId || "ARB_G2_BAC",
        branchId: input?.branchId || "",
        lessonNodeId: input?.lessonNodeId || input?.nodeId || "",
        startedAt: new Date().toISOString(),
      };
      state.dirty = true;
      return state.activeExternalSession;
    }
    case "learning.finishExternalSession": {
      state.activeExternalSession = null;
      state.dirty = true;
      return { success: true, durationMinutes: 25 };
    }
    case "learning.updateBranchFrontier":
    case "study.saveSubjectLessonProgress": {
      state.dirty = true;
      return { success: true };
    }
    case "learning.updateLessonLearningState": {
      try {
        const keyFor = { not_recorded: "notRecorded", not_watched: "notWatched", watched_only: "watchedOnly", studied: "studied", needs_review: "needsReview" };
        const subjectId = input && input.subjectId;
        const branchId = input && input.branchId;
        const nodeId = input && input.nodeId;
        const nextState = input && input.state;
        const bucket = state && state.learning && state.learning.lessonStateByBranch && state.learning.lessonStateByBranch[subjectId] && state.learning.lessonStateByBranch[subjectId][branchId];
        if (bucket && typeof bucket === "object" && nodeId && keyFor[nextState]) {
          const prevState = bucket.byNode && bucket.byNode[nodeId];
          if (prevState !== nextState) {
            const prevKey = keyFor[prevState];
            if (prevKey) bucket[prevKey] = Math.max(0, (bucket[prevKey] || 0) - 1);
            bucket[keyFor[nextState]] = (bucket[keyFor[nextState]] || 0) + 1;
            bucket.byNode = Object.assign({}, bucket.byNode || {}, { [nodeId]: nextState });
          }
        }
              const courseProgress = state && state.profile && state.profile.selection && state.profile.selection.learningCourseProgress && state.profile.selection.learningCourseProgress[subjectId];
        let branchRecord = courseProgress && courseProgress.branches && courseProgress.branches[branchId];
        if (!branchRecord && courseProgress && courseProgress.branches && typeof courseProgress.branches === "object" && subjectId === "ARB_G2_BAC" && branchId === "ARB_READING") {
          const siblingValues = Object.keys(courseProgress.branches).map((key) => courseProgress.branches[key]).filter((value) => value && typeof value === "object");
          const template = siblingValues.length ? siblingValues[0] : null;
          branchRecord = template ? Object.assign({}, template) : { lastCompletedLessonId: null, lessonStateModelVersion: 0 };
          delete branchRecord.lessonStates;
          courseProgress.branches[branchId] = branchRecord;
        }
        if (branchRecord && typeof branchRecord === "object" && nodeId && keyFor[nextState]) {
          const lessonStates = branchRecord.lessonStates && typeof branchRecord.lessonStates === "object" ? branchRecord.lessonStates : {};
          const previousEntry = lessonStates[nodeId] && typeof lessonStates[nodeId] === "object" ? lessonStates[nodeId] : {};
          lessonStates[nodeId] = Object.assign({}, previousEntry, {
            state: nextState,
            updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
            source: "student_self_report"
          });
          branchRecord.lessonStates = lessonStates;
        }
} catch (e) {}
      state.dirty = true;
      return { success: true };
    }

    case "plans.currentDaily":
      return state.currentDailyPlan;
    case "plans.list":
      return state.plansList;
    case "plans.generationProgress":
      return null;
    case "plans.ensureDaily": {
      if (state.currentDailyPlan) {
        state.currentDailyPlan = {
          ...state.currentDailyPlan,
          generatedAt: new Date().toISOString(),
          needsRefresh: false,
        };
      }
      state.dirty = true;
      return state.currentDailyPlan;
    }
    case "plans.approve": {
      if (state.currentDailyPlan?.plan) {
        state.currentDailyPlan.plan.status = "approved";
        state.currentDailyPlan.plan.approvedAt = new Date().toISOString();
      }
      state.dirty = true;
      return { success: true, plan: state.currentDailyPlan?.plan };
    }
    case "plans.delete":
    case "plans.deleteAll":
      return { success: true };

    case "ai.inbox":
      return state.aiInbox;
    case "ai.capabilities":
      return state.aiCapabilities;
    case "ai.activity":
      return state.aiActivity;
    case "ai.markInboxMessageRead": {
      if (state.aiInbox?.items) {
        state.aiInbox.items = state.aiInbox.items.map(m =>
          m.id === input?.messageId ? { ...m, readAt: new Date().toISOString(), isRead: true } : m
        );
        state.aiInbox.unreadCount = state.aiInbox.items.filter(m => !m.readAt && !m.isRead).length;
      }
      state.dirty = true;
      return { success: true };
    }
    case "ai.respondToInboxMessage":
    case "ai.reconcileCurriculumTasks":
      return { success: true };
    case "ai.threads.list":
      return state.aiThreads || [];
    case "ai.threads.save": {
      const existing = (state.aiThreads || []).filter(t => t.clientId !== input?.clientId && t.id !== input?.clientId);
      const saved = {
        id: input?.clientId || makeSid(),
        clientId: input?.clientId || makeSid(),
        title: input?.title || "محادثة دراسية",
        messages: input?.messages || [],
        updatedAt: Date.now(),
      };
      state.aiThreads = [saved, ...existing].slice(0, 30);
      state.dirty = true;
      return saved;
    }
    case "ai.threads.delete": {
      state.aiThreads = (state.aiThreads || []).filter(t => t.clientId !== input?.clientId && t.id !== input?.clientId);
      state.dirty = true;
      return { success: true };
    }
    case "ai.chat": {
      const lastMsg = Array.isArray(input?.messages)
        ? input.messages[input.messages.length - 1]?.content
        : input?.message || "";
      const reply = buildOperationalReply(state, lastMsg);
      return { reply, content: reply, message: reply };
    }

    case "teacherClassFollowups.due":
      return state.followups || [];
    case "teacherClassFollowups.complete":
    case "teacherClassFollowups.snooze":
      return { success: true };

    case "teacherDirectory.list": {
      const sid = input?.subjectId || "ARB_G2_BAC";
      const raw = seedSnapshot.teacherDirectoryBySubject?.[sid];
      return raw ? superjson.deserialize(raw) : [];
    }
    case "teacherDirectory.facts":
    case "teacherDirectory.discover":
      return [];
    case "teachers.recommendReviews":
      return { recommendations: [], matchedCount: 0 };
    case "teachers.acceptAlternativeReview":
    case "teachers.declineAlternativeReview":
      return { success: true };

    case "reminders.settings":
      return state.remindersSettings;
    case "reminders.notifications":
      return state.remindersNotifications || [];
    case "reminders.configure":
      state.remindersSettings = { ...state.remindersSettings, ...(input || {}) };
      state.dirty = true;
      return state.remindersSettings;
    case "reminders.markRead":
      return { success: true };

    case "notes.list":
      return state.notes || [];
    case "progress.list":
      return state.progressList;
    case "progress.summary":
      return state.progressSummary;

    default: {
      if (seedSnapshot.procedures[proc]) {
        return deserializeSnap(proc);
      }
      return null;
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/system/time") {
      const payload = {
        ...(seedSnapshot.systemTime || {}),
        serverTime: new Date().toISOString(),
        timeZone: "Africa/Cairo",
      };
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }

    if (url.pathname === "/api/assistant/stream" && request.method === "POST") {
      const cookies = parseCookies(request.headers.get("cookie") || "");
      const sid = cookies[COOKIE_NAME];
      const state = await loadSession(sid, env);
      if (!state.loggedIn) {
        return new Response(JSON.stringify({ error: "يرجى تسجيل الدخول للمتابعة." }), {
          status: 401,
          headers: { "content-type": "application/json; charset=utf-8" },
        });
      }
      let body = {};
      try {
        body = await request.json();
      } catch {
        body = {};
      }
      const msgs = Array.isArray(body?.messages) ? body.messages : [];
      const lastUser = [...msgs].reverse().find(m => m?.role === "user")?.content || "";
      const fullReply = buildOperationalReply(state, lastUser);
      const chunks = fullReply.match(/.{1,18}(\s|$)|\S+/g) || [fullReply];

      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          for (const token of chunks) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token })}\n\n`));
          }
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
        },
      });
    }

    if (url.pathname.startsWith("/api/trpc/")) {
      const cookies = parseCookies(request.headers.get("cookie") || "");
      let sid = cookies[COOKIE_NAME];
      let isNewSid = false;
      if (!sid) {
        sid = makeSid();
        isNewSid = true;
      }

      const state = await loadSession(sid, env);
      const procList = url.pathname.slice("/api/trpc/".length).split(",");
      const isBatch = url.searchParams.get("batch") === "1";

      let rawInputs = {};
      if (request.method === "GET") {
        const inputParam = url.searchParams.get("input");
        if (inputParam) {
          try {
            const parsed = JSON.parse(inputParam);
            rawInputs = isBatch ? parsed : { "0": parsed };
          } catch {
            rawInputs = {};
          }
        }
      } else {
        try {
          const bodyJson = await request.json();
          rawInputs = isBatch ? bodyJson : { "0": bodyJson };
        } catch {
          rawInputs = {};
        }
      }

      const results = [];
      let httpStatus = 200;

      for (let i = 0; i < procList.length; i++) {
        const proc = procList[i];
        const rawEntry = rawInputs[String(i)];
        let decodedInput = undefined;
        if (rawEntry !== undefined) {
          if (rawEntry && typeof rawEntry === "object" && ("json" in rawEntry || "meta" in rawEntry)) {
            decodedInput = superjson.deserialize(rawEntry);
          } else {
            decodedInput = rawEntry;
          }
        }

        try {
          const out = handleProcedure(proc, decodedInput, state);
          results.push({
            result: {
              data: superjson.serialize(out),
            },
          });
        } catch (err) {
          const code = err?.code || "INTERNAL_SERVER_ERROR";
          const status = code === "UNAUTHORIZED" ? 401 : code === "BAD_REQUEST" ? 400 : 500;
          if (!isBatch) httpStatus = status;
          results.push({
            error: superjson.serialize({
              message: err?.message || "حدث خطأ غير متوقع",
              code: code === "UNAUTHORIZED" ? -32001 : -32600,
              data: {
                code,
                httpStatus: status,
                path: proc,
              },
            }),
          });
        }
      }

      if (state.dirty || isNewSid) {
        state.dirty = false;
        await saveSession(sid, state, env);
      }

      const headers = new Headers({
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      if (isNewSid || procList.includes("auth.login") || procList.includes("auth.register")) {
        headers.append(
          "set-cookie",
          `${COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`
        );
      }

      const responsePayload = isBatch ? results : results[0];
      return new Response(JSON.stringify(responsePayload), {
        status: httpStatus,
        headers,
      });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("StudyFlow Preview Edge Worker running", { status: 200 });
  },
};

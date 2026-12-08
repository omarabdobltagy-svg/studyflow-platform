const MEM_STORE = new Map();
const MEM_ACCOUNTS = new Map();
const COOKIE_NAME = "sf_preview_sid";
const SEED_SID = "omar_seed_v3";
let CACHED_SEED = null;

function escKey(k) {
  return String(k).replace(/\\/g, "\\\\").replace(/\./g, "\\.");
}

function splitPath(p) {
  const out = [];
  let cur = "";
  for (let i = 0; i < p.length; i++) {
    const ch = p[i];
    if (ch === "\\" && i + 1 < p.length) cur += p[++i];
    else if (ch === ".") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

export function sjSerialize(input) {
  if (input === undefined) return { json: null, meta: { values: ["undefined"] } };
  const values = {};
  function walk(val, path) {
    if (val === null || typeof val !== "object") {
      if (val === undefined) {
        if (path) values[path] = ["undefined"];
        return null;
      }
      return val;
    }
    if (val instanceof Date) {
      if (path) values[path] = ["Date"];
      return isNaN(val.getTime()) ? null : val.toISOString();
    }
    if (Array.isArray(val)) {
      return val.map((item, idx) => walk(item, path ? `${path}.${idx}` : String(idx)));
    }
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      const nextPath = path ? `${path}.${escKey(k)}` : escKey(k);
      if (v === undefined) values[nextPath] = ["undefined"];
      else out[k] = walk(v, nextPath);
    }
    return out;
  }
  const json = walk(input, "");
  return Object.keys(values).length ? { json, meta: { values } } : { json };
}

export function sjDeserialize(payload) {
  if (!payload || typeof payload !== "object" || !("json" in payload)) return payload;
  const metaVals = payload.meta?.values;
  if (Array.isArray(metaVals) && metaVals[0] === "undefined") return undefined;
  const clone = structuredClone(payload.json);
  if (!metaVals || typeof metaVals !== "object") return clone;
  for (const [rawPath, tag] of Object.entries(metaVals)) {
    const kind = Array.isArray(tag) ? tag[0] : tag;
    const segs = splitPath(rawPath);
    if (!segs.length) continue;
    let cur = clone;
    for (let i = 0; i < segs.length - 1; i++) {
      if (cur == null || typeof cur !== "object") break;
      cur = cur[segs[i]];
    }
    const last = segs[segs.length - 1];
    if (cur && typeof cur === "object") {
      if (kind === "Date" && cur[last] != null) cur[last] = new Date(cur[last]);
      else if (kind === "undefined") cur[last] = undefined;
    }
  }
  return clone;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function makeSid() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

function normalizePhone(value) {
  const trimmed = String(value || "").trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return "+" + digits;
  if (digits.startsWith("0020")) return "+" + digits.slice(2);
  if (digits.startsWith("20")) return "+" + digits;
  if (digits.startsWith("0")) return "+20" + digits.slice(1);
  return "+" + digits;
}

function normalizeIdentifier(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^[+\d\s-]+$/.test(s)) return normalizePhone(s);
  return s.toLowerCase();
}

function isSeedIdentifier(id) {
  const norm = normalizeIdentifier(id);
  return norm === "omar.student" || norm === "+201012345678";
}

async function loadSeed(request, env) {
  if (CACHED_SEED) return CACHED_SEED;
  if (env.ASSETS) {
    const res = await env.ASSETS.fetch(new URL("/__preview_seed.json", request.url));
    if (res.ok) {
      CACHED_SEED = await res.json();
      return CACHED_SEED;
    }
  }
  return { systemTime: {}, procedures: {}, teacherDirectoryBySubject: {}, branchChoicesBySubjectBranch: {} };
}

function deserializeSnap(seed, key) {
  const raw = seed.procedures?.[key];
  return raw ? sjDeserialize(raw) : null;
}

function createEmptyDashboardSummary() {
  return {
    tasks: [],
    taskStats: { total: 0, completed: 0, remaining: 0 },
    goalStats: { active: 0, total: 0 },
    bookStats: { total: 0 },
    goals: [],
    books: [],
    routines: [],
    routineStats: { total: 0, completed: 0 },
    events: [],
  };
}

function createEmptyStudentState(user) {
  return {
    isSeedAccount: false,
    loggedIn: true,
    dirty: true,
    nextId: 2000,
    lastUndoTask: null,
    user,
    profile: null,
    dashboardSummary: createEmptyDashboardSummary(),
    dashboardAnalytics: {
      weeklyStudyMinutes: [],
      subjectBreakdown: [],
      completionTrend: [],
      streakDays: 0,
      totalCompletedTasks: 0,
    },
    tasks: [],
    goals: [],
    routines: [],
    calendar: [],
    books: [],
    bookDetails: {},
    learning: {
      backlog: [],
      obstacle: null,
      courseProgress: {},
      gapBySubject: {},
      gapByBranch: {},
      lessonStateByBranch: {},
      activeExternalSession: null,
      sq3rProgress: {},
      memoryUpdatedAt: null,
    },
    activeExternalSession: null,
    currentDailyPlan: {
      plan: null,
      generatedAt: null,
      needsRefresh: false,
      sourceFingerprint: null,
      dailyMinutes: 120,
      taskCount: 0,
    },
    plansList: [],
    aiInbox: { items: [], unreadCount: 0 },
    aiThreads: [],
    aiActivity: { active: [], recent: [] },
    aiHistory: [],
    aiCapabilities: { youtubeMonitoring: false, teacherVideoAnalysis: false, proactiveInbox: true },
    followups: [],
    remindersSettings: {
      enabled: false,
      dailyTime: "20:00",
      timezone: "",
      nextExecutionAt: null,
      lastSentAt: null,
    },
    remindersNotifications: [],
    notes: [],
    progressList: [],
    progressSummary: { totalMinutes: 0, streakDays: 0, sessionsCount: 0 },
  };
}

function createSeedState(seed) {
  return {
    isSeedAccount: true,
    loggedIn: true,
    dirty: false,
    nextId: 500,
    lastUndoTask: null,
    user: deserializeSnap(seed, "auth.me"),
    profile: deserializeSnap(seed, "studentProfile.get"),
    dashboardSummary: deserializeSnap(seed, "dashboard.summary") || createEmptyDashboardSummary(),
    dashboardAnalytics: deserializeSnap(seed, "dashboard.analytics"),
    tasks: deserializeSnap(seed, "tasks.list") || [],
    goals: deserializeSnap(seed, "goals.list") || [],
    routines: deserializeSnap(seed, "routines.list") || [],
    calendar: deserializeSnap(seed, "calendar.list") || [],
    books: deserializeSnap(seed, "books.list") || [],
    bookDetails: {},
    learning: deserializeSnap(seed, "learning.get") || {
      backlog: [], obstacle: null, courseProgress: {}, gapBySubject: {}, gapByBranch: {},
      lessonStateByBranch: {}, activeExternalSession: null, sq3rProgress: {}, memoryUpdatedAt: null,
    },
    activeExternalSession: null,
    currentDailyPlan: deserializeSnap(seed, "plans.currentDaily") || {
      plan: null, generatedAt: null, needsRefresh: false, sourceFingerprint: null, dailyMinutes: 120, taskCount: 0,
    },
    plansList: deserializeSnap(seed, "plans.list") || [],
    aiInbox: deserializeSnap(seed, "ai.inbox") || { items: [], unreadCount: 0 },
    aiThreads: deserializeSnap(seed, "ai.threads") || [],
    aiActivity: deserializeSnap(seed, "ai.activity") || { active: [], recent: [] },
    aiHistory: [],
    aiCapabilities: deserializeSnap(seed, "ai.capabilities") || { youtubeMonitoring: false, teacherVideoAnalysis: false, proactiveInbox: true },
    followups: deserializeSnap(seed, "teacherClassFollowups.due") || [],
    remindersSettings: deserializeSnap(seed, "reminders.settings") || { enabled: false, dailyTime: "20:00", timezone: "", nextExecutionAt: null, lastSentAt: null },
    remindersNotifications: deserializeSnap(seed, "reminders.notifications") || [],
    notes: deserializeSnap(seed, "notes.list") || [],
    progressList: deserializeSnap(seed, "progress.list") || [],
    progressSummary: deserializeSnap(seed, "progress.summary") || { totalMinutes: 0, streakDays: 0, sessionsCount: 0 },
  };
}

function createAnonymousState() {
  return { ...createEmptyStudentState(null), loggedIn: false, dirty: false };
}

function syncDashboardSummary(state) {
  if (!state.dashboardSummary) state.dashboardSummary = createEmptyDashboardSummary();
  const tasks = state.tasks || [];
  const completed = tasks.filter(t => t.status === "done" || t.completed).length;
  const remaining = tasks.filter(t => t.status !== "done" && !t.completed);
  state.dashboardSummary.tasks = remaining.slice(0, 6);
  state.dashboardSummary.taskStats = {
    total: tasks.length,
    completed,
    remaining: remaining.length,
    done: completed,
    pending: remaining.length,
    completionRate: tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0,
  };
  const goals = state.goals || [];
  const activeGoals = goals.filter(g => g.status === "active");
  state.dashboardSummary.goals = activeGoals.slice(0, 4);
  state.dashboardSummary.goalStats = {
    total: goals.length,
    active: activeGoals.length,
    completed: goals.filter(g => g.status === "completed").length,
  };
  const books = state.books || [];
  state.dashboardSummary.books = books.slice(0, 4);
  state.dashboardSummary.bookStats = { total: books.length };
  const routines = state.routines || [];
  state.dashboardSummary.routines = routines;
  const activeItems = routines.filter(r => r.isActive !== false).flatMap(r => r.items || []).filter(it => it.isActive !== false);
  state.dashboardSummary.routineStats = {
    total: activeItems.length,
    completed: activeItems.filter(it => it.completedToday || it.completed).length,
  };
  const events = state.calendar || [];
  state.dashboardSummary.events = events.slice(0, 6);
}

const VALID_LESSON_STATES = new Set(["not_recorded", "not_watched", "watched_only", "studied", "needs_review"]);
const UNKNOWN_FRONTIERS = new Set(["", "__UNKNOWN__", "__DEFERRED__", "__NONE__"]);

function effectiveLessonState(choices, nodeId, studentFrontierId, savedState) {
  if (savedState && VALID_LESSON_STATES.has(savedState.state)) return savedState.state;
  const idx = choices.findIndex(c => c.nodeId === nodeId);
  if (idx < 0) return "not_recorded";
  if (!studentFrontierId || UNKNOWN_FRONTIERS.has(studentFrontierId)) return "not_recorded";
  if (studentFrontierId === "__NOT_STARTED__") return "not_watched";
  const fIdx = choices.findIndex(c => c.nodeId === studentFrontierId);
  if (fIdx < 0) return "not_recorded";
  return fIdx < idx ? "not_watched" : "watched_only";
}

function computeGapForBranch(choices, input) {
  const posFor = (val) => {
    if (!val || UNKNOWN_FRONTIERS.has(val)) return null;
    if (val === "__NOT_STARTED__") return 0;
    const idx = choices.findIndex(c => c.nodeId === val);
    return idx >= 0 ? idx + 1 : null;
  };
  const studentPos = posFor(input.studentFrontierId);
  const teacherValid = input.teacherTeachingFrontierId && !UNKNOWN_FRONTIERS.has(input.teacherTeachingFrontierId);
  const schoolValid = input.schoolClassFrontierId && !UNKNOWN_FRONTIERS.has(input.schoolClassFrontierId);
  const referenceSource = teacherValid ? "teacher" : schoolValid ? "school" : "unavailable";
  const refFrontierId = teacherValid ? input.teacherTeachingFrontierId : schoolValid ? input.schoolClassFrontierId : null;
  const refPos = refFrontierId ? posFor(refFrontierId) : null;
  const refChoice = refPos && refPos > 0 ? choices[refPos - 1] : null;
  const stuChoice = studentPos && studentPos > 0 ? choices[studentPos - 1] : null;
  let status = "reference_missing";
  let gapCount = null;
  let aheadCount = null;
  if (studentPos !== null && refPos !== null) {
    status = "calculated";
    gapCount = Math.max(0, refPos - studentPos);
    aheadCount = Math.max(0, studentPos - refPos);
  } else if (refPos !== null) {
    status = "student_position_missing";
  }
  return {
    referenceSource,
    referenceFrontierId: refFrontierId && !UNKNOWN_FRONTIERS.has(refFrontierId) ? refFrontierId : null,
    referenceFrontierTitle: refChoice ? refChoice.title : (refFrontierId === "__NOT_STARTED__" ? "لم يبدأ التدريس بعد" : null),
    studentFrontierId: input.studentFrontierId && !UNKNOWN_FRONTIERS.has(input.studentFrontierId) ? input.studentFrontierId : null,
    studentFrontierTitle: stuChoice ? stuChoice.title : (input.studentFrontierId === "__NOT_STARTED__" ? "لم تبدأ بعد" : null),
    referencePosition: refPos,
    studentPosition: studentPos,
    gapCount,
    aheadCount,
    status,
  };
}

function recomputeSubjectBranchLearning(state, seed, subjectId, branchId) {
  const choices = seed.branchChoicesBySubjectBranch?.[subjectId]?.[branchId] || [];
  if (!state.learning) {
    state.learning = { backlog: [], obstacle: null, courseProgress: {}, gapBySubject: {}, gapByBranch: {}, lessonStateByBranch: {}, activeExternalSession: null, sq3rProgress: {}, memoryUpdatedAt: null };
  }
  const selection = state.profile?.selection || {};
  const courseProgress = selection.learningCourseProgress || {};
  state.learning.courseProgress = courseProgress;
  const subjectRec = courseProgress[subjectId] || {};
  const courseMode = selection.courseModes?.[subjectId] || subjectRec.courseMode || "online";
  const branchRec = subjectRec.branches?.[branchId] || {};
  const gap = computeGapForBranch(choices, {
    studentFrontierId: branchRec.lastCompletedLessonId ?? "__UNKNOWN__",
    teacherTeachingFrontierId: branchRec.teacherTeachingFrontierId ?? "__UNKNOWN__",
    schoolClassFrontierId: courseMode === "center" ? (branchRec.schoolClassFrontierId ?? "__UNKNOWN__") : "__UNKNOWN__",
  });
  state.learning.gapByBranch = state.learning.gapByBranch || {};
  state.learning.gapByBranch[subjectId] = state.learning.gapByBranch[subjectId] || {};
  state.learning.gapByBranch[subjectId][branchId] = gap;

  const lessonStates = branchRec.lessonStates || {};
  const byNode = {};
  let notRecorded = 0, notWatched = 0, watchedOnly = 0, studied = 0, needsReview = 0;
  const statesArr = choices.map(choice => {
    const st = effectiveLessonState(choices, choice.nodeId, gap.studentFrontierId ?? "__UNKNOWN__", lessonStates[choice.nodeId]);
    byNode[choice.nodeId] = st;
    if (st === "studied") studied++;
    else if (st === "watched_only") watchedOnly++;
    else if (st === "needs_review") needsReview++;
    else if (st === "not_watched") notWatched++;
    else notRecorded++;
    return st;
  });
  const refPos = typeof gap.referencePosition === "number" ? gap.referencePosition : null;
  const covered = refPos === null ? [] : statesArr.slice(0, refPos);
  state.learning.lessonStateByBranch = state.learning.lessonStateByBranch || {};
  state.learning.lessonStateByBranch[subjectId] = state.learning.lessonStateByBranch[subjectId] || {};
  state.learning.lessonStateByBranch[subjectId][branchId] = {
    total: choices.length,
    notRecorded,
    notWatched,
    watchedOnly,
    studied,
    needsReview,
    byNode,
    teacherCoveredCount: refPos,
    teacherCoveredNotStudiedCount: covered.filter(s => s === "not_watched" || s === "watched_only").length,
    teacherCoveredNeedsReviewCount: covered.filter(s => s === "needs_review").length,
    teacherCoveredStudiedCount: covered.filter(s => s === "studied").length,
    lessonStateModelVersion: Number(branchRec.lessonStateModelVersion ?? 2),
  };
  return gap;
}

async function loadSession(sid, env, seed) {
  if (sid) {
    if (env.PREVIEW_KV) {
      try {
        const raw = await env.PREVIEW_KV.get(`sess:${sid}`);
        if (raw) {
          const parsed = sjDeserialize(JSON.parse(raw));
          MEM_STORE.set(sid, parsed);
          return parsed;
        }
      } catch {}
    }
    if (MEM_STORE.has(sid)) return MEM_STORE.get(sid);
    if (sid === SEED_SID) {
      const seeded = createSeedState(seed);
      MEM_STORE.set(sid, seeded);
      return seeded;
    }
  }
  return createAnonymousState();
}

async function saveSession(sid, state, env) {
  if (!sid) return;
  MEM_STORE.set(sid, state);
  if (env.PREVIEW_KV) {
    try {
      await env.PREVIEW_KV.put(`sess:${sid}`, JSON.stringify(sjSerialize(state)), { expirationTtl: 604800 });
    } catch {}
  }
}

async function getAccount(key, env) {
  if (!key) return null;
  if (MEM_ACCOUNTS.has(key)) return MEM_ACCOUNTS.get(key);
  if (env.PREVIEW_KV) {
    try {
      const raw = await env.PREVIEW_KV.get(`acct:${key}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        MEM_ACCOUNTS.set(key, parsed);
        return parsed;
      }
    } catch {}
  }
  return null;
}

async function saveAccount(keys, record, env) {
  for (const key of keys) {
    if (!key) continue;
    MEM_ACCOUNTS.set(key, record);
    if (env.PREVIEW_KV) {
      try {
        await env.PREVIEW_KV.put(`acct:${key}`, JSON.stringify(record), { expirationTtl: 2592000 });
      } catch {}
    }
  }
}

function buildOperationalReply(state, promptText) {
  const firstName = (state.user?.name || "طالبنا العزيز").split(" ")[0];
  const pendingTasks = (state.tasks || []).filter(t => t.status !== "done" && !t.completed);
  const doneCount = (state.tasks || []).length - pendingTasks.length;
  const hasTasks = (state.tasks || []).length > 0;
  const nextStep = state.currentDailyPlan?.plan?.steps?.[0]?.title || pendingTasks[0]?.title;
  const q = (promptText || "").trim();
  const lines = [`أهلًا يا **${firstName}** — بناءً على وضعك الحالي في StudyFlow:`];
  if (hasTasks) {
    lines.push(`- **إنجاز المهام:** أكملت **${doneCount}** من إجمالي **${(state.tasks || []).length}** مهام مسجلة.`);
    if (nextStep) lines.push(`- **الأولوية الآن:** \`${nextStep}\``);
  } else {
    lines.push(`- لم تسجّل مهامًا دراسية بعد؛ تقدر تبدأ من **المذاكرة** أو إضافة مهمتك الأولى من صفحة **المهام**.`);
  }
  if (q) {
    lines.push(`\n### بخصوص سؤالك: "${q.slice(0, 90)}"\nأنصحك بتحديد موادك وموضعك في **المذاكرة والتقدم** أو إضافة مهام محددة حتى نرتب لك أولويات يومك بدقة.`);
  }
  return lines.join("\n");
}

async function handleProcedure(proc, input, authCtx, env, seed) {
  let state = authCtx.state;

  if (proc === "auth.me") return state.loggedIn ? state.user : null;

  if (proc === "auth.login") {
    const rawId = String(input?.identifier || "").trim();
    const normId = normalizeIdentifier(rawId);
    const pass = String(input?.password || "");
    if (!normId || !pass) {
      throw Object.assign(new Error("يرجى إدخال رقم الهاتف أو اسم المستخدم وكلمة المرور."), { code: "BAD_REQUEST" });
    }
    if (isSeedIdentifier(rawId)) {
      if (pass !== "StudyFlow2026!") {
        throw Object.assign(new Error("بيانات الدخول غير صحيحة. تأكد من اسم المستخدم وكلمة المرور."), { code: "UNAUTHORIZED" });
      }
      const targetSid = SEED_SID;
      const targetState = await loadSession(targetSid, env, seed);
      targetState.loggedIn = true;
      targetState.isSeedAccount = true;
      targetState.dirty = true;
      authCtx.sid = targetSid;
      authCtx.state = targetState;
      authCtx.setCookie = true;
      return targetState.user;
    }
    const acct = await getAccount(normId, env);
    if (!acct || acct.password !== pass) {
      throw Object.assign(new Error("بيانات الدخول غير صحيحة. تأكد من رقم الهاتف وكلمة المرور."), { code: "UNAUTHORIZED" });
    }
    const loaded = await loadSession(acct.sid, env, seed);
    const targetState = loaded?.user ? loaded : createEmptyStudentState(acct.user);
    targetState.loggedIn = true;
    targetState.isSeedAccount = false;
    targetState.dirty = true;
    authCtx.sid = acct.sid;
    authCtx.state = targetState;
    authCtx.setCookie = true;
    return targetState.user;
  }

  if (proc === "auth.register") {
    const name = String(input?.name || "").trim();
    const phone = normalizePhone(input?.phone || "");
    const pass = String(input?.password || "");
    if (name.length < 2 || !/^\+[1-9]\d{7,14}$/.test(phone) || pass.length < 10) {
      throw Object.assign(new Error("تحقق من الاسم ورقم الهاتف وكلمة المرور (١٠ أحرف على الأقل)."), { code: "BAD_REQUEST" });
    }
    if (isSeedIdentifier(phone) || await getAccount(phone, env)) {
      throw Object.assign(new Error("رقم الهاتف مسجل بالفعل. سجّل الدخول باستخدام رقم هاتفك."), { code: "CONFLICT" });
    }
    const newSid = "u_" + makeSid();
    const username = `phone.${phone.slice(1)}`;
    const newUser = {
      id: 10000 + (Date.now() % 9000000),
      openId: "studyflow-user-" + newSid.slice(2, 14),
      name,
      phone,
      username,
      loginMethod: "local",
      role: "user",
      createdAt: new Date(),
      lastSignedIn: new Date(),
    };
    const emptyState = createEmptyStudentState(newUser);
    await saveAccount([phone, username], { sid: newSid, password: pass, user: newUser }, env);
    await saveSession(newSid, emptyState, env);
    authCtx.sid = newSid;
    authCtx.state = emptyState;
    authCtx.setCookie = true;
    return newUser;
  }

  if (proc === "auth.logout" || proc === "auth.deleteAccount") {
    state.loggedIn = false;
    state.dirty = true;
    authCtx.clearCookie = true;
    return { success: true };
  }
  if (proc === "auth.changePassword") return { success: true };

  if (!state.loggedIn) throw Object.assign(new Error("يرجى تسجيل الدخول للمتابعة."), { code: "UNAUTHORIZED" });

  switch (proc) {
    case "studentProfile.get": return state.profile ?? null;
    case "studentProfile.complete": {
      const subjectIds = Array.isArray(input?.subjectIds) ? input.subjectIds : [];
      const prevSel = state.profile?.selection || {};
      const nextSelection = {
        ...prevSel,
        systemId: input?.systemId || prevSel.systemId || "EG_BACCALAUREATE",
        gradeYear: input?.gradeYear || prevSel.gradeYear || "الصف الثاني الثانوي",
        trackId: input?.trackId || prevSel.trackId || "",
        subjectIds,
        teacherChoices: input?.teacherSelections || prevSel.teacherChoices || {},
        courseModes: input?.courseModes || prevSel.courseModes || {},
        customTeacherNames: input?.customTeacherNames || prevSel.customTeacherNames || {},
        customTeacherProfiles: input?.customTeacherProfiles || prevSel.customTeacherProfiles || {},
        teacherSchedules: input?.teacherSchedules || prevSel.teacherSchedules || {},
        teacherScheduleUnfixedSubjectIds: input?.teacherScheduleUnfixedSubjectIds || prevSel.teacherScheduleUnfixedSubjectIds || [],
        learningCourseProgress: prevSel.learningCourseProgress || {},
        setupCoachmarkVersion: 1,
      };
      state.profile = {
        ...(state.profile || {}),
        userId: state.user?.id || 1,
        studentName: input?.studentName || state.user?.name || "طالب StudyFlow",
        phone: input?.phone || state.user?.phone || "",
        educationSystem: input?.systemId || "EG_BACCALAUREATE",
        gradeYear: input?.gradeYear || "الصف الثاني الثانوي",
        track: input?.trackId || "",
        subjectIds,
        subjects: subjectIds,
        teacherSelections: input?.teacherSelections || {},
        selection: nextSelection,
        onboardingCompleted: true,
        completedAt: state.profile?.completedAt || new Date(),
        updatedAt: new Date(),
      };
      for (const sid of subjectIds) {
        const branches = Object.keys(seed.branchChoicesBySubjectBranch?.[sid] || {});
        for (const bid of branches) recomputeSubjectBranchLearning(state, seed, sid, bid);
      }
      state.dirty = true;
      return state.profile;
    }
    case "studentProfile.completeWelcomeGuide":
      if (state.profile?.selection) state.profile.selection.welcomeGuideCompletedAt = new Date().toISOString();
      state.dirty = true;
      return { success: true };
    case "studentProfile.completeProgressPickerGuide":
      if (state.profile?.selection) state.profile.selection.progressPickerGuideCompletedAt = new Date().toISOString();
      state.dirty = true;
      return { success: true };
    case "studentProfile.markMonthlyExamCompleted":
    case "studentProfile.saveMonthlyExamScope":
      if (state.profile) {
        state.profile.selection = { ...(state.profile.selection || {}), ...(input?.selection || {}) };
      }
      state.dirty = true;
      return { success: true, profile: state.profile };
    case "studentProfile.updateTeacherSelection": {
      if (!state.profile) throw Object.assign(new Error("أكمل ملفك الدراسي أولًا."), { code: "NOT_FOUND" });
      const sid = String(input?.subjectId || "");
      const sel = (state.profile.selection = state.profile.selection || {});
      if (input?.courseMode) {
        sel.courseModes = { ...(sel.courseModes || {}), [sid]: input.courseMode };
      }
      if ("teacherId" in (input || {})) {
        const tid = input.teacherId || "__SKIP__";
        sel.teacherChoices = { ...(sel.teacherChoices || {}), [sid]: tid };
        state.profile.teacherSelections = { ...(state.profile.teacherSelections || {}), ...(input.teacherId ? { [sid]: input.teacherId } : {}) };
      }
      if (typeof input?.teacherName === "string") {
        sel.customTeacherNames = { ...(sel.customTeacherNames || {}), [sid]: input.teacherName };
      }
      state.dirty = true;
      return { success: true, profile: state.profile };
    }

    case "dashboard.summary":
      syncDashboardSummary(state);
      return state.dashboardSummary;
    case "dashboard.analytics":
      return state.dashboardAnalytics;

    case "tasks.list": return state.tasks || [];
    case "tasks.create": {
      const now = new Date();
      const rawDue = input?.dueAt ?? input?.dueDate ?? null;
      const created = {
        id: state.nextId++, userId: state.user?.id || 1,
        title: input?.title || "مهمة دراسية جديدة", notes: input?.notes ?? null,
        category: input?.category || "عام", priority: input?.priority || "medium",
        status: "todo", completed: false,
        dueAt: rawDue ? new Date(rawDue) : null,
        goalId: input?.goalId ?? null, bookId: input?.bookId ?? null,
        createdAt: now, updatedAt: now,
      };
      state.tasks = [created, ...(state.tasks || [])];
      syncDashboardSummary(state);
      state.dirty = true;
      return created;
    }
    case "tasks.update": {
      state.tasks = (state.tasks || []).map(t => (t.id === input?.id ? { ...t, ...input, updatedAt: new Date() } : t));
      syncDashboardSummary(state);
      state.dirty = true;
      return state.tasks.find(t => t.id === input?.id) || { success: true };
    }
    case "tasks.toggle": {
      let updated = null;
      const changeId = Date.now();
      state.tasks = (state.tasks || []).map(t => {
        if (t.id !== input?.id) return t;
        state.lastUndoTask = { ...t };
        const nextDone = typeof input?.done === "boolean"
          ? input.done
          : typeof input?.completed === "boolean"
            ? input.completed
            : t.status !== "done";
        updated = { ...t, status: nextDone ? "done" : "todo", completed: nextDone, completedAt: nextDone ? new Date() : null, updatedAt: new Date() };
        return updated;
      });
      syncDashboardSummary(state);
      state.dirty = true;
      return updated ? { ...updated, changeId } : { success: true, changeId };
    }
    case "tasks.delete": {
      const target = (state.tasks || []).find(t => t.id === input?.id);
      if (target) state.lastUndoTask = { ...target };
      state.tasks = (state.tasks || []).filter(t => t.id !== input?.id);
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    }
    case "tasks.undo": {
      if (state.lastUndoTask) {
        const exists = (state.tasks || []).some(t => t.id === state.lastUndoTask.id);
        if (exists) {
          state.tasks = (state.tasks || []).map(t => (t.id === state.lastUndoTask.id ? state.lastUndoTask : t));
        } else {
          state.tasks = [state.lastUndoTask, ...(state.tasks || [])];
        }
        state.lastUndoTask = null;
        syncDashboardSummary(state);
        state.dirty = true;
      }
      return { success: true };
    }
    case "tasks.reportNotCompleted": return { success: true };

    case "goals.list": return state.goals || [];
    case "goals.create": {
      const now = new Date();
      const g = {
        id: state.nextId++, userId: state.user?.id || 1, title: input?.title || "هدف جديد",
        description: input?.description || null, category: input?.category || "دراسة",
        targetValue: input?.targetValue ?? 100, currentValue: input?.currentValue ?? 0,
        unit: input?.unit || "%", color: input?.color || "amber", status: "active",
        targetDate: input?.targetDate ? new Date(input.targetDate) : null, createdAt: now, updatedAt: now,
      };
      state.goals = [g, ...(state.goals || [])];
      syncDashboardSummary(state);
      state.dirty = true;
      return g;
    }
    case "goals.update":
      state.goals = (state.goals || []).map(g => (g.id === input?.id ? { ...g, ...input, updatedAt: new Date() } : g));
      syncDashboardSummary(state);
      state.dirty = true;
      return state.goals.find(g => g.id === input?.id) || { success: true };
    case "goals.setStatus":
      state.goals = (state.goals || []).map(g => (g.id === input?.id ? { ...g, status: input?.status || "completed", updatedAt: new Date() } : g));
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    case "goals.delete":
      state.goals = (state.goals || []).filter(g => g.id !== input?.id);
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };

    case "routines.list": return state.routines || [];
    case "routines.create": {
      const r = {
        id: state.nextId++, title: input?.title || "روتين يومي", period: input?.period || "morning", isActive: true,
        items: (input?.items || []).map((it, idx) => ({ id: state.nextId + idx, title: typeof it === "string" ? it : it.title, completedToday: false, completed: false, isActive: true })),
        createdAt: new Date(),
      };
      state.nextId += 10;
      state.routines = [r, ...(state.routines || [])];
      syncDashboardSummary(state);
      state.dirty = true;
      return r;
    }
    case "routines.update":
      state.routines = (state.routines || []).map(r => (r.id === input?.id ? { ...r, ...input } : r));
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    case "routines.toggleItem":
      state.routines = (state.routines || []).map(r => ({
        ...r,
        items: (r.items || []).map(it => {
          if (it.id !== input?.itemId) return it;
          const next = !(it.completedToday ?? it.completed);
          return { ...it, completedToday: next, completed: next };
        }),
      }));
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    case "routines.delete":
      state.routines = (state.routines || []).filter(r => r.id !== input?.id);
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };

    case "calendar.list": return state.calendar || [];
    case "calendar.create": {
      const ev = {
        id: state.nextId++, title: input?.title || "موعد دراسي", category: input?.category || input?.type || "study",
        startAt: input?.startAt ? new Date(input.startAt) : new Date(), endAt: input?.endAt ? new Date(input.endAt) : null,
        notes: input?.notes || null, createdAt: new Date(),
      };
      state.calendar = [ev, ...(state.calendar || [])];
      syncDashboardSummary(state);
      state.dirty = true;
      return ev;
    }
    case "calendar.update":
      state.calendar = (state.calendar || []).map(ev => (ev.id === input?.id ? { ...ev, ...input } : ev));
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    case "calendar.delete":
      state.calendar = (state.calendar || []).filter(ev => ev.id !== input?.id);
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };

    case "books.list": return state.books || [];
    case "books.detail": {
      const bid = String(input?.id ?? "");
      if (state.bookDetails?.[bid]) return state.bookDetails[bid];
      const base = (state.books || []).find(b => String(b.id) === bid);
      if (base) return { ...base, chapters: base.chapters || [], attachments: base.attachments || [] };
      return state.isSeedAccount ? (seed.bookDetails?.[bid] ? sjDeserialize(seed.bookDetails[bid]) : null) : null;
    }
    case "books.create": {
      const b = {
        id: state.nextId++, title: input?.title || "كتاب جديد", author: input?.author || null,
        subject: input?.subject || "دراسة", totalPages: input?.totalPages ?? 100, coverColor: input?.coverColor || "amber",
        progress: 0, chapterCount: 0, status: "pending", notes: null, chapters: [], attachments: [], createdAt: new Date(),
      };
      state.books = [b, ...(state.books || [])];
      state.bookDetails[String(b.id)] = b;
      syncDashboardSummary(state);
      state.dirty = true;
      return b.id;
    }
    case "books.update": {
      const bid = String(input?.id ?? "");
      state.books = (state.books || []).map(b => (String(b.id) === bid ? { ...b, ...input } : b));
      if (state.bookDetails[bid]) state.bookDetails[bid] = { ...state.bookDetails[bid], ...input };
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    }
    case "books.delete": {
      const bid = String(input?.id ?? "");
      state.books = (state.books || []).filter(b => String(b.id) !== bid);
      delete state.bookDetails[bid];
      syncDashboardSummary(state);
      state.dirty = true;
      return { success: true };
    }
    case "books.addChapter": {
      const bid = String(input?.bookId ?? "");
      const detail = state.bookDetails[bid] || (state.books || []).find(b => String(b.id) === bid);
      if (detail) {
        const ch = { id: state.nextId++, bookId: Number(bid), title: input?.title || "فصل جديد", totalPages: input?.totalPages || 25, completedPages: 0, notes: null };
        detail.chapters = [...(detail.chapters || []), ch];
        detail.chapterCount = detail.chapters.length;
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
      state.dirty = true;
      return { success: true };

    case "learning.get":
      if (!state.profile) throw Object.assign(new Error("أكمل ملفك الدراسي أولًا."), { code: "NOT_FOUND" });
      return { ...state.learning, activeExternalSession: state.activeExternalSession };
    case "learning.activeExternalSession": return state.activeExternalSession;
    case "learning.startExternalSession": {
      state.activeExternalSession = { id: state.nextId++, subjectId: input?.subjectId || "ARB_G2_BAC", branchId: input?.branchId || "", lessonId: input?.lessonNodeId || input?.nodeId || "", startedAt: new Date().toISOString(), status: "active" };
      state.dirty = true;
      return state.activeExternalSession;
    }
    case "learning.finishExternalSession":
      state.activeExternalSession = null;
      state.dirty = true;
      return { success: true, durationMinutes: 25 };

    case "learning.updateLessonLearningState": {
      if (!state.profile) throw Object.assign(new Error("أكمل ملفك الدراسي أولًا."), { code: "NOT_FOUND" });
      const { subjectId, branchId, nodeId, state: nextState } = input || {};
      if (!subjectId || !branchId || !nodeId || !VALID_LESSON_STATES.has(nextState)) {
        throw Object.assign(new Error("بيانات حالة الدرس غير صالحة."), { code: "BAD_REQUEST" });
      }
      const now = new Date().toISOString();
      const sel = (state.profile.selection = state.profile.selection || {});
      const lcp = (sel.learningCourseProgress = sel.learningCourseProgress || {});
      const subRec = (lcp[subjectId] = lcp[subjectId] || {});
      const branches = (subRec.branches = subRec.branches || {});
      const brRec = (branches[branchId] = branches[branchId] || {});
      brRec.lessonStates = { ...(brRec.lessonStates || {}), [nodeId]: { state: nextState, source: "student_self_report", updatedAt: now } };
      brRec.lessonStateModelVersion = 2;
      brRec.updatedAt = now;
      subRec.updatedAt = now;
      recomputeSubjectBranchLearning(state, seed, subjectId, branchId);
      state.dirty = true;
      return { success: true, state: nextState, updatedAt: now, taskReconciliation: { resolvedCount: 0, questionsCreated: 0, unchangedCount: 0 } };
    }

    case "learning.updateBranchFrontier": {
      if (!state.profile) throw Object.assign(new Error("أكمل ملفك الدراسي أولًا."), { code: "NOT_FOUND" });
      const { subjectId, branchId, studentFrontierId, teacherTeachingFrontierId, schoolClassFrontierId } = input || {};
      if (!subjectId || !branchId) {
        throw Object.assign(new Error("حدد المادة والفرع أولًا."), { code: "BAD_REQUEST" });
      }
      const now = new Date().toISOString();
      const sel = (state.profile.selection = state.profile.selection || {});
      const lcp = (sel.learningCourseProgress = sel.learningCourseProgress || {});
      const subRec = (lcp[subjectId] = lcp[subjectId] || {});
      const branches = (subRec.branches = subRec.branches || {});
      const prev = branches[branchId] || {};
      const nextRec = {
        ...prev,
        subjectId,
        lastCompletedLessonId: studentFrontierId !== undefined ? studentFrontierId : (prev.lastCompletedLessonId ?? "__UNKNOWN__"),
        ...(studentFrontierId !== undefined ? { studentFrontierConfirmedAt: now, lessonStateModelVersion: 2 } : {}),
        teacherTeachingFrontierId: teacherTeachingFrontierId !== undefined ? teacherTeachingFrontierId : (prev.teacherTeachingFrontierId ?? "__UNKNOWN__"),
        ...(teacherTeachingFrontierId !== undefined ? { teacherFrontierConfirmedAt: now } : {}),
        schoolClassFrontierId: schoolClassFrontierId !== undefined ? schoolClassFrontierId : (prev.schoolClassFrontierId ?? "__UNKNOWN__"),
        ...(schoolClassFrontierId !== undefined ? { schoolFrontierConfirmedAt: now } : {}),
        updatedAt: now,
      };
      branches[branchId] = nextRec;
      subRec.updatedAt = now;
      const learningGap = recomputeSubjectBranchLearning(state, seed, subjectId, branchId);
      state.dirty = true;
      return {
        success: true,
        record: nextRec,
        learningGap,
        savedStudent: studentFrontierId !== undefined,
        savedTeacher: teacherTeachingFrontierId !== undefined || schoolClassFrontierId !== undefined,
      };
    }

    case "study.saveSubjectLessonProgress": {
      if (!state.profile) throw Object.assign(new Error("أكمل ملفك الدراسي أولًا."), { code: "NOT_FOUND" });
      const sel = (state.profile.selection = state.profile.selection || {});
      const slp = (sel.subjectLessonProgress = sel.subjectLessonProgress || {});
      const sid = String(input?.subjectId || "");
      const lid = String(input?.nodeId || input?.lessonId || "");
      if (sid && lid) {
        slp[sid] = slp[sid] || {};
        slp[sid][lid] = { ...(slp[sid][lid] || {}), ...(input || {}), updatedAt: new Date().toISOString() };
      }
      state.dirty = true;
      return { success: true };
    }

    case "plans.currentDaily":
      return state.currentDailyPlan || { plan: null, generatedAt: null, needsRefresh: false, sourceFingerprint: null, dailyMinutes: 120, taskCount: 0 };
    case "plans.list": return state.plansList || [];
    case "plans.generationProgress": return null;
    case "plans.ensureDaily":
      if (state.profile?.subjectIds?.length && state.currentDailyPlan?.plan) {
        state.currentDailyPlan = { ...state.currentDailyPlan, generatedAt: new Date(), needsRefresh: false };
      }
      state.dirty = true;
      return state.currentDailyPlan;
    case "plans.approve":
      if (state.currentDailyPlan?.plan) state.currentDailyPlan.plan.status = "approved";
      state.dirty = true;
      return { success: true, plan: state.currentDailyPlan?.plan };
    case "plans.delete":
      state.plansList = (state.plansList || []).filter(p => p.id !== input?.id);
      state.dirty = true;
      return { success: true };
    case "plans.deleteAll":
      state.plansList = [];
      state.currentDailyPlan = { plan: null, generatedAt: null, needsRefresh: false, sourceFingerprint: null, dailyMinutes: 120, taskCount: 0 };
      state.dirty = true;
      return { success: true };

    case "ai.inbox": return state.aiInbox || { items: [], unreadCount: 0 };
    case "ai.capabilities": return state.aiCapabilities || { youtubeMonitoring: false, teacherVideoAnalysis: false, proactiveInbox: true };
    case "ai.activity": return state.aiActivity || { active: [], recent: [] };
    case "ai.history": return state.aiHistory || [];
    case "ai.markInboxMessageRead":
      if (state.aiInbox?.items) {
        state.aiInbox.items = state.aiInbox.items.map(m => (m.id === input?.messageId ? { ...m, readAt: new Date(), read: true, isRead: true } : m));
        state.aiInbox.unreadCount = state.aiInbox.items.filter(m => !m.readAt && !m.read && !m.isRead).length;
      }
      state.dirty = true;
      return { success: true };
    case "ai.respondToInboxMessage":
    case "ai.reconcileCurriculumTasks": return { success: true, resolvedCount: 0, questionsCreated: 0 };
    case "ai.threads":
    case "ai.threads.list": return state.aiThreads || [];
    case "ai.threads.save": {
      const existing = (state.aiThreads || []).filter(t => t.clientId !== input?.clientId && t.id !== input?.clientId);
      const saved = { id: input?.clientId || makeSid(), clientId: input?.clientId || makeSid(), title: input?.title || "محادثة دراسية", messages: input?.messages || [], updatedAt: Date.now() };
      state.aiThreads = [saved, ...existing].slice(0, 30);
      state.dirty = true;
      return saved;
    }
    case "ai.threads.delete":
      state.aiThreads = (state.aiThreads || []).filter(t => t.clientId !== input?.clientId && t.id !== input?.clientId);
      state.dirty = true;
      return { success: true };
    case "ai.chat": {
      const lastMsg = Array.isArray(input?.messages) ? input.messages[input.messages.length - 1]?.content : input?.message || "";
      const reply = buildOperationalReply(state, lastMsg);
      return { reply, content: reply, message: reply };
    }

    case "teacherClassFollowups.due": return state.followups || [];
    case "teacherClassFollowups.complete":
    case "teacherClassFollowups.snooze": return { success: true };

    case "teacherDirectory.list": {
      const sid = input?.subjectId || "ARB_G2_BAC";
      const raw = seed.teacherDirectoryBySubject?.[sid];
      return raw ? sjDeserialize(raw) : [];
    }
    case "teacherDirectory.facts":
      return { state: "insufficient_evidence", facts: null };
    case "teacherDirectory.discover":
      return { found: false, availableModes: [], confidence: "low", evidence: [] };
    case "teachers.recommendReviews": return { recommendations: [], matchedCount: 0 };
    case "teachers.acceptAlternativeReview":
    case "teachers.declineAlternativeReview": return { success: true };

    case "reminders.settings":
      return state.remindersSettings || { enabled: false, dailyTime: "20:00", timezone: "", nextExecutionAt: null, lastSentAt: null };
    case "reminders.notifications": return state.remindersNotifications || [];
    case "reminders.configure": {
      const enabled = Boolean(input?.enabled);
      const nextExec = enabled ? new Date(Date.now() + 86_400_000) : null;
      state.remindersSettings = {
        ...state.remindersSettings,
        ...(input || {}),
        enabled,
        nextExecutionAt: nextExec,
      };
      state.dirty = true;
      return state.remindersSettings;
    }
    case "reminders.markRead": return { success: true };

    case "notes.list": return state.notes || [];
    case "progress.list": return state.progressList || [];
    case "progress.summary": return state.progressSummary || { totalMinutes: 0, streakDays: 0, sessionsCount: 0 };
    default:
      if (state.isSeedAccount) return deserializeSnap(seed, proc);
      if (/\.(list|history|due|notifications)$/.test(proc)) return [];
      return null;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/__preview_seed.json") return new Response("Not Found", { status: 404 });

    const seed = await loadSeed(request, env);

    if (url.pathname === "/api/system/time") {
      return new Response(JSON.stringify({ ...(seed.systemTime || {}), serverTime: new Date().toISOString(), timeZone: "Africa/Cairo" }), {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      });
    }

    if (url.pathname === "/api/assistant/stream" && request.method === "POST") {
      const cookies = parseCookies(request.headers.get("cookie") || "");
      const state = await loadSession(cookies[COOKIE_NAME], env, seed);
      if (!state.loggedIn) {
        return new Response(JSON.stringify({ error: "يرجى تسجيل الدخول للمتابعة." }), { status: 401, headers: { "content-type": "application/json; charset=utf-8" } });
      }
      let body = {};
      try { body = await request.json(); } catch {}
      const msgs = Array.isArray(body?.messages) ? body.messages : [];
      const lastUser = [...msgs].reverse().find(m => m?.role === "user")?.content || "";
      const fullReply = buildOperationalReply(state, lastUser);
      const chunks = fullReply.match(/.{1,18}(\s|$)|\S+/g) || [fullReply];
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          for (const token of chunks) controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token })}\n\n`));
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        },
      });
      return new Response(stream, { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform" } });
    }

    if (url.pathname.startsWith("/api/trpc/")) {
      const cookies = parseCookies(request.headers.get("cookie") || "");
      const initialSid = cookies[COOKIE_NAME] || null;
      const initialState = await loadSession(initialSid, env, seed);
      const authCtx = {
        sid: initialSid,
        state: initialState,
        setCookie: false,
        clearCookie: false,
      };
      const procList = url.pathname.slice("/api/trpc/".length).split(",");
      const isBatch = url.searchParams.get("batch") === "1";

      let rawInputs = {};
      if (request.method === "GET") {
        const inputParam = url.searchParams.get("input");
        if (inputParam) {
          try { const parsed = JSON.parse(inputParam); rawInputs = isBatch ? parsed : { "0": parsed }; } catch {}
        }
      } else {
        try { const bodyJson = await request.json(); rawInputs = isBatch ? bodyJson : { "0": bodyJson }; } catch {}
      }

      const results = [];
      let httpStatus = 200;
      for (let i = 0; i < procList.length; i++) {
        const proc = procList[i];
        const rawEntry = rawInputs[String(i)];
        const decodedInput = rawEntry !== undefined
          ? (rawEntry && typeof rawEntry === "object" && ("json" in rawEntry || "meta" in rawEntry) ? sjDeserialize(rawEntry) : rawEntry)
          : undefined;
        try {
          const out = await handleProcedure(proc, decodedInput, authCtx, env, seed);
          results.push({ result: { data: sjSerialize(out) } });
        } catch (err) {
          const code = err?.code || "INTERNAL_SERVER_ERROR";
          const status = code === "UNAUTHORIZED" ? 401 : code === "BAD_REQUEST" ? 400 : code === "CONFLICT" ? 409 : code === "NOT_FOUND" ? 404 : 500;
          if (!isBatch) httpStatus = status;
          results.push({
            error: sjSerialize({
              message: err?.message || "حدث خطأ غير متوقع",
              code: code === "UNAUTHORIZED" ? -32001 : -32600,
              data: { code, httpStatus: status, path: proc },
            }),
          });
        }
      }

      if (authCtx.state?.dirty && authCtx.sid) {
        authCtx.state.dirty = false;
        await saveSession(authCtx.sid, authCtx.state, env);
      }

      const headers = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      if (authCtx.clearCookie) {
        headers.append("set-cookie", `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
      } else if (authCtx.setCookie && authCtx.sid) {
        headers.append("set-cookie", `${COOKIE_NAME}=${encodeURIComponent(authCtx.sid)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`);
      }
      return new Response(JSON.stringify(isBatch ? results : results[0]), { status: httpStatus, headers });
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("StudyFlow Preview Edge Worker running", { status: 200 });
  },
};

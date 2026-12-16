import { randomBytes, scryptSync } from "node:crypto";
import mysql from "mysql2/promise";

const DEV_DB_DEFAULT = "mysql://root:test-password@127.0.0.1:3306/studyflow_dev";
const DEV_STUDENT_OPEN_ID = "local_dev_student_omar";
const DEV_STUDENT_USERNAME = process.env.STUDYFLOW_DEV_STUDENT_USERNAME || "omar.student";
const DEV_STUDENT_EMAIL = process.env.STUDYFLOW_DEV_STUDENT_EMAIL || "student@studyflow.local";
const DEV_STUDENT_PHONE = process.env.STUDYFLOW_DEV_STUDENT_PHONE || "+201012345678";
const DEV_STUDENT_PASSWORD = process.env.STUDYFLOW_DEV_STUDENT_PASSWORD || "StudyFlow2026!";

function hashLocalPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export async function seedDevStudent() {
  const databaseUrl = process.env.DATABASE_URL || DEV_DB_DEFAULT;
  const conn = await mysql.createConnection(databaseUrl);

  try {
    const [existingUsers] = await conn.query(
      "SELECT id FROM `users` WHERE openId = ? OR username = ? LIMIT 1",
      [DEV_STUDENT_OPEN_ID, DEV_STUDENT_USERNAME],
    );

    let userId;
    const passwordHash = hashLocalPassword(DEV_STUDENT_PASSWORD);

    if (Array.isArray(existingUsers) && existingUsers.length > 0) {
      userId = existingUsers[0].id;
      await conn.query(
        `UPDATE \`users\`
         SET openId = ?, name = ?, email = ?, phone = ?, username = ?, passwordHash = ?, loginMethod = 'local', role = 'user', lastSignedIn = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          DEV_STUDENT_OPEN_ID,
          "عمر أحمد",
          DEV_STUDENT_EMAIL,
          DEV_STUDENT_PHONE,
          DEV_STUDENT_USERNAME,
          passwordHash,
          userId,
        ],
      );
    } else {
      const [insertRes] = await conn.query(
        `INSERT INTO \`users\` (openId, name, email, loginMethod, phone, username, passwordHash, sessionVersion, role, lastSignedIn)
         VALUES (?, ?, ?, 'local', ?, ?, ?, 1, 'user', CURRENT_TIMESTAMP)`,
        [
          DEV_STUDENT_OPEN_ID,
          "عمر أحمد",
          DEV_STUDENT_EMAIL,
          DEV_STUDENT_PHONE,
          DEV_STUDENT_USERNAME,
          passwordHash,
        ],
      );
      userId = insertRes.insertId;
    }

    const nowIso = new Date().toISOString();
    const subjectIds = ["ARB_G2_BAC", "ENG1_G2_BAC", "HIS_G2_BAC", "PROG_AI_G2_BAC"];
    const subjectNames = [
      "اللغة العربية",
      "اللغة الإنجليزية",
      "التاريخ",
      "البرمجة والذكاء الاصطناعي",
    ];
    const teacherSelections = {
      ARB_G2_BAC: "T_AR_MOHAMED_SALAH",
      ENG1_G2_BAC: "T_EN_MAHMOUD_RADWAN",
      HIS_G2_BAC: "T_HIS_AHMED_GHONIEM",
      PROG_AI_G2_BAC: "T_PROG_IMAD_SHARAF",
    };

    const selection = {
      setupCoachmarkVersion: 1,
      packageVersion: "2026-11-21-no-design",
      systemId: "EG_BACCALAUREATE",
      academicYear: "2026/2027",
      gradeYear: "الصف الثاني الثانوي – دفعة 2027",
      gradeId: "G11_EQ_G2",
      trackId: "BAC_ENG_CS",
      electiveSubjectId: "PROG_AI_G2_BAC",
      subjectIds,
      teacherChoices: teacherSelections,
      courseModes: {
        ARB_G2_BAC: "online",
        ENG1_G2_BAC: "online",
        HIS_G2_BAC: "online",
        PROG_AI_G2_BAC: "online",
      },
      teacherSchedules: {
        ARB_G2_BAC: [
          { dayOfWeek: 6, startTime: "17:00" },
          { dayOfWeek: 2, startTime: "18:30" },
        ],
        ENG1_G2_BAC: [{ dayOfWeek: 0, startTime: "19:00" }],
        HIS_G2_BAC: [{ dayOfWeek: 3, startTime: "17:30" }],
        PROG_AI_G2_BAC: [{ dayOfWeek: 4, startTime: "20:00" }],
      },
      teacherScheduleUnfixedSubjectIds: ["PROG_AI_G2_BAC"],
      teacherAccessRequirements: {
        ARB_G2_BAC: "homework_and_exam",
        ENG1_G2_BAC: "homework_only",
        HIS_G2_BAC: "exam_only",
        PROG_AI_G2_BAC: "none",
      },
      teacherHomeworkPolicy: {
        ARB_G2_BAC: "yes",
        ENG1_G2_BAC: "yes",
        HIS_G2_BAC: "varies",
        PROG_AI_G2_BAC: "no",
      },
      learningCourseProgress: {
        ARB_G2_BAC: {
          branches: {
            ARB_NAHW: { lastCompletedLessonId: "ARB_U1_N2", lessonStateModelVersion: 1 },
            ARB_BALAGHA: { lastCompletedLessonId: "ARB_C04_KHABARI_ENSHAEI", lessonStateModelVersion: 1 },
            ARB_TEXTS: { lastCompletedLessonId: "ARB_U1_L2", lessonStateModelVersion: 1 },
            ARB_EXPRESSION: { lastCompletedLessonId: "__NOT_STARTED__", lessonStateModelVersion: 1 },
          },
        },
        ENG1_G2_BAC: {
          branches: {
            "ENG1_G2_BAC:Living Well in a Complex World": {
              lastCompletedLessonId: "ENG_U1_SEC_A_T2",
              lessonStateModelVersion: 1,
            },
          },
        },
        HIS_G2_BAC: {
          branches: {
            "HIS_G2_BAC:مصر بين الماضي والحاضر": {
              lastCompletedLessonId: "HIS_U1_L1",
              lessonStateModelVersion: 1,
            },
          },
        },
        PROG_AI_G2_BAC: {
          branches: {
            "PROG_AI_G2_BAC:تكنولوجيا المعلومات والمجتمع": {
              lastCompletedLessonId: "PROG_1_2",
              lessonStateModelVersion: 1,
            },
          },
        },
      },
      welcomeGuideCompletedAt: nowIso,
      progressPickerGuideCompletedAt: nowIso,
    };

    const [existingProfile] = await conn.query(
      "SELECT id FROM `studentProfiles` WHERE userId = ? LIMIT 1",
      [userId],
    );
    if (Array.isArray(existingProfile) && existingProfile.length > 0) {
      await conn.query(
        `UPDATE \`studentProfiles\`
         SET studentName = ?, educationSystem = 'baccalaureate', gradeYear = ?, track = ?,
             subjectsJson = ?, teacherSelectionsJson = ?, selectionJson = ?,
             backlogJson = ?, obstacle = ?, completedAt = COALESCE(completedAt, CURRENT_TIMESTAMP)
         WHERE userId = ?`,
        [
          "عمر أحمد",
          "الصف الثاني الثانوي – دفعة 2027",
          "الهندسة وعلوم الحاسب",
          JSON.stringify(subjectNames),
          JSON.stringify(teacherSelections),
          JSON.stringify(selection),
          JSON.stringify({ ARB_G2_BAC: 2, ENG1_G2_BAC: 1 }),
          "تنظيم المتأخرات قبل الامتحانات الشهرية",
          userId,
        ],
      );
    } else {
      await conn.query(
        `INSERT INTO \`studentProfiles\`
         (userId, studentName, educationSystem, gradeYear, track, subjectsJson, teacherSelectionsJson, selectionJson, backlogJson, obstacle, completedAt)
         VALUES (?, ?, 'baccalaureate', ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [
          userId,
          "عمر أحمد",
          "الصف الثاني الثانوي – دفعة 2027",
          "الهندسة وعلوم الحاسب",
          JSON.stringify(subjectNames),
          JSON.stringify(teacherSelections),
          JSON.stringify(selection),
          JSON.stringify({ ARB_G2_BAC: 2, ENG1_G2_BAC: 1 }),
          "تنظيم المتأخرات قبل الامتحانات الشهرية",
        ],
      );
    }

    // Seed all 7 canonical lesson progress states faithfully across real catalog nodes
    const canonicalSeeds = [
      {
        subjectId: "ARB_G2_BAC",
        branchId: "ARB_NAHW",
        nodeId: "ARB_U1_N1",
        state: "confirmed_mastery",
        legacyState: "completed",
        homeworkCompleted: true,
        examPassed: true,
        masteryConfirmed: true,
        blockerReason: null,
      },
      {
        subjectId: "ARB_G2_BAC",
        branchId: "ARB_NAHW",
        nodeId: "ARB_U1_N2",
        state: "completed",
        legacyState: "completed",
        homeworkCompleted: true,
        examPassed: false,
        masteryConfirmed: false,
        blockerReason: null,
      },
      {
        subjectId: "ARB_G2_BAC",
        branchId: "ARB_NAHW",
        nodeId: "ARB_U2_N1",
        state: "awaiting_homework",
        legacyState: "needs_review",
        homeworkCompleted: false,
        examPassed: false,
        masteryConfirmed: false,
        blockerReason: null,
      },
      {
        subjectId: "ARB_G2_BAC",
        branchId: "ARB_BALAGHA",
        nodeId: "ARB_C04_KHABARI_ENSHAEI",
        state: "awaiting_exam",
        legacyState: "watched_only",
        homeworkCompleted: true,
        examPassed: false,
        masteryConfirmed: false,
        blockerReason: null,
      },
      {
        subjectId: "ARB_G2_BAC",
        branchId: "ARB_TEXTS",
        nodeId: "ARB_U1_L2",
        state: "in_progress",
        legacyState: "watched_only",
        homeworkCompleted: false,
        examPassed: false,
        masteryConfirmed: false,
        blockerReason: null,
      },
      {
        subjectId: "ARB_G2_BAC",
        branchId: "ARB_EXPRESSION",
        nodeId: "ARB_EXP_U1_INFO_PARAGRAPH",
        state: "not_started",
        legacyState: "not_started",
        homeworkCompleted: false,
        examPassed: false,
        masteryConfirmed: false,
        blockerReason: null,
      },
      {
        subjectId: "ENG1_G2_BAC",
        branchId: "ENG1_G2_BAC:Living Well in a Complex World",
        nodeId: "ENG_U1_SEC_B_T1",
        state: "blocked",
        legacyState: "blocked",
        homeworkCompleted: false,
        examPassed: false,
        masteryConfirmed: false,
        blockerReason: "يحتاج مراجعة مفردات الوحدة قبل المتابعة",
      },
      {
        subjectId: "PROG_AI_G2_BAC",
        branchId: "PROG_AI_G2_BAC:تكنولوجيا المعلومات والمجتمع",
        nodeId: "PROG_1_2",
        state: "completed",
        legacyState: "completed",
        homeworkCompleted: true,
        examPassed: true,
        masteryConfirmed: false,
        blockerReason: null,
      },
    ];

    for (const item of canonicalSeeds) {
      await conn.query(
        `INSERT INTO \`lessonProgressRecords\`
         (userId, subjectId, branchId, nodeId, state, legacyState, homeworkCompleted, examPassed, masteryConfirmed, blockerReason, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'seed_dev_student')
         ON DUPLICATE KEY UPDATE
           branchId = VALUES(branchId),
           state = VALUES(state),
           legacyState = VALUES(legacyState),
           homeworkCompleted = VALUES(homeworkCompleted),
           examPassed = VALUES(examPassed),
           masteryConfirmed = VALUES(masteryConfirmed),
           blockerReason = VALUES(blockerReason),
           source = 'seed_dev_student'`,
        [
          userId,
          item.subjectId,
          item.branchId,
          item.nodeId,
          item.state,
          item.legacyState,
          item.homeworkCompleted ? 1 : 0,
          item.examPassed ? 1 : 0,
          item.masteryConfirmed ? 1 : 0,
          item.blockerReason,
        ],
      );
    }

    // Seed idempotent goals & tasks
    const [existingGoals] = await conn.query("SELECT id FROM `goals` WHERE userId = ? LIMIT 1", [userId]);
    let primaryGoalId = null;
    if (!Array.isArray(existingGoals) || existingGoals.length === 0) {
      const [gRes] = await conn.query(
        `INSERT INTO \`goals\` (userId, title, description, kind, category, color, status, sortOrder)
         VALUES (?, ?, ?, 'short', 'اللغة العربية', 'gold', 'active', 0)`,
        [userId, "إنهاء وحدة النحو الثانية والبلاغة", "تثبيت الفهم بالتدريبات قبل التقييم الشهري"],
      );
      primaryGoalId = gRes.insertId;
    } else {
      primaryGoalId = existingGoals[0].id;
    }

    const [existingTasks] = await conn.query("SELECT id FROM `tasks` WHERE userId = ? LIMIT 1", [userId]);
    if (!Array.isArray(existingTasks) || existingTasks.length === 0) {
      const todayDue = new Date();
      todayDue.setHours(20, 0, 0, 0);
      const tomorrowDue = new Date(Date.now() + 86400_000);
      tomorrowDue.setHours(19, 0, 0, 0);

      await conn.query(
        `INSERT INTO \`tasks\` (userId, goalId, title, notes, category, priority, estimatedMinutes, status, dueAt)
         VALUES
         (?, ?, 'مذاكرة الممنوع من الصرف وحل الواجب [SIE:ARB_G2_BAC:ARB_U2_N1]', 'مراجعة علل المنع وتطبيق 15 جملة', 'اللغة العربية', 'high', 45, 'todo', ?),
         (?, ?, 'مراجعة مفردات الوحدة الأولى وتفكيك العائق [SIE:ENG1_G2_BAC:ENG_U1_SEC_B_T1]', 'التركيز على Vocabulary وReading & Skills', 'اللغة الإنجليزية', 'high', 35, 'todo', ?),
         (?, ?, 'تطبيق الإيجاز في البلاغة وحل أسئلة الامتحان التجريبي [SIE:ARB_G2_BAC:ARB_C18_IJAZ]', 'التأكد من جاهزية الدرس للاختبار', 'اللغة العربية', 'medium', 30, 'todo', ?),
         (?, ?, 'مراجعة درس كيف يعمل الذكاء الاصطناعي [SIE:PROG_AI_G2_BAC:PROG_1_2]', 'تم الانتهاء من التطبيق', 'البرمجة والذكاء الاصطناعي', 'low', 25, 'done', ?)`,
        [
          userId, primaryGoalId, todayDue,
          userId, primaryGoalId, todayDue,
          userId, primaryGoalId, tomorrowDue,
          userId, primaryGoalId, todayDue,
        ],
      );
    }

    // Pending AI approval proposal (human-in-the-loop demonstration)
    const [existingProposals] = await conn.query(
      "SELECT id FROM `aiApprovalProposals` WHERE userId = ? AND status = 'pending' LIMIT 1",
      [userId],
    );
    if (!Array.isArray(existingProposals) || existingProposals.length === 0) {
      const proposalPayload = {
        kind: "create_task",
        title: "تثبيت مراجعة الإطناب والإيجاز قبل اختبار العربي",
        notes: "مقترح تشغيلي لإنشاء مهمة مراجعة قصيرة بناءً على الدروس المعلّقة قبل الامتحان.",
        category: "اللغة العربية",
        priority: "high",
        estimatedMinutes: 30,
        dueAt: new Date(Date.now() + 86400_000).toISOString(),
      };
      await conn.query(
        `INSERT INTO \`aiApprovalProposals\` (userId, proposalType, title, rationale, impactSummary, payloadJson, status)
         VALUES (?, 'create_task', ?, ?, ?, ?, 'pending')`,
        [
          userId,
          "إضافة مهمة تثبيت البلاغة قبل الاختبار",
          "رصد المساعد درسًا في حالة «في انتظار الاختبار» مع وجود فجوة مراجعة قبل جدول الشهر.",
          "سيُضيف مهمة 30 دقيقة في قائمة المهام عند موافقتك.",
          JSON.stringify(proposalPayload),
        ],
      );
    }

    // Seed structured note
    const [existingNotes] = await conn.query(
      "SELECT id FROM `studyNotes` WHERE userId = ? LIMIT 1",
      [userId],
    );
    if (!Array.isArray(existingNotes) || existingNotes.length === 0) {
      await conn.query(
        `INSERT INTO \`studyNotes\` (userId, title, content, template, tags, isPinned)
         VALUES (?, ?, ?, 'sq3r', ?, 1)`,
        [
          userId,
          "ملخص قواعد الممنوع من الصرف",
          "صيغة منتهى الجموع + الأسماء المختومة بألف التأنيث المقصورة أو الممدودة + الأعلام الأعجمية.",
          "النحو,المراجعة",
        ],
      );
    }

    // Guardian read-only settings
    await conn.query(
      `INSERT INTO \`guardianShareSettings\`
       (userId, enabled, guardianLabel, showTaskCompletion, showExamDates, showCurriculumProgress, showScheduleConsistency)
       VALUES (?, 1, 'ولي أمر عمر', 1, 1, 1, 1)
       ON DUPLICATE KEY UPDATE
         enabled = 1,
         guardianLabel = 'ولي أمر عمر'`,
      [userId],
    );

    // Seed idempotent upcoming student-added calendar exam so /exams displays confirmed vs estimated clearly
    const [existingCalendarExams] = await conn.query(
      "SELECT id FROM `calendarEvents` WHERE userId = ? AND type = 'event' AND (title LIKE '%امتحان%' OR title LIKE '%اختبار%') AND startAt >= NOW() LIMIT 1",
      [userId],
    );
    if (!Array.isArray(existingCalendarExams) || existingCalendarExams.length === 0) {
      const examStart = new Date(Date.now() + 5 * 86400_000);
      examStart.setUTCHours(8, 0, 0, 0);
      const examEnd = new Date(examStart.getTime() + 90 * 60_000);
      await conn.query(
        `INSERT INTO \`calendarEvents\` (userId, title, type, startAt, endAt, allDay, color)
         VALUES (?, ?, 'event', ?, ?, 0, 'gold')`,
        [userId, "اختبار اللغة العربية الشهري — الوحدة الثانية والبلاغة", examStart, examEnd],
      );
    }

    // Working .ics Calendar feed connection
    await conn.query(
      `INSERT INTO \`integrationConnections\`
       (userId, providerKey, status, enabled, permissionsJson, configMetaJson, lastSyncAt)
       VALUES (?, 'calendar_ics_feed', 'connected', 1, ?, ?, CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE
         status = 'connected',
         enabled = 1,
         revokedAt = NULL`,
      [
        userId,
        JSON.stringify(["read:calendar", "read:tasks", "export:ics"]),
        JSON.stringify({ tokenVersion: 1 }),
      ],
    );

    console.log(
      JSON.stringify(
        {
          status: "seeded",
          classification: "TEMPORARY DEVELOPMENT ONLY",
          userId,
          loginIdentifiers: [DEV_STUDENT_USERNAME, DEV_STUDENT_PHONE],
          track: "BAC_ENG_CS",
          subjects: subjectIds,
        },
        null,
        2,
      ),
    );
  } finally {
    await conn.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seedDevStudent().catch(error => {
    console.error("[seed-dev-student] Failed:", error);
    process.exit(1);
  });
}

import {
  boolean,
  foreignKey,
  index,
  int,
  mediumtext,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/** هوية المستخدم التي يزوّدها نظام الدخول. */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  phone: varchar("phone", { length: 20 }),
  username: varchar("username", { length: 80 }),
  passwordHash: varchar("passwordHash", { length: 255 }),
  sessionVersion: int("sessionVersion").default(0).notNull(),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
}, table => [
  uniqueIndex("users_username_unique").on(table.username),
]);

export const studentProfiles = mysqlTable(
  "studentProfiles",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
    studentName: varchar("studentName", { length: 120 }).notNull(),
    educationSystem: mysqlEnum("educationSystem", ["baccalaureate", "general_secondary", "other"]).notNull(),
    gradeYear: varchar("gradeYear", { length: 40 }).notNull(),
    track: varchar("track", { length: 100 }).notNull(),
    subjectsJson: text("subjectsJson").notNull(),
    teacherSelectionsJson: text("teacherSelectionsJson").notNull(),
    selectionJson: mediumtext("selectionJson"),
    backlogJson: text("backlogJson").notNull(),
    obstacle: varchar("obstacle", { length: 600 }).notNull(),
    completedAt: timestamp("completedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("student_profiles_user_idx").on(table.userId)]
);

export const goals = mysqlTable(
  "goals",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    parentGoalId: int("parentGoalId"),
    title: varchar("title", { length: 180 }).notNull(),
    description: text("description"),
    kind: mysqlEnum("kind", ["short", "long"]).default("short").notNull(),
    category: varchar("category", { length: 80 }).default("شخصي").notNull(),
    color: varchar("color", { length: 20 }).default("violet").notNull(),
    targetDate: timestamp("targetDate"),
    status: mysqlEnum("status", ["active", "completed", "paused"])
      .default("active")
      .notNull(),
    sortOrder: int("sortOrder").default(0).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("goals_user_status_idx").on(table.userId, table.status),
    index("goals_user_parent_idx").on(table.userId, table.parentGoalId),
    foreignKey({ columns: [table.parentGoalId], foreignColumns: [table.id], name: "goals_parent_goal_fk" }).onDelete("set null"),
  ]
);

export const books = mysqlTable(
  "books",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    author: varchar("author", { length: 140 }),
    subject: varchar("subject", { length: 100 }).default("دراسة").notNull(),
    coverColor: varchar("coverColor", { length: 20 }).default("violet").notNull(),
    totalPages: int("totalPages").default(0).notNull(),
    completedPages: int("completedPages").default(0).notNull(),
    status: mysqlEnum("status", ["planned", "reading", "completed"])
      .default("planned")
      .notNull(),
    notes: text("notes"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("books_user_status_idx").on(table.userId, table.status)]
);

export const bookChapters = mysqlTable(
  "bookChapters",
  {
    id: int("id").autoincrement().primaryKey(),
    bookId: int("bookId").notNull().references(() => books.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    sortOrder: int("sortOrder").default(0).notNull(),
    totalPages: int("totalPages").default(0).notNull(),
    completedPages: int("completedPages").default(0).notNull(),
    status: mysqlEnum("status", ["not_started", "in_progress", "completed"])
      .default("not_started")
      .notNull(),
    notes: text("notes"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("chapters_book_sort_idx").on(table.bookId, table.sortOrder)]
);

export const libraryAttachments = mysqlTable(
  "libraryAttachments",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    bookId: int("bookId").notNull().references(() => books.id, { onDelete: "cascade" }),
    chapterId: int("chapterId").references(() => bookChapters.id, { onDelete: "cascade" }),
    fileName: varchar("fileName", { length: 255 }).notNull(),
    fileKey: varchar("fileKey", { length: 512 }).notNull(),
    fileUrl: text("fileUrl").notNull(),
    mimeType: varchar("mimeType", { length: 160 }).notNull(),
    sizeBytes: int("sizeBytes").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("attachments_user_book_idx").on(table.userId, table.bookId),
    index("attachments_chapter_idx").on(table.chapterId),
  ]
);

export const tasks = mysqlTable(
  "tasks",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    goalId: int("goalId").references(() => goals.id, { onDelete: "set null" }),
    bookId: int("bookId").references(() => books.id, { onDelete: "set null" }),
    title: varchar("title", { length: 220 }).notNull(),
    notes: text("notes"),
    category: varchar("category", { length: 80 }).default("عام").notNull(),
    priority: mysqlEnum("priority", ["low", "medium", "high"])
      .default("medium")
      .notNull(),
    estimatedMinutes: int("estimatedMinutes"),
    status: mysqlEnum("status", ["todo", "done"])
      .default("todo")
      .notNull(),
    dueAt: timestamp("dueAt"),
    completedAt: timestamp("completedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("tasks_user_status_due_idx").on(table.userId, table.status, table.dueAt),
    index("tasks_goal_idx").on(table.goalId),
  ]
);

export const taskChangeLogs = mysqlTable(
  "taskChangeLogs",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    previousStatus: mysqlEnum("previousStatus", ["todo", "done"]).notNull(),
    previousCompletedAt: timestamp("previousCompletedAt"),
    nextStatus: mysqlEnum("nextStatus", ["todo", "done"]).notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("task_changes_user_created_idx").on(table.userId, table.createdAt)]
);

/** خطوات قصيرة تشرح تنفيذ المهمة الكبيرة وتعرض تقدمها. */
export const taskSubtasks = mysqlTable(
  "taskSubtasks",
  {
    id: int("id").autoincrement().primaryKey(),
    taskId: int("taskId").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 220 }).notNull(),
    isCompleted: boolean("isCompleted").default(false).notNull(),
    sortOrder: int("sortOrder").default(0).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("task_subtasks_task_sort_idx").on(table.taskId, table.sortOrder)]
);

export const routines = mysqlTable(
  "routines",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    period: mysqlEnum("period", ["morning", "evening", "custom"])
      .default("morning")
      .notNull(),
    accent: varchar("accent", { length: 20 }).default("amber").notNull(),
    isActive: boolean("isActive").default(true).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("routines_user_active_idx").on(table.userId, table.isActive)]
);

export const routineItems = mysqlTable(
  "routineItems",
  {
    id: int("id").autoincrement().primaryKey(),
    routineId: int("routineId").notNull().references(() => routines.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    durationMinutes: int("durationMinutes").default(10).notNull(),
    sortOrder: int("sortOrder").default(0).notNull(),
    isActive: boolean("isActive").default(true).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("routine_items_routine_sort_idx").on(table.routineId, table.sortOrder)]
);

export const routineCompletions = mysqlTable(
  "routineCompletions",
  {
    id: int("id").autoincrement().primaryKey(),
    routineItemId: int("routineItemId").notNull().references(() => routineItems.id, { onDelete: "cascade" }),
    dateKey: varchar("dateKey", { length: 10 }).notNull(),
    completedAt: timestamp("completedAt").defaultNow().notNull(),
  },
  table => [
    uniqueIndex("routine_completion_once_per_day_idx").on(table.routineItemId, table.dateKey),
  ]
);

export const studySessions = mysqlTable(
  "studySessions",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    bookId: int("bookId").notNull().references(() => books.id, { onDelete: "cascade" }),
    chapterId: int("chapterId").references(() => bookChapters.id, { onDelete: "set null" }),
    step: mysqlEnum("step", ["survey", "question", "read", "recite", "review"])
      .notNull(),
    notes: text("notes"),
    status: mysqlEnum("status", ["active", "completed"]).default("active").notNull(),
    completedAt: timestamp("completedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("sessions_user_book_idx").on(table.userId, table.bookId)]
);

export const calendarEvents = mysqlTable(
  "calendarEvents",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    type: mysqlEnum("type", ["event", "study", "goal"]).default("event").notNull(),
    startAt: timestamp("startAt").notNull(),
    endAt: timestamp("endAt"),
    allDay: boolean("allDay").default(false).notNull(),
    color: varchar("color", { length: 20 }).default("violet").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("calendar_events_user_start_idx").on(table.userId, table.startAt)]
);

export const aiPlans = mysqlTable(
  "aiPlans",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    prompt: text("prompt").notNull(),
    title: varchar("title", { length: 180 }).notNull(),
    planJson: text("planJson").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("ai_plans_user_created_idx").on(table.userId, table.createdAt)]
);

/** Durable per-account assistant conversations; clientId keeps migrated local thread IDs stable. */
export const assistantConversations = mysqlTable(
  "assistantConversations",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    clientId: varchar("clientId", { length: 80 }).notNull(),
    title: varchar("title", { length: 80 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("assistant_conversation_user_client_unique").on(table.userId, table.clientId),
    index("assistant_conversations_user_updated_idx").on(table.userId, table.updatedAt),
  ],
);

/** Messages belong to one conversation; ownership is always checked through its parent. */
export const assistantMessages = mysqlTable(
  "assistantMessages",
  {
    id: int("id").autoincrement().primaryKey(),
    conversationId: int("conversationId").notNull().references(() => assistantConversations.id, { onDelete: "cascade" }),
    role: mysqlEnum("role", ["user", "assistant"]).notNull(),
    content: text("content").notNull(),
    sortOrder: int("sortOrder").default(0).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("assistant_messages_conversation_order_idx").on(table.conversationId, table.sortOrder),
  ],
);

/** صفحة ملاحظة مستقلة مستوحاة من المساحات المنظمة وقوالب الدراسة. */
export const studyNotes = mysqlTable(
  "studyNotes",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    content: text("content").notNull(),
    template: mysqlEnum("template", ["free", "lecture", "sq3r", "review"])
      .default("free")
      .notNull(),
    tags: varchar("tags", { length: 320 }).default("").notNull(),
    isPinned: boolean("isPinned").default(false).notNull(),
    bookId: int("bookId").references(() => books.id, { onDelete: "set null" }),
    chapterId: int("chapterId").references(() => bookChapters.id, { onDelete: "set null" }),
    taskId: int("taskId").references(() => tasks.id, { onDelete: "set null" }),
    goalId: int("goalId").references(() => goals.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("study_notes_user_pinned_updated_idx").on(table.userId, table.isPinned, table.updatedAt),
    index("study_notes_user_template_idx").on(table.userId, table.template),
  ]
);

export const reminderSettings = mysqlTable(
  "reminderSettings",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").default(false).notNull(),
    dailyTime: varchar("dailyTime", { length: 5 }).default("08:00").notNull(),
    timezone: varchar("timezone", { length: 80 }).default("UTC").notNull(),
    scheduleCronTaskUid: varchar("scheduleCronTaskUid", { length: 65 }),
    nextExecutionAt: timestamp("nextExecutionAt"),
    lastDeliveredDate: varchar("lastDeliveredDate", { length: 10 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("reminder_schedule_uid_idx").on(table.scheduleCronTaskUid)]
);

export const reminderNotifications = mysqlTable(
  "reminderNotifications",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    content: text("content").notNull(),
    kind: mysqlEnum("kind", ["task", "event", "routine"]).notNull(),
    sourceId: int("sourceId"),
    scheduledFor: timestamp("scheduledFor").notNull(),
    deliveredAt: timestamp("deliveredAt").defaultNow().notNull(),
    readAt: timestamp("readAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("reminder_notifications_user_read_idx").on(table.userId, table.readAt)]
);

export const studentActivityEvents = mysqlTable(
  "studentActivityEvents",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    eventType: varchar("eventType", { length: 80 }).notNull(),
    entityType: varchar("entityType", { length: 60 }).notNull(),
    entityId: varchar("entityId", { length: 100 }),
    summary: varchar("summary", { length: 500 }).notNull(),
    metadataJson: text("metadataJson").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("student_activity_user_created_idx").on(table.userId, table.createdAt),
    index("student_activity_entity_idx").on(table.entityType, table.entityId),
  ]
);

export const teacherDirectoryEntries = mysqlTable(
  "teacherDirectoryEntries",
  {
    id: int("id").autoincrement().primaryKey(),
    normalizedName: varchar("normalizedName", { length: 180 }).notNull(),
    teacherName: varchar("teacherName", { length: 120 }).notNull(),
    brandName: varchar("brandName", { length: 180 }).notNull(),
    subjectId: varchar("subjectId", { length: 80 }).notNull(),
    educationSystem: varchar("educationSystem", { length: 40 }).notNull(),
    gradeYear: varchar("gradeYear", { length: 60 }).notNull(),
    sourceUrl: text("sourceUrl").notNull(),
    availableModesJson: text("availableModesJson").notNull(),
    confidence: varchar("confidence", { length: 20 }).default("low").notNull(),
    evidenceJson: text("evidenceJson").notNull(),
    notes: text("notes"),
    confirmationCount: int("confirmationCount").default(1).notNull(),
    submittedBy: int("submittedBy").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("teacher_directory_scope_unique").on(table.normalizedName, table.subjectId, table.educationSystem, table.gradeYear),
    index("teacher_directory_subject_idx").on(table.subjectId, table.educationSystem, table.gradeYear, table.updatedAt),
  ],
);

export const teacherCourseFacts = mysqlTable(
  "teacherCourseFacts",
  {
    id: int("id").autoincrement().primaryKey(),
    teacherId: varchar("teacherId", { length: 80 }).notNull(),
    teacherName: varchar("teacherName", { length: 120 }).notNull(),
    subjectId: varchar("subjectId", { length: 80 }).notNull(),
    educationSystem: varchar("educationSystem", { length: 40 }).notNull(),
    gradeYear: varchar("gradeYear", { length: 60 }).notNull(),
    availableModesJson: text("availableModesJson").notNull(),
    homeworkPolicy: varchar("homeworkPolicy", { length: 20 }).default("unknown").notNull(),
    homeworkRequiredBeforeNextLecture: varchar("homeworkRequiredBeforeNextLecture", { length: 20 }).default("unknown").notNull(),
    preLectureExamRequired: varchar("preLectureExamRequired", { length: 20 }).default("unknown").notNull(),
    evidenceJson: text("evidenceJson").notNull(),
    confidence: varchar("confidence", { length: 20 }).default("low").notNull(),
    verificationStatus: varchar("verificationStatus", { length: 30 }).default("insufficient_evidence").notNull(),
    checkedAt: timestamp("checkedAt").defaultNow().notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("teacher_course_facts_scope_unique").on(table.teacherId, table.subjectId, table.educationSystem, table.gradeYear),
    index("teacher_course_facts_expiry_idx").on(table.expiresAt, table.verificationStatus),
  ],
);

export const plannerReconciliationJobs = mysqlTable(
  "plannerReconciliationJobs",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    impact: mysqlEnum("impact", ["local", "structural"]).default("structural").notNull(),
    eventType: varchar("eventType", { length: 80 }).notNull(),
    status: mysqlEnum("status", ["queued", "running", "completed", "failed"]).default("queued").notNull(),
    attempts: int("attempts").default(0).notNull(),
    revision: int("revision").default(1).notNull(),
    nextRunAt: timestamp("nextRunAt").defaultNow().notNull(),
    lockedUntil: timestamp("lockedUntil"),
    lastError: varchar("lastError", { length: 500 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("planner_reconcile_user_unique").on(table.userId),
    index("planner_reconcile_due_idx").on(table.status, table.nextRunAt, table.lockedUntil),
  ],
);

export const lessonProgressRecords = mysqlTable(
  "lessonProgressRecords",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    subjectId: varchar("subjectId", { length: 80 }).notNull(),
    branchId: varchar("branchId", { length: 80 }).notNull(),
    nodeId: varchar("nodeId", { length: 100 }).notNull(),
    state: mysqlEnum("state", [
      "not_started",
      "in_progress",
      "completed",
      "blocked",
      "awaiting_homework",
      "awaiting_exam",
      "confirmed_mastery",
    ])
      .default("not_started")
      .notNull(),
    legacyState: varchar("legacyState", { length: 40 }),
    homeworkCompleted: boolean("homeworkCompleted").default(false).notNull(),
    examPassed: boolean("examPassed").default(false).notNull(),
    masteryConfirmed: boolean("masteryConfirmed").default(false).notNull(),
    blockerReason: varchar("blockerReason", { length: 400 }),
    source: varchar("source", { length: 60 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("lesson_progress_user_subject_node_unique").on(table.userId, table.subjectId, table.nodeId),
    index("lesson_progress_user_subject_state_idx").on(table.userId, table.subjectId, table.state),
  ],
);

export const aiApprovalProposals = mysqlTable(
  "aiApprovalProposals",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    conversationId: int("conversationId"),
    workflowRunId: int("workflowRunId"),
    proposalType: mysqlEnum("proposalType", [
      "reschedule_task",
      "reprioritize_task",
      "create_task",
      "update_task",
      "rebalance_day",
      "apply_plan_patch",
    ]).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    rationale: text("rationale").notNull(),
    impactSummary: varchar("impactSummary", { length: 500 }).notNull(),
    payloadJson: mediumtext("payloadJson").notNull(),
    status: mysqlEnum("status", ["pending", "approved", "rejected", "expired"])
      .default("pending")
      .notNull(),
    decidedAt: timestamp("decidedAt"),
    executedResultJson: text("executedResultJson"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("ai_approval_proposals_user_status_created_idx").on(table.userId, table.status, table.createdAt),
  ],
);

export const aiWorkflowRuns = mysqlTable(
  "aiWorkflowRuns",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    workflowType: varchar("workflowType", { length: 60 }).notNull(),
    status: mysqlEnum("status", [
      "running",
      "completed",
      "failed",
      "awaiting_approval",
      "blocked",
    ]).notNull(),
    providerId: varchar("providerId", { length: 60 }).notNull(),
    modelId: varchar("modelId", { length: 120 }).notNull(),
    stagesJson: mediumtext("stagesJson").notNull(),
    inputSummary: varchar("inputSummary", { length: 500 }).notNull(),
    outputSummary: text("outputSummary"),
    promptTokens: int("promptTokens"),
    completionTokens: int("completionTokens"),
    durationMs: int("durationMs"),
    errorMessage: varchar("errorMessage", { length: 500 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    completedAt: timestamp("completedAt"),
  },
  table => [
    index("ai_workflow_runs_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const imageWorkspaceAssets = mysqlTable(
  "imageWorkspaceAssets",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 180 }).notNull(),
    kind: mysqlEnum("kind", ["reference_upload", "generated_image", "study_diagram"]).notNull(),
    prompt: text("prompt"),
    subjectId: varchar("subjectId", { length: 80 }),
    nodeId: varchar("nodeId", { length: 100 }),
    tags: varchar("tags", { length: 320 }).default("").notNull(),
    mimeType: varchar("mimeType", { length: 120 }).notNull(),
    width: int("width"),
    height: int("height"),
    sizeBytes: int("sizeBytes").notNull(),
    storageMode: mysqlEnum("storageMode", ["local_dev", "cloud_s3", "inline_svg"])
      .default("local_dev")
      .notNull(),
    fileKey: varchar("fileKey", { length: 512 }).notNull(),
    fileUrl: mediumtext("fileUrl").notNull(),
    parentAssetId: int("parentAssetId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("image_workspace_assets_user_kind_created_idx").on(table.userId, table.kind, table.createdAt),
  ],
);

export const imageGenerationJobs = mysqlTable(
  "imageGenerationJobs",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    mode: mysqlEnum("mode", ["generate", "edit", "variation", "study_diagram"]).notNull(),
    providerId: varchar("providerId", { length: 60 }).notNull(),
    modelId: varchar("modelId", { length: 120 }),
    prompt: text("prompt").notNull(),
    negativePrompt: text("negativePrompt"),
    referenceAssetId: int("referenceAssetId"),
    aspectRatio: varchar("aspectRatio", { length: 16 }).default("1:1").notNull(),
    status: mysqlEnum("status", [
      "queued",
      "running",
      "completed",
      "failed",
      "blocked_missing_credentials",
    ])
      .default("queued")
      .notNull(),
    progressPct: int("progressPct").default(0).notNull(),
    failureReason: varchar("failureReason", { length: 500 }),
    resultAssetId: int("resultAssetId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    index("image_generation_jobs_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const integrationConnections = mysqlTable(
  "integrationConnections",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    providerKey: varchar("providerKey", { length: 60 }).notNull(),
    status: mysqlEnum("status", [
      "connected",
      "configured_readonly",
      "not_configured",
      "disconnected",
      "error",
      "requires_authorization",
    ])
      .default("not_configured")
      .notNull(),
    enabled: boolean("enabled").default(false).notNull(),
    permissionsJson: text("permissionsJson").notNull(),
    configMetaJson: text("configMetaJson").notNull(),
    lastSyncAt: timestamp("lastSyncAt"),
    lastError: varchar("lastError", { length: 400 }),
    revokedAt: timestamp("revokedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("integration_connections_user_provider_unique").on(table.userId, table.providerKey),
  ],
);

export const guardianShareSettings = mysqlTable(
  "guardianShareSettings",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
    enabled: boolean("enabled").default(false).notNull(),
    guardianLabel: varchar("guardianLabel", { length: 120 }).default("ولي الأمر").notNull(),
    showTaskCompletion: boolean("showTaskCompletion").default(true).notNull(),
    showExamDates: boolean("showExamDates").default(true).notNull(),
    showCurriculumProgress: boolean("showCurriculumProgress").default(true).notNull(),
    showScheduleConsistency: boolean("showScheduleConsistency").default(true).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type StudentProfile = typeof studentProfiles.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Goal = typeof goals.$inferSelect;
export type Book = typeof books.$inferSelect;
export type BookChapter = typeof bookChapters.$inferSelect;
export type Routine = typeof routines.$inferSelect;
export type RoutineItem = typeof routineItems.$inferSelect;
export type CalendarEvent = typeof calendarEvents.$inferSelect;
export type LibraryAttachment = typeof libraryAttachments.$inferSelect;
export type ReminderSetting = typeof reminderSettings.$inferSelect;
export type AssistantConversation = typeof assistantConversations.$inferSelect;
export type AssistantMessage = typeof assistantMessages.$inferSelect;
export type LessonProgressRecord = typeof lessonProgressRecords.$inferSelect;
export type InsertLessonProgressRecord = typeof lessonProgressRecords.$inferInsert;
export type AiApprovalProposal = typeof aiApprovalProposals.$inferSelect;
export type InsertAiApprovalProposal = typeof aiApprovalProposals.$inferInsert;
export type AiWorkflowRun = typeof aiWorkflowRuns.$inferSelect;
export type InsertAiWorkflowRun = typeof aiWorkflowRuns.$inferInsert;
export type ImageWorkspaceAsset = typeof imageWorkspaceAssets.$inferSelect;
export type InsertImageWorkspaceAsset = typeof imageWorkspaceAssets.$inferInsert;
export type ImageGenerationJob = typeof imageGenerationJobs.$inferSelect;
export type InsertImageGenerationJob = typeof imageGenerationJobs.$inferInsert;
export type IntegrationConnection = typeof integrationConnections.$inferSelect;
export type InsertIntegrationConnection = typeof integrationConnections.$inferInsert;
export type GuardianShareSetting = typeof guardianShareSettings.$inferSelect;
export type InsertGuardianShareSetting = typeof guardianShareSettings.$inferInsert;


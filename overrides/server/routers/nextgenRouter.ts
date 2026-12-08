import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  CANONICAL_LESSON_PROGRESS_STATES,
  STUDENT_LESSON_STATES,
  summarizeCanonicalLessonStates,
} from "../../shared/sie-lesson-state";
import { getCredentialReadinessReport } from "../_core/credentialReadiness";
import { protectedProcedure, router } from "../_core/trpc";
import {
  buildGuardianSafeSummary,
  buildStudentOperationalSnapshot,
} from "../ai/contextManager";
import {
  approveOperationalProposal,
  createOperationalProposal,
  diagnoseStudentOperations,
  listOperationalProposals,
  OPERATIONAL_PROPOSAL_TYPES,
  operationalProposalPayloadSchema,
  rejectOperationalProposal,
  runOperationalAssistantTurn,
} from "../ai/operationalAssistant";
import { listAIProviders } from "../ai/providers";
import {
  getProviderUsageSummary,
  listWorkflowRunsForUser,
} from "../ai/usageMonitor";
import {
  createStudyNote,
  deleteStudyNote,
  getDatabaseHealthSummary,
  getGuardianShareSettings,
  getStudyNoteById,
  listLessonProgressRecords,
  listStudyNotes,
  recordStudentActivityEvent,
  updateStudyNote,
  upsertGuardianShareSettings,
  upsertLessonProgressRecord,
} from "../db";
import {
  createImageJob,
  deleteUserImageAsset,
  getImageProviderStatus,
  listUserImageAssets,
  listUserImageJobs,
  uploadReferenceImage,
} from "../services/imageWorkspaceService";
import {
  getCalendarFeedInfo,
  INTEGRATION_PROVIDER_KEYS,
  listIntegrations,
  triggerManualSync,
  updateIntegrationConnection,
} from "../services/integrationsService";
import { getStorageMode, isLocalStorageFallbackEnabled } from "../storage";

export const progressRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          subjectId: z.string().trim().max(80).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const records = await listLessonProgressRecords(
        ctx.user.id,
        input?.subjectId,
      );
      return {
        records,
        canonicalStates: CANONICAL_LESSON_PROGRESS_STATES,
      };
    }),

  updateLessonState: protectedProcedure
    .input(
      z.object({
        subjectId: z.string().trim().min(1).max(80),
        branchId: z.string().trim().min(1).max(80),
        nodeId: z.string().trim().min(1).max(100),
        state: z.enum(CANONICAL_LESSON_PROGRESS_STATES).optional(),
        legacyState: z.enum(STUDENT_LESSON_STATES).optional(),
        homeworkCompleted: z.boolean().optional(),
        examPassed: z.boolean().optional(),
        masteryConfirmed: z.boolean().optional(),
        blocked: z.boolean().optional(),
        blockerReason: z.string().trim().max(400).nullable().optional(),
        awaitingHomework: z.boolean().optional(),
        awaitingExam: z.boolean().optional(),
        source: z.string().trim().max(60).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const updated = await upsertLessonProgressRecord(ctx.user.id, input);
      if (updated) {
        await recordStudentActivityEvent({
          userId: ctx.user.id,
          eventType: "lesson_progress.updated",
          entityType: "lesson_progress",
          entityId: `${updated.subjectId}:${updated.nodeId}`,
          summary: `تحديث حالة الدرس (${updated.nodeId}) إلى ${updated.state}`,
          metadata: {
            subjectId: updated.subjectId,
            branchId: updated.branchId,
            nodeId: updated.nodeId,
            state: updated.state,
          },
        }).catch(() => {});
      }
      return updated;
    }),

  summary: protectedProcedure.query(async ({ ctx }) => {
    const [records, snapshot] = await Promise.all([
      listLessonProgressRecords(ctx.user.id).catch(() => []),
      buildStudentOperationalSnapshot(ctx.user.id),
    ]);

    const snapshotStates = snapshot.subjects.flatMap(subject =>
      subject.branches.flatMap(branch =>
        branch.lessons.map(lesson => lesson.canonicalState),
      ),
    );
    const overall = summarizeCanonicalLessonStates(snapshotStates);
    const bySubject = snapshot.subjects.map(subject => {
      const states = subject.branches.flatMap(branch =>
        branch.lessons.map(lesson => lesson.canonicalState),
      );
      return {
        subjectId: subject.subjectId,
        nameAr: subject.nameAr,
        ...summarizeCanonicalLessonStates(states),
      };
    });

    return {
      capturedAt: snapshot.capturedAt,
      persistedRecordCount: records.length,
      overall,
      bySubject,
    };
  }),
});

export const orchestrationRouter = router({
  providers: protectedProcedure.query(async ({ ctx }) => {
    const [providers, usage] = await Promise.all([
      Promise.resolve(listAIProviders()),
      getProviderUsageSummary(ctx.user.id),
    ]);
    return { providers, usage };
  }),

  runs: protectedProcedure
    .input(
      z
        .object({
          limit: z.number().int().min(1).max(100).default(25),
        })
        .optional(),
    )
    .query(({ ctx, input }) =>
      listWorkflowRunsForUser(ctx.user.id, input?.limit ?? 25),
    ),

  diagnostics: protectedProcedure.query(async ({ ctx }) => {
    const snapshot = await buildStudentOperationalSnapshot(ctx.user.id);
    return diagnoseStudentOperations(snapshot);
  }),

  runTurn: protectedProcedure
    .input(
      z.object({
        message: z.string().trim().min(1).max(4_000),
        conversationId: z
          .union([z.number().int().positive(), z.string().trim().max(80)])
          .optional(),
        includeProposals: z.boolean().optional(),
        preferZeroCost: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      runOperationalAssistantTurn({
        userId: ctx.user.id,
        message: input.message,
        conversationId: input.conversationId,
        includeProposals: input.includeProposals,
        preferZeroCost: input.preferZeroCost,
      }),
    ),
});

export const approvalsRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          status: z
            .enum(["pending", "approved", "rejected", "expired"])
            .optional(),
        })
        .optional(),
    )
    .query(({ ctx, input }) =>
      listOperationalProposals(ctx.user.id, input?.status),
    ),

  propose: protectedProcedure
    .input(
      z.object({
        conversationId: z.number().int().positive().nullable().optional(),
        workflowRunId: z.number().int().positive().nullable().optional(),
        proposalType: z.enum(OPERATIONAL_PROPOSAL_TYPES),
        title: z.string().trim().min(2).max(200),
        rationale: z.string().trim().min(3).max(4_000),
        impactSummary: z.string().trim().min(1).max(500),
        payload: operationalProposalPayloadSchema,
      }),
    )
    .mutation(({ ctx, input }) =>
      createOperationalProposal(ctx.user.id, input),
    ),

  approve: protectedProcedure
    .input(z.object({ proposalId: z.number().int().positive() }))
    .mutation(({ ctx, input }) =>
      approveOperationalProposal(ctx.user.id, input.proposalId),
    ),

  reject: protectedProcedure
    .input(
      z.object({
        proposalId: z.number().int().positive(),
        reason: z.string().trim().max(400).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      rejectOperationalProposal(ctx.user.id, input.proposalId, input.reason),
    ),
});

export const imageWorkspaceRouter = router({
  providerStatus: protectedProcedure.query(() => getImageProviderStatus()),

  listAssets: protectedProcedure
    .input(
      z
        .object({
          kind: z
            .enum(["reference_upload", "generated_image", "study_diagram"])
            .optional(),
          subjectId: z.string().trim().max(80).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        })
        .optional(),
    )
    .query(({ ctx, input }) => listUserImageAssets(ctx.user.id, input)),

  listJobs: protectedProcedure
    .input(
      z
        .object({
          limit: z.number().int().min(1).max(100).optional(),
        })
        .optional(),
    )
    .query(({ ctx, input }) =>
      listUserImageJobs(ctx.user.id, input?.limit),
    ),

  uploadReference: protectedProcedure
    .input(
      z.object({
        title: z.string().trim().min(1).max(180),
        fileName: z.string().trim().min(1).max(255),
        mimeType: z.enum([
          "image/png",
          "image/jpeg",
          "image/webp",
          "image/svg+xml",
        ]),
        contentBase64: z.string().min(4).max(12_000_000),
        subjectId: z.string().trim().max(80).nullable().optional(),
        nodeId: z.string().trim().max(100).nullable().optional(),
        tags: z.string().trim().max(320).nullable().optional(),
      }),
    )
    .mutation(({ ctx, input }) => uploadReferenceImage(ctx.user.id, input)),

  createJob: protectedProcedure
    .input(
      z.object({
        mode: z.enum(["study_diagram", "generate", "edit", "variation"]),
        prompt: z.string().trim().min(1).max(4_000),
        negativePrompt: z.string().trim().max(1_000).nullable().optional(),
        aspectRatio: z.enum(["1:1", "16:9", "4:3", "9:16"]).optional(),
        referenceAssetId: z.number().int().positive().nullable().optional(),
        subjectId: z.string().trim().max(80).nullable().optional(),
        nodeId: z.string().trim().max(100).nullable().optional(),
        title: z.string().trim().max(180).nullable().optional(),
      }),
    )
    .mutation(({ ctx, input }) => createImageJob(ctx.user.id, input)),

  deleteAsset: protectedProcedure
    .input(z.object({ assetId: z.number().int().positive() }))
    .mutation(({ ctx, input }) =>
      deleteUserImageAsset(ctx.user.id, input.assetId),
    ),
});

export const integrationsRouter = router({
  list: protectedProcedure.query(({ ctx }) => listIntegrations(ctx.user.id)),

  toggle: protectedProcedure
    .input(
      z.object({
        providerKey: z.enum(INTEGRATION_PROVIDER_KEYS),
        enabled: z.boolean(),
        meta: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      updateIntegrationConnection(
        ctx.user.id,
        input.providerKey,
        input.enabled ? "connect" : "disconnect",
        input.meta,
      ),
    ),

  sync: protectedProcedure
    .input(z.object({ providerKey: z.enum(INTEGRATION_PROVIDER_KEYS) }))
    .mutation(({ ctx, input }) =>
      triggerManualSync(ctx.user.id, input.providerKey),
    ),

  revoke: protectedProcedure
    .input(z.object({ providerKey: z.enum(INTEGRATION_PROVIDER_KEYS) }))
    .mutation(({ ctx, input }) =>
      updateIntegrationConnection(ctx.user.id, input.providerKey, "revoke"),
    ),

  calendarFeedUrl: protectedProcedure.query(({ ctx }) =>
    getCalendarFeedInfo(ctx.user.id),
  ),
});

export const guardianRouter = router({
  getSettings: protectedProcedure.query(async ({ ctx }) => {
    const existing = await getGuardianShareSettings(ctx.user.id);
    if (existing) return existing;
    return {
      id: 0,
      userId: ctx.user.id,
      enabled: false,
      guardianLabel: "ولي الأمر",
      showTaskCompletion: true,
      showExamDates: true,
      showCurriculumProgress: true,
      showScheduleConsistency: true,
      createdAt: null,
      updatedAt: null,
    };
  }),

  updateSettings: protectedProcedure
    .input(
      z.object({
        enabled: z.boolean().optional(),
        guardianLabel: z.string().trim().min(1).max(120).optional(),
        showTaskCompletion: z.boolean().optional(),
        showExamDates: z.boolean().optional(),
        showCurriculumProgress: z.boolean().optional(),
        showScheduleConsistency: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      upsertGuardianShareSettings(ctx.user.id, input),
    ),

  previewSummary: protectedProcedure.query(({ ctx }) =>
    buildGuardianSafeSummary(ctx.user.id),
  ),
});

export const notesRouter = router({
  list: protectedProcedure
    .input(
      z
        .object({
          template: z.enum(["free", "lecture", "sq3r", "review"]).optional(),
          search: z.string().trim().max(120).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(({ ctx, input }) => listStudyNotes(ctx.user.id, input)),

  create: protectedProcedure
    .input(
      z.object({
        title: z.string().trim().min(1).max(180),
        content: z.string().max(40_000),
        template: z.enum(["free", "lecture", "sq3r", "review"]).optional(),
        tags: z.string().trim().max(320).optional(),
        isPinned: z.boolean().optional(),
        bookId: z.number().int().positive().nullable().optional(),
        chapterId: z.number().int().positive().nullable().optional(),
        taskId: z.number().int().positive().nullable().optional(),
        goalId: z.number().int().positive().nullable().optional(),
      }),
    )
    .mutation(({ ctx, input }) => createStudyNote(ctx.user.id, input)),

  update: protectedProcedure
    .input(
      z.object({
        noteId: z.number().int().positive(),
        title: z.string().trim().min(1).max(180).optional(),
        content: z.string().max(40_000).optional(),
        template: z.enum(["free", "lecture", "sq3r", "review"]).optional(),
        tags: z.string().trim().max(320).optional(),
        isPinned: z.boolean().optional(),
        bookId: z.number().int().positive().nullable().optional(),
        chapterId: z.number().int().positive().nullable().optional(),
        taskId: z.number().int().positive().nullable().optional(),
        goalId: z.number().int().positive().nullable().optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const { noteId, ...patch } = input;
      return updateStudyNote(ctx.user.id, noteId, patch);
    }),

  delete: protectedProcedure
    .input(z.object({ noteId: z.number().int().positive() }))
    .mutation(({ ctx, input }) => deleteStudyNote(ctx.user.id, input.noteId)),

  togglePin: protectedProcedure
    .input(
      z.object({
        noteId: z.number().int().positive(),
        isPinned: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await getStudyNoteById(ctx.user.id, input.noteId);
      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "الملاحظة غير موجودة أو لا تملك تعديلها.",
        });
      }
      return updateStudyNote(ctx.user.id, input.noteId, {
        isPinned: input.isPinned ?? !existing.isPinned,
      });
    }),
});

export const diagnosticsRouter = router({
  overview: protectedProcedure.query(async () => {
    const [credentials, aiProviders, database] = await Promise.all([
      Promise.resolve(getCredentialReadinessReport()),
      Promise.resolve(listAIProviders()),
      getDatabaseHealthSummary(),
    ]);
    return {
      credentials,
      aiProviders,
      database,
      persistenceClassification: "TEMPORARY DEVELOPMENT ONLY" as const,
      storage: {
        mode: getStorageMode(),
        localFallbackEnabled: isLocalStorageFallbackEnabled(),
      },
    };
  }),
});

export const nextgenRouters = {
  progress: progressRouter,
  orchestration: orchestrationRouter,
  approvals: approvalsRouter,
  imageWorkspace: imageWorkspaceRouter,
  integrations: integrationsRouter,
  guardian: guardianRouter,
  notes: notesRouter,
  diagnostics: diagnosticsRouter,
};

export const nextgenRouter = router(nextgenRouters);

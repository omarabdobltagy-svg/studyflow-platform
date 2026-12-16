import { createHmac, timingSafeEqual } from "node:crypto";
import { getSIETeacher } from "../../shared/sie-catalog";
import { ENV, getLocalSessionSecret } from "../_core/env";
import { listAIProviders } from "../ai/providers";
import {
  getIntegrationConnection,
  getStudentProfile,
  listCalendarEvents,
  listIntegrationConnections,
  listTasks,
  recordStudentActivityEvent,
  upsertIntegrationConnection,
} from "../db";
import { scanOfficialEducationSources } from "../official-education-monitor";
import { getStorageMode, isLocalStorageFallbackEnabled } from "../storage";
import {
  resolveTeacherYoutubeChannelId,
  scanSelectedTeacherSources,
} from "../teacher-content-monitor";

export const INTEGRATION_PROVIDER_KEYS = [
  "youtube_public_rss",
  "youtube_data_api",
  "official_education_rss",
  "calendar_ics_feed",
  "browser_notifications",
  "file_storage",
  "ai_providers",
] as const;

export type IntegrationProviderKey = typeof INTEGRATION_PROVIDER_KEYS[number];

export type IntegrationStatusValue =
  | "connected"
  | "configured_readonly"
  | "not_configured"
  | "disconnected"
  | "error"
  | "requires_authorization";

export type IntegrationAction = "connect" | "disconnect" | "revoke" | "configure";

export type IntegrationCardItem = {
  providerKey: IntegrationProviderKey;
  titleAr: string;
  descriptionAr: string;
  category:
    | "content_feed"
    | "api_enrichment"
    | "official_updates"
    | "calendar_sync"
    | "notifications"
    | "storage"
    | "ai_models";
  status: IntegrationStatusValue;
  enabled: boolean;
  costTier: "free" | "free_tier" | "optional_paid" | "mixed";
  permissions: string[];
  configMeta: Record<string, unknown>;
  lastSyncAt: string | null;
  lastError: string | null;
  revokedAt: string | null;
  missingEnvVars: string[];
  canSync: boolean;
  canToggle: boolean;
  canRevoke: boolean;
};

const SYNC_COOLDOWN_MS = 60_000;

function parseJsonObject(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parseJsonStringArray(raw: string | null | undefined, fallback: string[]): string[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : fallback;
  } catch {
    return fallback;
  }
}

export function isIntegrationProviderKey(value: string): value is IntegrationProviderKey {
  return (INTEGRATION_PROVIDER_KEYS as readonly string[]).includes(value);
}

function assertProviderKey(providerKey: string): IntegrationProviderKey {
  if (!isIntegrationProviderKey(providerKey)) {
    throw new Error(`معرّف التكامل غير معروف: ${providerKey}`);
  }
  return providerKey;
}

function sanitizeSafeConfigMeta(meta: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!meta) return {};
  const blockedKeyPattern = /secret|token|password|key|credential|auth/i;
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (blockedKeyPattern.test(key)) continue;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value === null
    ) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export function signCalendarFeedToken(userId: number, tokenVersion = 1): string {
  const secret = getLocalSessionSecret();
  if (!secret) {
    throw new Error("مفتاح توقيع جلسات النظام غير مهيأ لتوليد رابط التقويم.");
  }
  const safeVersion = Math.max(1, Math.trunc(tokenVersion));
  return createHmac("sha256", secret)
    .update(`studyflow:ics:${userId}:${safeVersion}`)
    .digest("hex");
}

export async function verifyCalendarFeedSignature(
  userId: number,
  signature: string,
): Promise<boolean> {
  if (!Number.isSafeInteger(userId) || userId <= 0) return false;
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature.trim())) return false;
  const secret = getLocalSessionSecret();
  if (!secret) return false;

  const conn = await getIntegrationConnection(userId, "calendar_ics_feed").catch(() => null);
  if (conn && (!conn.enabled || conn.status === "disconnected")) {
    return false;
  }
  const meta = parseJsonObject(conn?.configMetaJson);
  const tokenVersion =
    typeof meta.tokenVersion === "number" && Number.isFinite(meta.tokenVersion)
      ? Math.max(1, Math.trunc(meta.tokenVersion))
      : 1;

  const expected = signCalendarFeedToken(userId, tokenVersion);
  const providedBuf = Buffer.from(signature.trim().toLowerCase(), "utf8");
  const expectedBuf = Buffer.from(expected.toLowerCase(), "utf8");
  if (providedBuf.byteLength !== expectedBuf.byteLength) return false;
  return timingSafeEqual(providedBuf, expectedBuf);
}

export async function getCalendarFeedInfo(userId: number) {
  const conn = await getIntegrationConnection(userId, "calendar_ics_feed").catch(() => null);
  const meta = parseJsonObject(conn?.configMetaJson);
  const tokenVersion =
    typeof meta.tokenVersion === "number" && Number.isFinite(meta.tokenVersion)
      ? Math.max(1, Math.trunc(meta.tokenVersion))
      : 1;
  const enabled = conn ? conn.enabled && conn.status !== "disconnected" : true;
  const hasSecret = Boolean(getLocalSessionSecret());
  const feedPath =
    enabled && hasSecret
      ? `/api/calendar/export.ics?uid=${userId}&sig=${signCalendarFeedToken(userId, tokenVersion)}`
      : null;
  return {
    enabled,
    tokenVersion,
    revokedAt: conn?.revokedAt ? conn.revokedAt.toISOString() : null,
    feedPath,
  };
}

async function detectSelectedYoutubeTeachers(userId: number): Promise<{
  selectedTeacherIds: string[];
  youtubeTeacherCount: number;
}> {
  const profile = await getStudentProfile(userId).catch(() => null);
  if (!profile) return { selectedTeacherIds: [], youtubeTeacherCount: 0 };

  const selection = (profile.selection ?? {}) as Record<string, any>;
  const teacherChoices =
    selection.teacherChoices && typeof selection.teacherChoices === "object"
      ? (selection.teacherChoices as Record<string, unknown>)
      : {};
  const merged = {
    ...(profile.teacherSelections ?? {}),
    ...teacherChoices,
  };
  const selectedTeacherIds = [
    ...new Set(
      Object.values(merged).filter(
        (id): id is string =>
          typeof id === "string" && id.trim().length > 0 && id !== "__SKIP__",
      ),
    ),
  ];

  let youtubeTeacherCount = 0;
  for (const teacherId of selectedTeacherIds) {
    const teacher = getSIETeacher(teacherId);
    const hasYoutubeProfile = Boolean(
      teacher?.profileUrl && /youtube\.com|youtu\.be/i.test(teacher.profileUrl),
    );
    const resolvedKnown = await resolveTeacherYoutubeChannelId(teacherId).catch(() => null);
    if (hasYoutubeProfile || resolvedKnown) {
      youtubeTeacherCount += 1;
    }
  }
  return { selectedTeacherIds, youtubeTeacherCount };
}

export async function listIntegrations(userId: number): Promise<IntegrationCardItem[]> {
  const [savedRows, youtubeInfo] = await Promise.all([
    listIntegrationConnections(userId).catch(() => []),
    detectSelectedYoutubeTeachers(userId),
  ]);
  const savedByKey = new Map(savedRows.map(row => [row.providerKey, row]));

  const youtubeApiKeySet = Boolean(ENV.youtubeApiKey.trim());
  const storageMode = getStorageMode();
  const localFallback = isLocalStorageFallbackEnabled();
  const aiProviders = listAIProviders();
  const externalAiAvailable = aiProviders.some(
    p => p.id !== "deterministic_local" && p.available,
  );

  const buildItem = (
    providerKey: IntegrationProviderKey,
    defaults: Omit<
      IntegrationCardItem,
      "providerKey" | "lastSyncAt" | "lastError" | "revokedAt"
    >,
  ): IntegrationCardItem => {
    const saved = savedByKey.get(providerKey);
    const savedMeta = parseJsonObject(saved?.configMetaJson);
    const savedPermissions = parseJsonStringArray(
      saved?.permissionsJson,
      defaults.permissions,
    );

    return {
      providerKey,
      ...defaults,
      status: saved ? (saved.status as IntegrationStatusValue) : defaults.status,
      enabled: saved ? saved.enabled : defaults.enabled,
      permissions: savedPermissions,
      configMeta: { ...defaults.configMeta, ...savedMeta },
      lastSyncAt: saved?.lastSyncAt ? saved.lastSyncAt.toISOString() : null,
      lastError: saved?.lastError ?? null,
      revokedAt: saved?.revokedAt ? saved.revokedAt.toISOString() : null,
    };
  };

  const ytRssRow = savedByKey.get("youtube_public_rss");
  const ytRssStatus: IntegrationStatusValue = ytRssRow
    ? ytRssRow.enabled
      ? youtubeInfo.youtubeTeacherCount > 0
        ? "connected"
        : "configured_readonly"
      : "disconnected"
    : youtubeInfo.youtubeTeacherCount > 0
      ? "connected"
      : "disconnected";

  const ytApiRow = savedByKey.get("youtube_data_api");
  const ytApiStatus: IntegrationStatusValue = !youtubeApiKeySet
    ? "not_configured"
    : ytApiRow && !ytApiRow.enabled
      ? "disconnected"
      : "connected";

  const eduRssRow = savedByKey.get("official_education_rss");
  const eduRssStatus: IntegrationStatusValue = eduRssRow
    ? eduRssRow.enabled
      ? "configured_readonly"
      : "disconnected"
    : "configured_readonly";

  const icsRow = savedByKey.get("calendar_ics_feed");
  const icsMeta = parseJsonObject(icsRow?.configMetaJson);
  const icsTokenVersion =
    typeof icsMeta.tokenVersion === "number" && Number.isFinite(icsMeta.tokenVersion)
      ? Math.max(1, Math.trunc(icsMeta.tokenVersion))
      : 1;
  const icsEnabled = icsRow ? icsRow.enabled && icsRow.status !== "disconnected" : true;
  const icsStatus: IntegrationStatusValue = !getLocalSessionSecret()
    ? "not_configured"
    : icsEnabled
      ? "connected"
      : "disconnected";

  const notifRow = savedByKey.get("browser_notifications");
  const notifEnabled = notifRow ? notifRow.enabled : false;
  const notifStatus: IntegrationStatusValue = notifEnabled
    ? "connected"
    : "disconnected";

  const storageStatus: IntegrationStatusValue =
    storageMode === "local_dev" && !localFallback ? "not_configured" : "connected";

  return [
    {
      ...buildItem("youtube_public_rss", {
        titleAr: "خلاصات يوتيوب العامة للمعلمين (Atom RSS)",
        descriptionAr:
          "يتابع قنوات المعلمين المختارين عبر خلاصات Atom RSS المجانية بدون الحاجة لمفتاح API.",
        category: "content_feed",
        status: ytRssStatus,
        enabled: ytRssRow ? ytRssRow.enabled : youtubeInfo.youtubeTeacherCount > 0,
        costTier: "free",
        permissions: ["read:public_youtube_rss"],
        configMeta: {
          selectedTeacherCount: youtubeInfo.selectedTeacherIds.length,
          youtubeTeacherCount: youtubeInfo.youtubeTeacherCount,
        },
        missingEnvVars: [],
        canSync: true,
        canToggle: true,
        canRevoke: false,
      }),
      status: ytRssStatus,
    },
    {
      ...buildItem("youtube_data_api", {
        titleAr: "YouTube Data API v3 (البحث المتقدم)",
        descriptionAr:
          "يُستخدم للبحث الحي وحلّ معرّفات القنوات غير المربوطة عند توفر YOUTUBE_API_KEY.",
        category: "api_enrichment",
        status: ytApiStatus,
        enabled: youtubeApiKeySet && (ytApiRow ? ytApiRow.enabled : true),
        costTier: "free_tier",
        permissions: ["read:youtube_search", "read:youtube_channels"],
        configMeta: {
          configured: youtubeApiKeySet,
        },
        missingEnvVars: youtubeApiKeySet ? [] : ["YOUTUBE_API_KEY"],
        canSync: youtubeApiKeySet,
        canToggle: youtubeApiKeySet,
        canRevoke: false,
      }),
      status: ytApiStatus,
      enabled: youtubeApiKeySet && (ytApiRow ? ytApiRow.enabled : true),
    },
    {
      ...buildItem("official_education_rss", {
        titleAr: "بوابات التعليم الرسمية (وزارة التربية والتعليم / القاهرة)",
        descriptionAr:
          "مصادر قراءة رسمية مجانية لمتابعة أخبار الامتحانات والقرارات الدراسية.",
        category: "official_updates",
        status: eduRssStatus,
        enabled: eduRssRow ? eduRssRow.enabled : true,
        costTier: "free",
        permissions: ["read:official_education_feeds"],
        configMeta: {
          sources: ["moe.gov.eg", "emis.gov.eg", "cairo.gov.eg/ar/rss"],
        },
        missingEnvVars: [],
        canSync: true,
        canToggle: true,
        canRevoke: false,
      }),
      status: eduRssStatus,
    },
    {
      ...buildItem("calendar_ics_feed", {
        titleAr: "موجز التقويم الشخصي (iCal .ics)",
        descriptionAr:
          "رابط اشتراك تقويم موقّع بـ HMAC وقابل للإلغاء لتصدير مواعيدك ومهامك لأي تطبيق تقويم.",
        category: "calendar_sync",
        status: icsStatus,
        enabled: icsEnabled,
        costTier: "free",
        permissions: ["read:calendar_events", "read:task_deadlines"],
        configMeta: {
          tokenVersion: icsTokenVersion,
          hasActiveFeed: Boolean(icsEnabled && getLocalSessionSecret()),
        },
        missingEnvVars: getLocalSessionSecret() ? [] : ["APP_SESSION_SECRET"],
        canSync: false,
        canToggle: true,
        canRevoke: true,
      }),
      status: icsStatus,
      enabled: icsEnabled,
    },
    {
      ...buildItem("browser_notifications", {
        titleAr: "تنبيهات المتصفح والتذكيرات داخل التطبيق",
        descriptionAr:
          "تذكيرات المهام والمواعيد اليومية عبر إشعارات المتصفح المحلية بدون خدمات مدفوعة.",
        category: "notifications",
        status: notifStatus,
        enabled: notifEnabled,
        costTier: "free",
        permissions: ["notify:browser_local", "notify:in_app_reminders"],
        configMeta: {
          browserPermission: (notifRow ? parseJsonObject(notifRow.configMetaJson).browserPermission : null) ?? "default",
        },
        missingEnvVars: [],
        canSync: false,
        canToggle: true,
        canRevoke: true,
      }),
      status: notifStatus,
      enabled: notifEnabled,
    },
    {
      providerKey: "file_storage",
      titleAr: "مخزن الملفات والمرفقات",
      descriptionAr:
        storageMode === "local_dev"
          ? "يعمل حاليًا عبر التخزين المحلي التطويري (.local-storage) بدون تكلفة."
          : `متصل بمخزن الملفات (${storageMode}).`,
      category: "storage",
      status: storageStatus,
      enabled: storageStatus === "connected",
      costTier: storageMode === "local_dev" ? "free" : "optional_paid",
      permissions: ["read:attachments", "write:attachments"],
      configMeta: {
        storageMode,
        localFallbackEnabled: localFallback,
      },
      lastSyncAt: null,
      lastError: null,
      revokedAt: null,
      missingEnvVars:
        storageMode === "local_dev"
          ? [
              "STUDYFLOW_STORAGE_ENDPOINT",
              "STUDYFLOW_STORAGE_BUCKET",
              "STUDYFLOW_STORAGE_REGION",
              "STUDYFLOW_STORAGE_ACCESS_KEY_ID",
              "STUDYFLOW_STORAGE_SECRET_ACCESS_KEY",
            ]
          : [],
      canSync: false,
      canToggle: false,
      canRevoke: false,
    },
    {
      providerKey: "ai_providers",
      titleAr: "مزوّدو الذكاء الاصطناعي والتنسيق",
      descriptionAr: externalAiAvailable
        ? "المحرك المحلي الحتمي نشط مع توفر مزوّد خارجي مهيأ."
        : "المحرك المحلي الحتمي (صفر تكلفة) نشط حاليًا؛ المزوّدات الخارجية غير مهيأة.",
      category: "ai_models",
      status: externalAiAvailable ? "connected" : "configured_readonly",
      enabled: true,
      costTier: "mixed",
      permissions: ["run:deterministic_local", ...(externalAiAvailable ? ["run:external_llm"] : [])],
      configMeta: {
        allowExternalAi: ENV.allowExternalAi,
        providers: aiProviders.map(p => ({
          id: p.id,
          labelAr: p.labelAr,
          status: p.available ? "connected" : "not_configured",
          zeroCost: p.zeroCost,
          chargeRisk: p.chargeRisk,
        })),
      },
      lastSyncAt: null,
      lastError: null,
      revokedAt: null,
      missingEnvVars: externalAiAvailable ? [] : ["AI_API_KEY", "NVIDIA_API_KEY", "GEMINI_API_KEY"],
      canSync: false,
      canToggle: false,
      canRevoke: false,
    },
  ];
}

export async function updateIntegrationConnection(
  userId: number,
  providerKeyInput: string,
  action: IntegrationAction,
  meta?: Record<string, unknown>,
) {
  const providerKey = assertProviderKey(providerKeyInput);
  if (providerKey === "file_storage" || providerKey === "ai_providers") {
    throw new Error("حالة هذا التكامل تُدار تلقائيًا عبر إعدادات البيئة ولا يمكن تعديلها يدويًا.");
  }

  const existing = await getIntegrationConnection(userId, providerKey);
  const existingMeta = parseJsonObject(existing?.configMetaJson);
  const safeMeta = sanitizeSafeConfigMeta(meta);

  if (action === "connect") {
    if (providerKey === "youtube_data_api" && !ENV.youtubeApiKey.trim()) {
      throw new Error("لا يمكن تفعيل YouTube Data API v3 قبل إعداد YOUTUBE_API_KEY.");
    }
    if (providerKey === "calendar_ics_feed" && !getLocalSessionSecret()) {
      throw new Error("مفتاح توقيع الجلسات غير مهيأ لتشغيل رابط التقويم.");
    }
    const nextStatus: IntegrationStatusValue =
      providerKey === "official_education_rss" ? "configured_readonly" : "connected";
    const nextMeta = {
      ...existingMeta,
      ...safeMeta,
      ...(providerKey === "calendar_ics_feed"
        ? {
            tokenVersion:
              typeof existingMeta.tokenVersion === "number" && Number.isFinite(existingMeta.tokenVersion)
                ? Math.max(1, Math.trunc(existingMeta.tokenVersion))
                : 1,
          }
        : {}),
    };
    await upsertIntegrationConnection(userId, {
      providerKey,
      status: nextStatus,
      enabled: true,
      permissionsJson: existing?.permissionsJson ?? JSON.stringify([]),
      configMetaJson: JSON.stringify(nextMeta),
      lastError: null,
      revokedAt: null,
    });
  } else if (action === "disconnect") {
    await upsertIntegrationConnection(userId, {
      providerKey,
      status: "disconnected",
      enabled: false,
      permissionsJson: existing?.permissionsJson ?? JSON.stringify([]),
      configMetaJson: JSON.stringify({ ...existingMeta, ...safeMeta }),
    });
  } else if (action === "revoke") {
    const prevVersion =
      typeof existingMeta.tokenVersion === "number" && Number.isFinite(existingMeta.tokenVersion)
        ? Math.max(1, Math.trunc(existingMeta.tokenVersion))
        : 1;
    const now = new Date();
    await upsertIntegrationConnection(userId, {
      providerKey,
      status: "disconnected",
      enabled: false,
      permissionsJson: existing?.permissionsJson ?? JSON.stringify([]),
      configMetaJson: JSON.stringify({
        ...existingMeta,
        ...safeMeta,
        tokenVersion: prevVersion + 1,
      }),
      revokedAt: now,
    });
    await recordStudentActivityEvent({
      userId,
      eventType: "integration.revoked",
      entityType: "integration",
      entityId: providerKey,
      summary: `تم إلغاء صلاحية وتوقيع التكامل: ${providerKey}`,
      metadata: { providerKey, tokenVersion: prevVersion + 1 },
    }).catch(() => {});
  } else if (action === "configure") {
    const mergedMeta = { ...existingMeta, ...safeMeta };
    await upsertIntegrationConnection(userId, {
      providerKey,
      status: (existing?.status as IntegrationStatusValue) ?? "disconnected",
      enabled: existing?.enabled ?? false,
      permissionsJson: existing?.permissionsJson ?? JSON.stringify([]),
      configMetaJson: JSON.stringify(mergedMeta),
    });
  }

  const all = await listIntegrations(userId);
  return all.find(item => item.providerKey === providerKey) ?? null;
}

export async function triggerManualSync(
  userId: number,
  providerKeyInput: string,
  options: { now?: Date } = {},
) {
  const providerKey = assertProviderKey(providerKeyInput);
  const now = options.now ?? new Date();
  const existing = await getIntegrationConnection(userId, providerKey);

  if (existing?.lastSyncAt) {
    const elapsedMs = now.getTime() - new Date(existing.lastSyncAt).getTime();
    if (elapsedMs >= 0 && elapsedMs < SYNC_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((SYNC_COOLDOWN_MS - elapsedMs) / 1_000),
      );
      return {
        ok: false as const,
        rateLimited: true as const,
        retryAfterSeconds,
        providerKey,
        syncedAt: new Date(existing.lastSyncAt).toISOString(),
        syncedCount: 0,
        summaryAr: `يرجى الانتظار ${retryAfterSeconds} ثانية قبل إعادة المزامنة.`,
      };
    }
  }

  let syncedCount = 0;
  let summaryAr = "تمت المزامنة بنجاح.";
  let syncError: string | null = null;
  let nextStatus: IntegrationStatusValue =
    (existing?.status as IntegrationStatusValue) ?? "connected";

  if (providerKey === "youtube_public_rss") {
    const profile = await getStudentProfile(userId).catch(() => null);
    if (!profile) {
      syncedCount = 0;
      summaryAr = "لا يوجد ملف طالب مكتمل بعد لفحص قنوات المعلمين.";
      nextStatus = "disconnected";
    } else {
      try {
        const result = await scanSelectedTeacherSources(
          {
            educationSystem: profile.educationSystem,
            gradeYear: profile.gradeYear,
            subjectIds: profile.subjectIds,
            teacherSelections: profile.teacherSelections,
            selection: profile.selection,
          },
          now,
        );
        syncedCount = result.updates.length;
        nextStatus = "connected";
        summaryAr =
          syncedCount > 0
            ? `تم فحص خلاصات يوتيوب العامة ورصد ${syncedCount} تحديثًا.`
            : "تم فحص خلاصات يوتيوب العامة؛ لا توجد تحديثات جديدة حاليًا.";
      } catch (error) {
        syncError = error instanceof Error ? error.message.slice(0, 300) : "فشل الاتصال بخلاصة يوتيوب";
        nextStatus = "error";
        summaryAr = `تعذّرت مزامنة يوتيوب حاليًا: ${syncError}`;
      }
    }
  } else if (providerKey === "official_education_rss") {
    const profile = await getStudentProfile(userId).catch(() => null);
    try {
      const result = await scanOfficialEducationSources(
        {
          educationSystem: profile?.educationSystem ?? "baccalaureate",
          gradeYear: profile?.gradeYear ?? "الصف الثاني الثانوي – دفعة 2027",
          subjects: profile?.subjects ?? [],
        },
        now,
      );
      syncedCount = result.updates.length;
      nextStatus = "configured_readonly";
      summaryAr =
        syncedCount > 0
          ? `تم فحص بوابات التعليم الرسمية ورصد ${syncedCount} تحديثًا.`
          : "تم فحص بوابات التعليم الرسمية بنجاح؛ لا توجد تحديثات جديدة.";
    } catch (error) {
      syncError = error instanceof Error ? error.message.slice(0, 300) : "تعذّر الوصول للمصادر الرسمية";
      nextStatus = "error";
      summaryAr = `تعذّرت مزامنة المصادر الرسمية: ${syncError}`;
    }
  } else if (providerKey === "youtube_data_api") {
    if (!ENV.youtubeApiKey.trim()) {
      throw new Error("YouTube Data API v3 غير مهيأ (YOUTUBE_API_KEY غير موجود).");
    }
    nextStatus = "connected";
    summaryAr = "تم التحقق من جاهزية YouTube Data API v3.";
  } else {
    throw new Error("هذا التكامل لا يدعم المزامنة اليدوية.");
  }

  await upsertIntegrationConnection(userId, {
    providerKey,
    status: nextStatus,
    enabled: nextStatus === "connected" || nextStatus === "configured_readonly" || nextStatus === "error",
    permissionsJson: existing?.permissionsJson ?? JSON.stringify([]),
    configMetaJson: existing?.configMetaJson ?? JSON.stringify({}),
    lastSyncAt: now,
    lastError: syncError,
  });

  await recordStudentActivityEvent({
    userId,
    eventType: "integration.manual_sync",
    entityType: "integration",
    entityId: providerKey,
    summary: summaryAr,
    metadata: {
      providerKey,
      syncedCount,
      hasError: Boolean(syncError),
    },
  }).catch(() => {});

  return {
    ok: syncError === null,
    rateLimited: false as const,
    retryAfterSeconds: 0,
    providerKey,
    syncedAt: now.toISOString(),
    syncedCount,
    summaryAr,
  };
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function formatIcsDateUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function formatIcsDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

export async function buildIcsCalendarForUser(userId: number): Promise<string> {
  const [calendarItems, taskRows] = await Promise.all([
    listCalendarEvents(userId, "Africa/Cairo").catch(() => []),
    listTasks(userId).catch(() => []),
  ]);

  const nowStamp = formatIcsDateUtc(new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StudyFlow//NextGen Calendar//AR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:StudyFlow Study Calendar",
    "X-WR-TIMEZONE:Africa/Cairo",
  ];

  const seenUids = new Set<string>();

  for (const item of calendarItems) {
    if (item.source === "routine") continue;
    const startAt = item.startAt instanceof Date ? item.startAt : new Date(item.startAt);
    if (!Number.isFinite(startAt.getTime())) continue;
    const uid = `${item.id}@studyflow.local`;
    seenUids.add(uid);

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowStamp}`);
    if (item.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDateOnly(startAt)}`);
      const endDate = item.endAt ? new Date(item.endAt) : new Date(startAt.getTime() + 86_400_000);
      lines.push(`DTEND;VALUE=DATE:${formatIcsDateOnly(endDate)}`);
    } else {
      lines.push(`DTSTART:${formatIcsDateUtc(startAt)}`);
      const endDate = item.endAt ? new Date(item.endAt) : new Date(startAt.getTime() + 3_600_000);
      lines.push(`DTEND:${formatIcsDateUtc(endDate)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(item.title)}`);
    if (item.source === "task") {
      lines.push(
        `STATUS:${item.completed ? "COMPLETED" : "CONFIRMED"}`,
      );
      lines.push(`DESCRIPTION:${escapeIcsText("مهمة مجدولة في StudyFlow")}`);
    } else {
      lines.push("STATUS:CONFIRMED");
    }
    lines.push("END:VEVENT");
  }

  for (const task of taskRows) {
    if (!task.dueAt) continue;
    const uid = `task-${task.id}@studyflow.local`;
    if (seenUids.has(uid)) continue;
    const dueAt = task.dueAt instanceof Date ? task.dueAt : new Date(task.dueAt);
    if (!Number.isFinite(dueAt.getTime())) continue;

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${formatIcsDateOnly(dueAt)}`);
    lines.push(`DTEND;VALUE=DATE:${formatIcsDateOnly(new Date(dueAt.getTime() + 86_400_000))}`);
    lines.push(`SUMMARY:${escapeIcsText(task.title)}`);
    lines.push(`STATUS:${task.status === "done" ? "COMPLETED" : "CONFIRMED"}`);
    if (task.notes) {
      lines.push(`DESCRIPTION:${escapeIcsText(task.notes.slice(0, 400))}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

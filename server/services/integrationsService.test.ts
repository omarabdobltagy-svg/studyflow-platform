import { beforeEach, describe, expect, it, vi } from "vitest";

const memoryConnections = new Map<string, any>();
const auditEvents: any[] = [];
let mockProfile: any = null;
let mockCalendarItems: any[] = [];
let mockTasks: any[] = [];

vi.mock("../db", () => ({
  listIntegrationConnections: vi.fn(async (userId: number) =>
    [...memoryConnections.values()].filter(row => row.userId === userId),
  ),
  getIntegrationConnection: vi.fn(async (userId: number, providerKey: string) =>
    memoryConnections.get(`${userId}::${providerKey}`) ?? null,
  ),
  upsertIntegrationConnection: vi.fn(async (userId: number, input: any) => {
    const key = `${userId}::${input.providerKey}`;
    const existing = memoryConnections.get(key);
    const saved = {
      id: existing?.id ?? memoryConnections.size + 1,
      userId,
      providerKey: input.providerKey,
      status: input.status,
      enabled: input.enabled,
      permissionsJson: input.permissionsJson,
      configMetaJson: input.configMetaJson,
      lastSyncAt: input.lastSyncAt !== undefined ? input.lastSyncAt : (existing?.lastSyncAt ?? null),
      lastError: input.lastError !== undefined ? input.lastError : (existing?.lastError ?? null),
      revokedAt: input.revokedAt !== undefined ? input.revokedAt : (existing?.revokedAt ?? null),
      createdAt: existing?.createdAt ?? new Date(),
      updatedAt: new Date(),
    };
    memoryConnections.set(key, saved);
    return saved;
  }),
  getStudentProfile: vi.fn(async () => mockProfile),
  listCalendarEvents: vi.fn(async () => mockCalendarItems),
  listTasks: vi.fn(async () => mockTasks),
  recordStudentActivityEvent: vi.fn(async (event: any) => {
    auditEvents.push(event);
    return auditEvents.length;
  }),
}));

vi.mock("../official-education-monitor", () => ({
  scanOfficialEducationSources: vi.fn(async () => ({
    checkedAt: new Date().toISOString(),
    updates: [
      {
        externalId: "edu-1",
        sourceId: "moe_main",
        sourceLabel: "وزارة التربية والتعليم",
        sourceHost: "moe.gov.eg",
        title: "إعلان جدول المراجعة",
        excerpt: "تفاصيل المراجعة",
        url: "https://moe.gov.eg/ar/",
        publishedAt: null,
        observedAt: new Date().toISOString(),
        impactType: "general",
        confidence: "medium",
        affectedSubjects: [],
      },
    ],
    sources: [],
  })),
}));

vi.mock("../teacher-content-monitor", async importOriginal => {
  const actual = await importOriginal<typeof import("../teacher-content-monitor")>();
  return {
    ...actual,
    scanSelectedTeacherSources: vi.fn(async () => ({
      updates: [],
      scanState: {},
      resolvedChannels: {},
    })),
  };
});

import {
  buildIcsCalendarForUser,
  getCalendarFeedInfo,
  INTEGRATION_PROVIDER_KEYS,
  listIntegrations,
  triggerManualSync,
  updateIntegrationConnection,
  verifyCalendarFeedSignature,
} from "./integrationsService";

describe("integrationsService", () => {
  beforeEach(() => {
    memoryConnections.clear();
    auditEvents.length = 0;
    mockProfile = null;
    mockCalendarItems = [];
    mockTasks = [];
    delete process.env.YOUTUBE_API_KEY;
    delete process.env.AI_API_KEY;
    delete process.env.NVIDIA_API_KEY;
    delete process.env.GEMINI_API_KEY;
  });

  it("lists all 7 canonical integrations with honest credential and teacher-channel status", async () => {
    mockProfile = {
      userId: 5,
      educationSystem: "baccalaureate",
      gradeYear: "الصف الثاني الثانوي – دفعة 2027",
      subjectIds: ["ARB_G2_BAC"],
      subjects: ["اللغة العربية"],
      teacherSelections: { ARB_G2_BAC: "T_AR_MOHAMED_SALAH" },
      selection: {},
    };

    const items = await listIntegrations(5);
    expect(items.map(i => i.providerKey)).toEqual([...INTEGRATION_PROVIDER_KEYS]);

    const ytRss = items.find(i => i.providerKey === "youtube_public_rss")!;
    expect(ytRss.status).toBe("connected");
    expect(ytRss.costTier).toBe("free");

    const ytApi = items.find(i => i.providerKey === "youtube_data_api")!;
    expect(ytApi.status).toBe("not_configured");
    expect(ytApi.missingEnvVars).toContain("YOUTUBE_API_KEY");

    const eduRss = items.find(i => i.providerKey === "official_education_rss")!;
    expect(eduRss.status).toBe("configured_readonly");

    const aiProv = items.find(i => i.providerKey === "ai_providers")!;
    expect(aiProv.status).toBe("configured_readonly");
  });

  it("generates revocable HMAC-signed calendar feed tokens and invalidates old tokens upon revoke", async () => {
    const info1 = await getCalendarFeedInfo(12);
    expect(info1.enabled).toBe(true);
    expect(info1.feedPath).toMatch(/^\/api\/calendar\/export\.ics\?uid=12&sig=[a-f0-9]{64}$/);

    const sig1 = new URL(`http://localhost${info1.feedPath}`).searchParams.get("sig")!;
    expect(await verifyCalendarFeedSignature(12, sig1)).toBe(true);
    expect(await verifyCalendarFeedSignature(12, "0".repeat(64))).toBe(false);

    await updateIntegrationConnection(12, "calendar_ics_feed", "revoke");
    expect(await verifyCalendarFeedSignature(12, sig1)).toBe(false);

    await updateIntegrationConnection(12, "calendar_ics_feed", "connect");
    const info2 = await getCalendarFeedInfo(12);
    const sig2 = new URL(`http://localhost${info2.feedPath}`).searchParams.get("sig")!;
    expect(sig2).not.toBe(sig1);
    expect(await verifyCalendarFeedSignature(12, sig2)).toBe(true);
    expect(await verifyCalendarFeedSignature(12, sig1)).toBe(false);
  });

  it("enforces manual sync cooldown rate limit and logs audit events", async () => {
    const t0 = new Date("2026-12-08T10:00:00.000Z");
    const first = await triggerManualSync(9, "official_education_rss", { now: t0 });
    expect(first.ok).toBe(true);
    expect(first.rateLimited).toBe(false);
    expect(first.syncedCount).toBe(1);
    expect(auditEvents).toHaveLength(1);
    expect(auditEvents[0].eventType).toBe("integration.manual_sync");

    const t1 = new Date("2026-12-08T10:00:20.000Z");
    const second = await triggerManualSync(9, "official_education_rss", { now: t1 });
    expect(second.ok).toBe(false);
    expect(second.rateLimited).toBe(true);
    expect(second.retryAfterSeconds).toBe(40);
  });

  it("builds valid RFC 5545 VCALENDAR output for events and task deadlines", async () => {
    mockCalendarItems = [
      {
        id: "event-1",
        title: "امتحان اللغة العربية; الشهري",
        type: "event",
        startAt: new Date("2026-12-10T09:00:00.000Z"),
        endAt: new Date("2026-12-10T10:30:00.000Z"),
        allDay: false,
        source: "event",
      },
    ];
    mockTasks = [
      {
        id: 22,
        title: "حل واجب النحو, الوحدة الأولى",
        notes: "صفحة 14\nمراجعة",
        status: "todo",
        dueAt: new Date("2026-12-11T12:00:00.000Z"),
      },
    ];

    const ics = await buildIcsCalendarForUser(3);
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("VERSION:2.0\r\n");
    expect(ics).toContain("BEGIN:VEVENT\r\n");
    expect(ics).toContain("SUMMARY:امتحان اللغة العربية\\; الشهري\r\n");
    expect(ics).toContain("SUMMARY:حل واجب النحو\\, الوحدة الأولى\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");
  });
});

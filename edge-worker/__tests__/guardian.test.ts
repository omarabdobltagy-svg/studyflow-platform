import { afterEach, describe, expect, it, vi } from "vitest";
import { createScenarioState } from "../../core/scenarios";
import {
  BOT_WELCOME,
  cairoDate,
  cairoHour,
  guardianAlertText,
  guardianSnapshotText,
  inactivityFor,
  ownPhoneFromContact,
  runGuardianAlertPass,
  type BotDb,
} from "../guardian";

/**
 * الرقم اللي تليجرام بيبعته هو الطريق الوحيد للربط، فالحاجة اللي بتتفلتر هنا
 * هي أمن الحساب كله: `contact.user_id` لازم يساوي `from.id`، وإلا الرقم ده
 * ممكن يكون رقم حد تاني اتبعت من دفتر تليفونات اللي بيكلم البوت.
 */
describe("الرقم بيتقبل بس لو تليجرام قال إنه بتاع صاحبه", () => {
  it("رقم صاحبه: user_id مطابق لـ from.id", () => {
    expect(ownPhoneFromContact({ phone_number: "201234567890", user_id: 555 }, 555)).toBe("+201234567890");
  });

  it("رقم حد تاني: user_id مختلف", () => {
    expect(ownPhoneFromContact({ phone_number: "201234567890", user_id: 999 }, 555)).toBeNull();
  });

  it("مفيش user_id: مفيش إثبات", () => {
    expect(ownPhoneFromContact({ phone_number: "201234567890" }, 555)).toBeNull();
  });

  it("مفيش مرسل: مفيش إثبات", () => {
    expect(ownPhoneFromContact({ phone_number: "201234567890", user_id: 555 }, undefined)).toBeNull();
  });

  it("الصيغة المحلية بتتحول لنفس الشكل", () => {
    expect(ownPhoneFromContact({ phone_number: "+20 123 456 7890", user_id: 7 }, 7)).toBe("+201234567890");
  });
});

/** الحالة الجاهزة فيها تعرّضات مزروعة؛ الاختبار بيمسحها عشان النشاط الوحيد
 *  اللي بيتقاس هو اللي بنحطه بنفسنا. */
function blankState() {
  const state = createScenarioState("normal");
  state.lessonStates = {};
  state.todayIso = "2026-12-21";
  return state;
}

describe("الغياب بيتقاس من نشاط حقيقي", () => {
  it("آخر يوم فيه درس خلص = آخر نشاط", () => {
    const state = blankState();
    state.dailyLog = { "2026-12-17": { planned: 5, completed: 2 } };
    const at = new Date("2026-12-21T12:00:00+02:00");
    const info = inactivityFor(state, at);
    expect(info.lastActiveDate).toBe("2026-12-17");
    expect(info.days).toBe(4);
  });

  it("يوم من غير خطة مش غياب ومش نشاط", () => {
    const state = blankState();
    state.dailyLog = { "2026-12-18": { planned: 0, completed: 0 }, "2026-12-17": { planned: 4, completed: 1 } };
    const info = inactivityFor(state, new Date("2026-12-21T12:00:00+02:00"));
    expect(info.lastActiveDate).toBe("2026-12-17");
    expect(info.days).toBe(4);
  });

  it("حساب لسه ما بدأش: مفيش آخر نشاط", () => {
    const state = blankState();
    state.dailyLog = {};
    const info = inactivityFor(state, new Date("2026-12-21T12:00:00+02:00"));
    expect(info.lastActiveDate).toBeNull();
    expect(Number.isFinite(info.days)).toBe(false);
  });
});

describe("نص التنبيه: أب مابيعرفش حاجة عن المنصة لازم يفهمه", () => {
  const info = {
    days: 3,
    lastActiveDate: "2026-12-18",
    week: { planned: 14, completed: 2 },
    today: { planned: 5, completed: 0 },
    openMoved: 3,
  };

  it("بيقول مين، وعمل إيه، وآخر مرة امتى", () => {
    const text = guardianAlertText(info, "عمر");
    expect(text).toContain("عمر بقاله 3 أيام ماعملش حاجة على مِحور.");
    expect(text).toContain("آخر حاجة عملها كانت 18 ديسمبر");
    expect(text).toContain("خلّص 2 من 14 درس");
  });

  it("الطلب لوحده في الآخر", () => {
    const text = guardianAlertText(info, "عمر");
    const lines = text.split("\n").filter(Boolean);
    expect(lines[lines.length - 1]).toBe("ممكن تسأله عن دروسه النهاردة؟");
  });

  it("مفيش كلام إداري ومفيش مخرج", () => {
    const text = guardianAlertText(info, "عمر");
    for (const word of ["بند", "عنصر", "مستوى", "مراجعة إدارة", "تجاهل"]) expect(text).not.toContain(word);
  });

  it("يوم واحد بيتكتب مفرد", () => {
    expect(guardianAlertText({ ...info, days: 1 }, "عمر")).toContain("بقاله 1 يوم");
  });

  it("من غير اسم: بيقول «الطالب» مش سطر فاضي", () => {
    expect(guardianAlertText(info, null)).toContain("الطالب بقاله");
  });

  it("رسالة الترحيب فيها زرار الرقم ومفيش كود", () => {
    expect(BOT_WELCOME).toContain("شارك رقمي");
    expect(BOT_WELCOME).not.toContain("CODE");
    expect(BOT_WELCOME).not.toContain("كود");
    expect(BOT_WELCOME).not.toContain("بند");
  });

  it("جواب «حالته إيه» بيقول هو واقف فين بالأرقام", () => {
    const text = guardianSnapshotText(info, "2026-12-21", "عمر");
    expect(text).toContain("عمر");
    expect(text).toContain("الأسبوع: 2 من 14 درس.");
    expect(text).not.toContain("بند");
  });
});

describe("وقت القاهرة", () => {
  it("الساعة ١٢ بالليل القاهرة = ٢٢ UTC من اليوم اللي قبله", () => {
    const at = new Date("2026-12-21T22:00:00Z");
    expect(cairoDate(at)).toBe("2026-12-22");
    expect(cairoHour(at)).toBe(0);
  });
});

/* ---- الحلقة -------------------------------------------------------------- */

function fakeDb(rows: Array<{ chat_id: string; user_id: string; last_alert_at: string | null }>, prefs: number | null) {
  const updates: Array<{ sql: string; values: unknown[] }> = [];
  const db = {
    prepare(sql: string) {
      const statement = (values: unknown[]) => ({
        async first() {
          if (sql.includes("guardian_prefs")) return prefs === null ? null : { alerts_enabled: prefs };
          return null;
        },
        async all() {
          if (sql.includes("FROM guardian_chats")) return { results: rows };
          return { results: [] };
        },
        async run() {
          updates.push({ sql, values });
          return {};
        },
      });
      return Object.assign(statement([]), { bind: (...values: unknown[]) => statement(values) });
    },
  };
  return { db: db as unknown as BotDb, updates };
}

describe("حلقة التنبيه", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubTelegram() {
    const sent: Array<{ chat_id: string; text: string }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: { body?: string }) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as { chat_id: string; text: string };
        sent.push(body);
        return { ok: true } as Response;
      }),
    );
    return sent;
  }

  function stateWith(activeOn: string | null) {
    const state = blankState();
    state.dailyLog = activeOn ? { [activeOn]: { planned: 5, completed: 2 } } : {};
    return state;
  }

  it("بيتبعت لما يكون فيه غياب", async () => {
    const sent = stubTelegram();
    const { db } = fakeDb([{ chat_id: "111", user_id: "u1", last_alert_at: null }], null);
    const result = await runGuardianAlertPass(
      { DB: db, TELEGRAM_BOT_TOKEN: "t" },
      async () => stateWith("2026-12-17"),
      new Date("2026-12-21T12:00:00+02:00"),
    );
    expect(result.sent).toBe(1);
    expect(sent[0].chat_id).toBe("111");
    expect(sent[0].text).toContain("بقاله 4 أيام ماعملش حاجة على مِحور.");
  });

  it("مابيتبعتش لطالب شغال", async () => {
    const sent = stubTelegram();
    const { db } = fakeDb([{ chat_id: "111", user_id: "u1", last_alert_at: null }], null);
    const result = await runGuardianAlertPass(
      { DB: db, TELEGRAM_BOT_TOKEN: "t" },
      async () => stateWith("2026-12-20"),
      new Date("2026-12-21T12:00:00+02:00"),
    );
    expect(result.sent).toBe(0);
    expect(sent).toHaveLength(0);
    expect(result.skipped.active).toBe(1);
  });

  it("الطالب اللي وقّف التنبيه: مفيش رسالة", async () => {
    const sent = stubTelegram();
    const { db } = fakeDb([{ chat_id: "111", user_id: "u1", last_alert_at: null }], 0);
    const result = await runGuardianAlertPass(
      { DB: db, TELEGRAM_BOT_TOKEN: "t" },
      async () => stateWith("2026-12-17"),
      new Date("2026-12-21T12:00:00+02:00"),
    );
    expect(result.sent).toBe(0);
    expect(sent).toHaveLength(0);
    expect(result.skipped.disabled).toBe(1);
  });

  it("مابيتبعتش مرتين في ٣ أيام", async () => {
    const sent = stubTelegram();
    const { db } = fakeDb([{ chat_id: "111", user_id: "u1", last_alert_at: "2026-12-19T12:00:00+02:00" }], null);
    const result = await runGuardianAlertPass(
      { DB: db, TELEGRAM_BOT_TOKEN: "t" },
      async () => stateWith("2026-12-17"),
      new Date("2026-12-21T12:00:00+02:00"),
    );
    expect(result.sent).toBe(0);
    expect(result.skipped.throttled).toBe(1);
  });

  it("بالليل مابيخرجش تنبيه", async () => {
    const sent = stubTelegram();
    const { db } = fakeDb([{ chat_id: "111", user_id: "u1", last_alert_at: null }], null);
    const result = await runGuardianAlertPass(
      { DB: db, TELEGRAM_BOT_TOKEN: "t" },
      async () => stateWith("2026-12-17"),
      new Date("2026-12-21T02:00:00+02:00"),
    );
    expect(result.sent).toBe(0);
    expect(sent).toHaveLength(0);
    expect(result.skipped.quietHours).toBe(1);
  });

  it("حساب لسه ما بدأش مابيتنبّهش عليه", async () => {
    const sent = stubTelegram();
    const { db } = fakeDb([{ chat_id: "111", user_id: "u1", last_alert_at: null }], null);
    const result = await runGuardianAlertPass(
      { DB: db, TELEGRAM_BOT_TOKEN: "t" },
      async () => stateWith(null),
      new Date("2026-12-21T12:00:00+02:00"),
    );
    expect(result.sent).toBe(0);
    expect(sent).toHaveLength(0);
    expect(result.skipped.noState).toBe(1);
  });

  it("بيسجّل وقت التنبيه عشان مايتكررش", async () => {
    stubTelegram();
    const { db, updates } = fakeDb([{ chat_id: "111", user_id: "u1", last_alert_at: null }], null);
    await runGuardianAlertPass(
      { DB: db, TELEGRAM_BOT_TOKEN: "t" },
      async () => stateWith("2026-12-17"),
      new Date("2026-12-21T12:00:00+02:00"),
    );
    expect(updates.some((u) => u.sql.includes("UPDATE guardian_chats"))).toBe(true);
  });
});

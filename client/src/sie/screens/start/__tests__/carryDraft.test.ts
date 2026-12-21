import { describe, expect, it } from "vitest";
import { carryDraftAnswers, takeGuestAnswers, type CarryClient } from "../carryDraft";
import { emptyDraft, saveDraft, FLOW_STORAGE_KEY, type StartDraft } from "../flow";
import { DEVICE_DATA_KEYS } from "../../../core/deviceKeys";

/**
 * النقل من الجهاز للحساب.
 *
 * العيب اللي الملف ده بيحميه: حساب جديد كان بيطلع بخطة فاضية، والدفت على
 * السيرفر فيه الاسم بس. النقل كان جوه `catch {}` فاضي، فمفيش حد عرف السبب.
 * الاختبارات دي بتقول بالظبط إيه اللي بيتبعت، وإمتى بيتقال إنه فشل.
 */

const SESSION_KEY = "sie:start:flow:this-session:v1";

/** localStorage وsessionStorage صغيرين: الملف يشتغل في node من غير متصفح. */
function installStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed));
  const fake = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
  const holder = globalThis as unknown as { localStorage?: unknown; sessionStorage?: unknown };
  holder.localStorage = fake;
  holder.sessionStorage = fake;
  return store;
}

function fakeClient(fail?: Error & { status?: number }) {
  const calls: Array<{ kind: string; payload: Record<string, unknown>; key?: string }> = [];
  const client: CarryClient = {
    async saveOnboarding(profile, idempotencyKey) {
      calls.push({ kind: "saveOnboarding", payload: profile, key: idempotencyKey });
      if (fail) throw fail;
      return { ok: true };
    },
    async saveOnboardingDraft(draft) {
      calls.push({ kind: "saveOnboardingDraft", payload: draft });
      if (fail) throw fail;
      return { ok: true };
    },
  };
  return { client, calls };
}

/** نفس المسار اللي في التقرير: بكالوريا → تانية ثانوي → هندسة وعلوم حاسب → البرمجة. */
const reportedDraft: StartDraft = {
  ...emptyDraft,
  step: 2,
  systemId: "EG_BACCALAUREATE",
  gradeYear: "G2",
  trackId: "BAC_ENG_CS",
  electiveChoice: { "0": "PROG_AI_G2_BAC" },
  studyDays: 5,
  dayMinutes: 60,
};

function captureFetch() {
  const calls: Array<{ url: string; body: string }> = [];
  const holder = globalThis as unknown as { fetch?: unknown };
  const previous = holder.fetch;
  holder.fetch = async (url: string, init?: { body?: string }) => {
    calls.push({ url: String(url), body: String(init?.body ?? "") });
    return new Response(null, { status: 204 });
  };
  return {
    calls,
    restore: () => {
      holder.fetch = previous;
    },
  };
}

describe("carrying the setup answers into the account", () => {
  it("sends the subjects that were chosen, including the specialization", async () => {
    installStorage();
    saveDraft(reportedDraft);
    const { client, calls } = fakeClient();

    const result = await carryDraftAnswers({ displayName: "طالب قايمة", client, now: 1 });

    expect(result.outcome).toBe("saved");
    const saved = calls.find((call) => call.kind === "saveOnboarding");
    expect(saved, "saveOnboarding must be called").toBeTruthy();
    const subjectIds = saved!.payload.subjectIds as string[];
    expect(subjectIds).toContain("PROG_AI_G2_BAC");
    expect(subjectIds.length).toBeGreaterThanOrEqual(4);
    expect(saved!.payload.systemId).toBe("EG_BACCALAUREATE");
    expect(saved!.payload.trackId).toBe("BAC_ENG_CS");
    expect(saved!.payload.gradeYear).toBe("G2");
    expect(saved!.payload.studentName).toBe("طالب قايمة");
    expect(saved!.key).toBe("carry_1");
    /* والدفت على السيرفر بياخد نفس الإجابات، فشاشة الملف بتفتح عليها. */
    expect(calls.some((call) => call.kind === "saveOnboardingDraft")).toBe(true);
  });

  it("clears the device copy only after the account has it", async () => {
    const store = installStorage();
    saveDraft(reportedDraft);
    const { client } = fakeClient();

    await carryDraftAnswers({ displayName: "طالب", client });

    expect(store.has(FLOW_STORAGE_KEY)).toBe(false);
    expect(store.has(SESSION_KEY)).toBe(false);
  });

  it("refuses a draft that another visitor left on this device", async () => {
    /* المفتاح موجود بس علامة «اتملأ في التاب ده» مش موجودة: ده دفت حد تاني. */
    const store = installStorage({ [FLOW_STORAGE_KEY]: JSON.stringify(reportedDraft) });
    const { client, calls } = fakeClient();

    const result = await carryDraftAnswers({ displayName: "طالب جديد", client });

    expect(result.outcome).toBe("not-this-session");
    expect(calls.length).toBe(0);
    expect(store.has(FLOW_STORAGE_KEY)).toBe(false);
  });

  it("says nothing to the server when there is nothing to carry", async () => {
    installStorage();
    saveDraft({ ...emptyDraft });
    const { client, calls } = fakeClient();

    const result = await carryDraftAnswers({ displayName: "طالب", client });

    expect(result.outcome).toBe("empty");
    expect(calls.length).toBe(0);
  });

  it("reports the refusal instead of swallowing it", async () => {
    installStorage();
    saveDraft(reportedDraft);
    const refusal = Object.assign(new Error("لا توجد مواد صالحة"), { status: 400 });
    const { client } = fakeClient(refusal);
    const fetchSpy = captureFetch();

    try {
      const result = await carryDraftAnswers({ displayName: "طالب", client });

      expect(result.outcome).toBe("failed");
      expect(result.error).toBe("لا توجد مواد صالحة");
      const report = fetchSpy.calls.find((call) => call.url.includes("/api/client-error"));
      expect(report, "a failed carry must reach the error log").toBeTruthy();
      expect(report!.body).toContain("carry-answers");
      expect(report!.body).toContain("لا توجد مواد صالحة");
      expect(report!.body).toContain("400");
    } finally {
      fetchSpy.restore();
    }
  });

  it("keeps the device draft when the account did not get it", async () => {
    const store = installStorage();
    saveDraft(reportedDraft);
    const { client } = fakeClient(Object.assign(new Error("خطأ"), { status: 500 }));
    const fetchSpy = captureFetch();

    try {
      await carryDraftAnswers({ displayName: "طالب", client });
      /* مش بنمسح شغل الطالب لما الحساب ماخدوش. */
      expect(store.has(FLOW_STORAGE_KEY)).toBe(true);
    } finally {
      fetchSpy.restore();
    }
  });
  it("survives the device wipe that sign-up does before the account exists", async () => {
    /* التسجيل بينضّف بيانات الجهاز (claimDeviceFor → forgetDeviceDrafts) قبل ما
       النقل يشتغل، فكان بيمسح دفت الطالب نفسه. الإجابات بتتاخد قبل التسجيل
       وبتتبعت بعده، فالاختبار ده بيعمل نفس الترتيب بالحرف. */
    const store = installStorage();
    saveDraft(reportedDraft);
    const captured = takeGuestAnswers();

    /* التسجيل: كل مفاتيح بيانات الطالب بتتشال من الجهاز. */
    for (const key of DEVICE_DATA_KEYS) store.delete(key);

    const { client, calls } = fakeClient();
    const result = await carryDraftAnswers({ displayName: "طالب", client, draft: captured });

    expect(result.outcome).toBe("saved");
    const saved = calls.find((call) => call.kind === "saveOnboarding");
    expect(saved, "the answers must still reach the account").toBeTruthy();
    expect(saved!.payload.subjectIds as string[]).toContain("PROG_AI_G2_BAC");
    expect((saved!.payload.subjectIds as string[]).length).toBe(4);
    expect(saved!.payload.systemId).toBe("EG_BACCALAUREATE");
  });

  it("carries nothing when the tab itself did not fill the draft", async () => {
    const store = installStorage({ [FLOW_STORAGE_KEY]: JSON.stringify(reportedDraft) });

    expect(takeGuestAnswers()).toBeNull();

    const { client, calls } = fakeClient();
    const result = await carryDraftAnswers({ displayName: "طالب", client, draft: takeGuestAnswers() });

    expect(result.outcome).toBe("not-this-session");
    expect(calls.length).toBe(0);
    expect(store.has(FLOW_STORAGE_KEY)).toBe(false);
  });
});

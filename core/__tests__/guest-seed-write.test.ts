import { describe, expect, it } from "vitest";
import { handleCoreHttp, type CoreStateStore } from "../http";
import type { CoreState } from "../types";

/**
 * زائر جديد من غير كوكيز بياخد sid جديد مع كل طلب، فمفتاح حالة جديد مع كل
 * طلب. لو القراءة نفسها بتحفظ، كل طلب بيكتب نسخة كاملة من الحالة في التخزين
 * — من غير أي سبب، ومن غير أي حد.
 */
function countingStore(): CoreStateStore & { saves: string[] } {
  const map = new Map<string, CoreState>();
  const saves: string[] = [];
  return {
    saves,
    async load(key) {
      return map.get(key) ?? null;
    },
    async save(key, state) {
      saves.push(key);
      map.set(key, structuredClone(state));
    },
  };
}

const guest = (path: string, method = "GET", body?: unknown) => ({
  method,
  path,
  query: {},
  body,
  studentKey: "brand-new-sid",
});

describe("زائر جديد: القراءة ما بتحفظش", () => {
  it("فتح onboarding لحساب جديد مابيكتبش صف", async () => {
    const store = countingStore();
    const res = await handleCoreHttp(guest("/api/core/onboarding"), store);
    expect(res.status).toBe(200);
    expect((res.body as { profile: unknown }).profile).toBeNull();
    expect(store.saves).toEqual([]);
  });

  it("باقي راوتات القراءة اللي بتمر على loadOrSeed كمان مابتكتبش", async () => {
    const store = countingStore();
    for (const path of ["/api/core/memory", "/api/core/decisions", "/api/core/curriculum/graph", "/api/core/plan"]) {
      const res = await handleCoreHttp(guest(path), store);
      expect(res.status).toBe(200);
    }
    expect(store.saves).toEqual([]);
  });

  it("أول كتابة حقيقية بتحفظ — المسودة بتتسجل بمفتاح الزائر", async () => {
    const store = countingStore();
    const res = await handleCoreHttp(
      guest("/api/core/onboarding/draft", "POST", { draft: { step: 2, subjectIds: ["ARB"] } }),
      store,
    );
    expect(res.status).toBe(200);
    expect(store.saves).toEqual(["brand-new-sid"]);
  });
});

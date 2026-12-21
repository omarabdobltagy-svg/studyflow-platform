import { describe, expect, it, vi } from "vitest";
import { createD1StateStore } from "../d1-store";
import { createScenarioState } from "../../core/scenarios";

/**
 * تصحيح isSeed عند التحميل: حساب حقيقي ورث علم الديمو من مسودة زائر قبل
 * ٢١ ديسمبر، فكان بياخد مؤشرات عمر في العربي. التصحيح بيتعمل مرة واحدة،
 * بيتسجل، وpersonalScope ما بيتلمسش — هو بيتقرا من عمود الحساب.
 */
function fakeDb(options: { payload: unknown; personalScope: number | null }) {
  const writes: { key: string; payload: string }[] = [];
  const db = {
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          return {
            async first() {
              if (sql.includes("FROM accounts")) return { personal_scope: options.personalScope };
              if (sql.includes("FROM states")) return { payload: JSON.stringify(options.payload) };
              return null;
            },
            async run() {
              if (sql.includes("INTO states")) {
                writes.push({ key: String(values[0]), payload: String(values[1]) });
              }
              return {};
            },
          };
        },
      };
    },
  };
  return { db: db as never, writes };
}

describe("تصحيح isSeed عند التحميل", () => {
  it("حساب حقيقي عليه علم الديمو بيتصحح مرة واحدة، وبيتسجل", async () => {
    const state = createScenarioState("normal");
    state.isSeed = true;
    const { db, writes } = fakeDb({ payload: state, personalScope: 1 });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const store = createD1StateStore(db);
      const loaded = await store.load("user:u_c06f671284584e6a");
      expect(loaded?.isSeed).toBe(false);
      /* مؤشرات صاحب الحساب بتفضل من العمود، مش من الحالة. */
      expect(loaded?.student.personalScope).toBe(true);
      expect(writes).toHaveLength(1);
      const logged = log.mock.calls.map((call) => String(call[0])).join("\n");
      expect(logged).toContain("state.isSeed.corrected");
      expect(logged).toContain("u_c06f671284584e6a");
    } finally {
      log.mockRestore();
    }
  });

  it("حساب مش personal: personalScope بيجي false من العمود، ومفيش مؤشرات مورّثة", async () => {
    const state = createScenarioState("normal");
    state.isSeed = true;
    state.student.personalScope = true;
    const { db } = fakeDb({ payload: state, personalScope: 0 });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const loaded = await createD1StateStore(db).load("user:u_newaccount0001");
      expect(loaded?.isSeed).toBe(false);
      expect(loaded?.student.personalScope).toBe(false);
    } finally {
      log.mockRestore();
    }
  });

  it("حالة نظيفة مابتتلمسش ومفيش كتابة زيادة", async () => {
    const state = createScenarioState("empty");
    state.isSeed = false;
    const { db, writes } = fakeDb({ payload: state, personalScope: 0 });
    const loaded = await createD1StateStore(db).load("user:u_clean000000001");
    expect(loaded?.isSeed).toBe(false);
    expect(writes).toHaveLength(0);
  });
});

import { describe, expect, it } from "vitest";
import { GENDER_COPY, genderCopyTable, g, setGender, getGender } from "./gender";

/**
 * طبقة ذكر/أنثى — الحواجز اللي بتمنعها تنحرف.
 *
 * المفتاح معناه «الجملة دي بتتغير فعلًا». لو الصيغتين متطابقين، المفتاح غلط:
 * بيوهم المراجع إن فيه شغل، وبيخلي الشاشة تنادي طبقة من غير سبب.
 */

describe("gender copy layer", () => {
  const rows = genderCopyTable();

  it("every key has both forms, non-empty and trimmed", () => {
    for (const row of rows) {
      expect(row.m.trim().length, `${row.key} (m)`).toBeGreaterThan(0);
      expect(row.f.trim().length, `${row.key} (f)`).toBeGreaterThan(0);
      expect(row.m, `${row.key} leading/trailing space`).toBe(row.m.trim());
      expect(row.f, `${row.key} leading/trailing space`).toBe(row.f.trim());
    }
  });

  it("every key actually differs between the two forms", () => {
    const identical = rows.filter((row) => row.m === row.f).map((row) => row.key);
    expect(identical).toEqual([]);
  });

  it("a key keeps the same placeholders in both forms", () => {
    const holders = (text: string) => (text.match(/\{[a-zA-Z]+\}/g) ?? []).sort();
    for (const row of rows) {
      expect(holders(row.m), row.key).toEqual(holders(row.f));
    }
  });

  it("every key is unique", () => {
    const keys = Object.keys(GENDER_COPY);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("g picks the asked form and fills placeholders", () => {
    expect(g("start.restart", "m")).toBe("ابدأ من جديد");
    expect(g("start.restart", "f")).toBe("ابدئي من جديد");
    expect(g("start.headline.standing", "f", { label: "١", title: "ت" })).toBe(
      "إنت واقفة عند ١ — «ت»",
    );
  });

  it("falls back to the current gender, then to masculine — never empty", () => {
    setGender(null);
    expect(g("start.later")).toBe("كمّل بعدين");
    setGender("f");
    expect(getGender()).toBe("f");
    expect(g("start.later")).toBe("كمّلي بعدين");
    setGender(null);
    expect(g("start.later", "f")).toBe("كمّلي بعدين");
  });
});

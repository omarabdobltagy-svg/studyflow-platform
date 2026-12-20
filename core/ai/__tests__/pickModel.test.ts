import { describe, expect, it } from "vitest";
import { pickModel, QWEN_DEFAULT, LITE_DEFAULT } from "../pickModel";

const H = "gemini-hydrogen-unverified";

describe("pickModel", () => {
  it("heavy tasks lead with Hydrogen when it is configured", () => {
    const p = pickModel("plan", { hydrogen: H });
    expect(p.primary).toBe(H);
    expect(p.chain).toEqual([H, QWEN_DEFAULT, LITE_DEFAULT]);
  });
  it("heavy tasks fall back to Qwen when Hydrogen is not configured", () => {
    const p = pickModel("explain", { hydrogen: null });
    expect(p.primary).toBe(QWEN_DEFAULT);
    expect(p.chain).toEqual([QWEN_DEFAULT, LITE_DEFAULT]);
  });
  it("light tasks lead with Qwen even when Hydrogen exists", () => {
    const p = pickModel("extract", { hydrogen: H });
    expect(p.primary).toBe(QWEN_DEFAULT);
    expect(p.chain).toEqual([QWEN_DEFAULT, H, LITE_DEFAULT]);
  });
  it("vision goes to Qwen", () => {
    expect(pickModel("vision", { hydrogen: H }).primary).toBe(QWEN_DEFAULT);
  });
  it("no duplicate model in the chain", () => {
    const p = pickModel("grade", { hydrogen: QWEN_DEFAULT });
    expect(p.chain).toEqual([QWEN_DEFAULT, LITE_DEFAULT]);
  });
});

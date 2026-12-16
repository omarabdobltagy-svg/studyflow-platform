import { describe, expect, it } from "vitest";
import { acceptBrief, extractJson, runBrief, type BriefInput, type AiRunner } from "../ai";

const input: BriefInput = {
  todayIso: "2026-12-16",
  mode: "time",
  capMin: 45,
  examDates: [{ subject: "اللغة العربية", dateIso: "2026-12-25" }],
  days: [
    {
      date: "2026-12-16",
      label: "النهارده",
      capMin: 45,
      nodes: [
        { id: "n1", title: "مراجعة العلم والضمير", subject: "اللغة العربية", minutes: 40, kind: "review", examInDays: 9 },
        { id: "n2", title: "بين الذوق والعقل", subject: "اللغة العربية", minutes: 15, kind: "lecture", examInDays: 9 },
      ],
    },
    {
      date: "2026-12-17",
      label: "بكرة",
      capMin: 45,
      nodes: [{ id: "n3", title: "الأسماء الخمسة", subject: "اللغة العربية", minutes: 30, kind: "lecture", examInDays: 8 }],
    },
  ],
};

describe("extractJson", () => {
  it("takes the object out of a fenced block", () => {
    const raw = 'Here you go:\n```json\n{"summary":"تمام"}\n```\nthanks';
    expect(extractJson(raw)).toEqual({ summary: "تمام" });
  });

  it("returns null when there is no object at all", () => {
    expect(extractJson("I cannot help with that")).toBeNull();
  });
});

describe("acceptBrief", () => {
  it("keeps a day whose order is a real permutation of that day's steps", () => {
    const brief = acceptBrief(
      { summary: "خطة هادية", days: [{ date: "2026-12-16", order: ["n2", "n1"], focus: "ابدأ بالنصوص" }], reasons: [] },
      input,
    );
    expect(brief?.days[0]?.order).toEqual(["n2", "n1"]);
    expect(brief?.summary).toBe("خطة هادية");
  });

  it("drops an order that invents or loses a step", () => {
    const brief = acceptBrief(
      { summary: "خطة", days: [{ date: "2026-12-16", order: ["n1", "n9"], focus: "" }], reasons: [] },
      input,
    );
    expect(brief?.days).toHaveLength(0);
    expect(brief?.dropped.days).toBe(1);
  });

  it("drops a day that does not exist in the plan", () => {
    const brief = acceptBrief(
      { summary: "خطة", days: [{ date: "2026-12-30", order: ["n1"], focus: "يوم مش موجود" }], reasons: [] },
      input,
    );
    expect(brief?.days).toHaveLength(0);
  });

  it("keeps only reasons that belong to a real step and pass the calm-voice contract", () => {
    const brief = acceptBrief(
      {
        summary: "خطة",
        days: [],
        reasons: [
          { nodeId: "n1", text: "المراجعة دي بتغطي اللي شفته قبل كده" },
          { nodeId: "ghost", text: "خطوة مش موجودة" },
          { nodeId: "n2", text: "إنت متأخر عن الخطة" },
        ],
      },
      input,
    );
    expect(brief?.reasons.map((r) => r.nodeId)).toEqual(["n1"]);
    expect(brief?.dropped.reasons).toBe(2);
  });

  it("returns null when nothing survives", () => {
    expect(acceptBrief({ summary: "إنت متأخر", days: [], reasons: [] }, input)).toBeNull();
  });
});

describe("runBrief", () => {
  it("reports no_runner instead of throwing when the binding is missing", async () => {
    const res = await runBrief(null, input);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("no_runner");
  });

  it("reports junk when the model answers with prose", async () => {
    const runner: AiRunner = { run: async () => ({ response: "أهلاً! مش هقدر أساعد." }) };
    const res = await runBrief(runner, input);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("junk");
  });

  it("accepts a real model answer", async () => {
    const runner: AiRunner = {
      run: async () => ({
        response: JSON.stringify({
          summary: "أسبوع هادي: مراجعة الأول وبعدين نصوص",
          days: [{ date: "2026-12-16", order: ["n1", "n2"], focus: "ابدأ بالمراجعة" }],
          reasons: [{ nodeId: "n2", text: "النصوص بتحتاج تركيز، فخليها بعد المراجعة" }],
        }),
      }),
    };
    const res = await runBrief(runner, input);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.brief.days[0]?.order).toEqual(["n1", "n2"]);
      expect(res.brief.reasons).toHaveLength(1);
    }
  });

  it("times out instead of hanging the request", async () => {
    const runner: AiRunner = { run: () => new Promise(() => {}) };
    const res = await runBrief(runner, input, { timeoutMs: 30 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("timeout");
  });
});

describe("runBrief against the OpenAI-shaped answer", () => {
  it("reads choices[0].message.content, which is what the chat models return", async () => {
    const runner: AiRunner = {
      run: async () => ({
        id: "chatcmpl-x",
        object: "chat.completion",
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: JSON.stringify({
                summary: "أسبوع هادي",
                days: [{ date: "2026-12-16", order: ["n2", "n1"], focus: "ابدأ بالنصوص" }],
                reasons: [{ nodeId: "n1", text: "المراجعة دي بتغطي اللي شفته" }],
              }),
            },
          },
        ],
      }),
    };
    const res = await runBrief(runner, input);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.brief.days[0]?.order).toEqual(["n2", "n1"]);
  });
});

describe("unwrapAnswer", () => {
  it("peels an OpenAI-shaped envelope down to the brief", async () => {
    const { unwrapAnswer } = await import("../ai");
    const inner = JSON.stringify({ summary: "خطة", days: [], reasons: [] });
    expect(unwrapAnswer({ choices: [{ message: { content: inner } }] })).toEqual({ summary: "خطة", days: [], reasons: [] });
  });

  it("leaves a plain brief alone", async () => {
    const { unwrapAnswer } = await import("../ai");
    const plain = { summary: "خطة", days: [], reasons: [] };
    expect(unwrapAnswer(plain)).toBe(plain);
  });
});

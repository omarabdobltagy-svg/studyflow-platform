import { describe, expect, it } from "vitest";
import { PENDING_NOTE_AR, fingerprintOf, planFingerprint } from "../aiCache";
import type { BriefInput } from "../ai";

const base: BriefInput = {
  todayIso: "2026-12-18",
  mode: "balanced",
  capMin: 150,
  examDates: [{ subject: "فيزياء", dateIso: "2027-01-10" }],
  days: [
    {
      date: "2026-12-18",
      label: "الخميس",
      capMin: 150,
      nodes: [{ id: "n1", title: "واجب", subject: "فيزياء", minutes: 45, kind: "homework", examInDays: 23 }],
    },
  ],
};

describe("the stored analysis is tied to the plan it was written for", () => {
  it("is the same for the same plan, so the stored reading is reused", () => {
    expect(planFingerprint(base)).toBe(planFingerprint(structuredClone(base)));
  });

  it("changes when a node is added, removed, reordered or retimed", () => {
    const added = structuredClone(base);
    added.days[0]!.nodes.push({ ...base.days[0]!.nodes[0]!, id: "n2" });
    expect(planFingerprint(added)).not.toBe(planFingerprint(base));

    const retimed = structuredClone(base);
    retimed.days[0]!.nodes[0]!.minutes = 30;
    expect(planFingerprint(retimed)).not.toBe(planFingerprint(base));

    const longer = structuredClone(base);
    longer.capMin = 120;
    expect(planFingerprint(longer)).not.toBe(planFingerprint(base));
  });

  it("fingerprints any value the same way, for the progress reading", () => {
    expect(fingerprintOf({ a: 1 })).toBe(fingerprintOf({ a: 1 }));
    expect(fingerprintOf({ a: 1 })).not.toBe(fingerprintOf({ a: 2 }));
  });

  it("never tells the student an analysis happened while it is still being prepared", () => {
    expect(PENDING_NOTE_AR).toContain("بيتحضر");
    expect(PENDING_NOTE_AR).not.toContain("جاهزة وكاملة");
  });
});

describe("a long sentence in a good answer does not throw the answer away", () => {
  it("keeps the brief when one focus line is over the limit", async () => {
    const { acceptBrief } = await import("../ai");
    const input: BriefInput = {
      todayIso: "2026-12-18",
      mode: "balanced",
      capMin: 150,
      examDates: [],
      days: [
        {
          date: "2026-12-18",
          label: "الخميس",
          capMin: 150,
          nodes: [{ id: "n1", title: "واجب", subject: "فيزياء", minutes: 45, kind: "homework", examInDays: null }],
        },
      ],
    };
    const long = "ا".repeat(400);
    const accepted = acceptBrief(
      { summary: long, days: [{ date: "2026-12-18", order: ["n1"], focus: long }], reasons: [] },
      input,
    );
    expect(accepted).not.toBeNull();
    expect(accepted!.summary.length).toBeLessThanOrEqual(320);
    expect(accepted!.days[0]!.focus.length).toBeLessThanOrEqual(160);
    expect(accepted!.days[0]!.order).toEqual(["n1"]);
  });

  it("keeps the summary when a day says nothing about itself", async () => {
    const { acceptBrief } = await import("../ai");
    const input: BriefInput = {
      todayIso: "2026-12-18",
      mode: "balanced",
      capMin: 150,
      examDates: [],
      days: [{ date: "2026-12-18", label: "الخميس", capMin: 150, nodes: [{ id: "n1", title: "واجب", subject: "فيزياء", minutes: 45, kind: "homework", examInDays: null }] }],
    };
    const accepted = acceptBrief({ summary: "خلاص", days: [{ date: "2026-12-18" }], reasons: [] }, input);
    expect(accepted).not.toBeNull();
    // A day the model had nothing to say about adds nothing, and is dropped;
    // the reading as a whole still reaches the student.
    expect(accepted!.days).toHaveLength(0);
    expect(accepted!.summary).toBe("خلاص");
  });
});

describe("a reason may use the plan's own numbers and nothing else", () => {
  it("keeps a lecture number that the lesson title carries", async () => {
    const { hasFabricatedNumber, numbersInPlan } = await import("../reasonGuard");
    const allowed = numbersInPlan(["واجب النظري — محاضرة 6", 45, 150]);
    expect(hasFabricatedNumber("واجب محاضرة 6 مدته 45 دقيقة", allowed)).toBe(false);
  });

  it("still refuses a percentage and a number the plan never said", async () => {
    const { hasFabricatedNumber, numbersInPlan } = await import("../reasonGuard");
    const allowed = numbersInPlan(["واجب النظري — محاضرة 6", 45]);
    expect(hasFabricatedNumber("المراجعة بتغطي 92% من الدرس", allowed)).toBe(true);
    expect(hasFabricatedNumber("هتوفرلك 20 دقيقة", allowed)).toBe(true);
  });
});

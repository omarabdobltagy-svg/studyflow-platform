import { describe, expect, it } from "vitest";
import { getSIECheckpointProgressBranches } from "@shared/sie-catalog";
import {
  matchExactTeacherReviewTopic,
  matchTeacherReviewDescription,
} from "./teacher-review-description";

describe("teacher review description matching", () => {
  it("matches a substantive YouTube description to a concrete lesson in the requested branch", () => {
    const branches = getSIECheckpointProgressBranches("ENG1_G2_BAC");
    const branch = branches.find(item => item.choices.length > 0);
    expect(branch).toBeDefined();
    const choice = branch!.choices[0];
    const description = [
      "مراجعة تفصيلية لمنهج اللغة الإنجليزية للصف الثاني بكالوريا.",
      "تشمل هذه المراجعة شرح وتثبيت موضوع:",
      choice.title,
      "مع توضيح الأفكار الأساسية والتدريب على تطبيقها في أسئلة المنهج.",
    ].join(" ");

    expect(matchTeacherReviewDescription({
      subjectId: "ENG1_G2_BAC",
      branchId: branch!.branchId,
      title: "مراجعة شاملة",
      description,
    })).toContain(choice.title);
  });

  it("does not treat a generic or short description as evidence", () => {
    const branch = getSIECheckpointProgressBranches("ENG1_G2_BAC").find(item => item.choices.length > 0)!;
    expect(matchTeacherReviewDescription({
      subjectId: "ENG1_G2_BAC",
      branchId: branch.branchId,
      title: "مراجعة نهائية",
      description: "مراجعة شاملة بالتوفيق للجميع.",
    })).toEqual([]);
  });

  it("does not use a lesson match from a different branch as evidence", () => {
    const branches = getSIECheckpointProgressBranches("ENG1_G2_BAC").filter(item => item.choices.length > 0);
    expect(branches.length).toBeGreaterThan(1);
    const source = branches[0];
    const other = branches.find(item => item.branchId !== source.branchId)!;
    const choice = source.choices[0];
    const description = "تتناول المراجعة هذا الموضوع بالتفصيل: " + choice.title
      + ". شرح وتطبيق وربط بمفاهيم الوحدة وحل أمثلة وأسئلة تدريبية من المنهج.";

    expect(matchTeacherReviewDescription({
      subjectId: "ENG1_G2_BAC",
      branchId: other.branchId,
      description,
    })).toEqual([]);
  });

  it("does not match a follow-up lesson as the parent lesson", () => {
    const description = [
      "هذه مراجعة طويلة لمنهج اللغة العربية للصف الثاني بكالوريا.",
      "تتناول بالتفصيل تابع الممنوع من الصرف وعلل منعه.",
      "وتعرض أمثلة وتدريبات إضافية على الدرس.",
    ].join(" ");
    expect(matchTeacherReviewDescription({
      subjectId: "ARB_G2_BAC",
      branchId: "ARB_NAHW",
      description,
    })).toEqual([]);
  });

  it("does not match applications or exercises as the parent lesson", () => {
    const description = [
      "هذه مراجعة طويلة لمنهج اللغة العربية للصف الثاني بكالوريا.",
      "وتتناول تطبيقات على الممنوع من الصرف وعلل منعه.",
      "مع حل مجموعة من التدريبات والمسائل.",
    ].join(" ");
    expect(matchTeacherReviewDescription({
      subjectId: "ARB_G2_BAC",
      branchId: "ARB_NAHW",
      description,
    })).toEqual([]);
  });
});

describe("exact teacher-review topic matching", () => {
  it("matches a canonical lesson title to its exact curriculum node", () => {
    const result = matchExactTeacherReviewTopic(
      ["ARB_G2_BAC"],
      "الممنوع من الصرف وعلل منعه",
      { branchId: "ARB_NAHW" },
    );
    expect(result?.nodeId).toBe("ARB_U2_N1");
    expect(result?.scopeNodeId).toBe("ARB_U2_N3");
    expect(result?.title).toBe("الممنوع من الصرف وعلل منعه");
  });

  it("accepts the curated short title alias for the parent lesson only", () => {
    const result = matchExactTeacherReviewTopic(
      ["ARB_G2_BAC"],
      "الممنوع من الصرف",
      { branchId: "ARB_NAHW" },
    );
    expect(result?.nodeId).toBe("ARB_U2_N1");
    expect(result?.scopeNodeId).toBe("ARB_U2_N3");
    expect(result?.matchedAlias).toBe("الممنوع من الصرف");
  });

  it("accepts neutral wrappers but does not strip meaningful lesson extensions", () => {
    expect(matchExactTeacherReviewTopic(
      ["ARB_G2_BAC"],
      "مراجعة درس الممنوع من الصرف",
      { branchId: "ARB_NAHW" },
    )?.nodeId).toBe("ARB_U2_N1");

    expect(matchExactTeacherReviewTopic(
      ["ARB_G2_BAC"],
      "تابع الممنوع من الصرف",
      { branchId: "ARB_NAHW" },
    )).toBeNull();

    expect(matchExactTeacherReviewTopic(
      ["ARB_G2_BAC"],
      "تطبيقات على الممنوع من الصرف",
      { branchId: "ARB_NAHW" },
    )).toBeNull();

    expect(matchExactTeacherReviewTopic(
      ["ARB_G2_BAC"],
      "تطبيق على الممنوع من الصرف وعلل منعه",
      { branchId: "ARB_NAHW" },
    )).toBeNull();
  });

  it("honours the provided exam-scope node allow-list", () => {
    expect(matchExactTeacherReviewTopic(
      ["ARB_G2_BAC"],
      "الممنوع من الصرف",
      { branchId: "ARB_NAHW", allowedNodeIds: ["ARB_U2_N2"] },
    )).toBeNull();

    expect(matchExactTeacherReviewTopic(
      ["ARB_G2_BAC"],
      "الممنوع من الصرف",
      { branchId: "ARB_NAHW", allowedNodeIds: ["ARB_U2_N1"] },
    )?.nodeId).toBe("ARB_U2_N1");
  });

  it("does not match the Arabic lesson in a different subject or branch", () => {
    expect(matchExactTeacherReviewTopic(
      ["ENG1_G2_BAC"],
      "الممنوع من الصرف",
    )).toBeNull();
    expect(matchExactTeacherReviewTopic(
      ["ARB_G2_BAC"],
      "الممنوع من الصرف",
      { branchId: "ARB_TEXTS" },
    )).toBeNull();
  });
});

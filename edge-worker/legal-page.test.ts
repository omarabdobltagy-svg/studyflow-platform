import { describe, expect, it } from "vitest";
import { legalDocumentResponse, renderLegalDocument } from "./legal-page";
import {
  LEGAL_FOOTNOTE,
  PRIVACY_DOC,
  TERMS_DOC,
  TRIAL_DAYS_AR,
  arabicNumber,
  type LegalDoc,
} from "../shared/legal-doc";
import { TRIAL_DAYS } from "../shared/trial";

const ORIGIN = "https://mehwar-omar.studyflow-omar.workers.dev";

/** كل جملة في المستند، عشان الاختبار يقول «النص كله موجود» مش «فيه نص». */
function allTexts(doc: LegalDoc): string[] {
  const texts = [doc.lead];
  for (const section of doc.sections) {
    texts.push(section.heading);
    for (const block of section.blocks) {
      if (block.kind === "p") texts.push(block.text);
      else texts.push(...block.items);
    }
  }
  return texts;
}

describe("legal pages", () => {
  it("serves /terms and /privacy as a document, not the app shell", () => {
    for (const doc of [TERMS_DOC, PRIVACY_DOC]) {
      const res = legalDocumentResponse(`/${doc.slug}`, ORIGIN, "GET");
      expect(res, `${doc.slug} should be answered by the worker`).not.toBeNull();
      expect(res!.status).toBe(200);
      expect(res!.headers.get("content-type")).toContain("text/html");
      /* The shell the app serves has no text in it: a document that carries the
         whole agreement is the difference between a page and a placeholder. */
      expect(res!.headers.get("content-security-policy")).toContain("default-src 'none'");
    }
  });

  it("carries every sentence, and no script at all", async () => {
    for (const doc of [TERMS_DOC, PRIVACY_DOC]) {
      const html = await legalDocumentResponse(`/${doc.slug}`, ORIGIN, "GET")!.text();
      for (const text of allTexts(doc)) {
        expect(html, `${doc.slug}: «${text.slice(0, 40)}» is missing`).toContain(text);
      }
      expect(html).toContain(LEGAL_FOOTNOTE);
      expect(html).not.toContain("<script");
      expect(html).toContain('<html lang="ar" dir="rtl">');
      expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/${doc.slug}">`);
      expect(html).toContain(doc.version);
      expect(html).toContain(doc.updatedAt);
    }
  });

  it("answers the trailing slash and HEAD, and leaves every other path alone", () => {
    expect(legalDocumentResponse("/terms/", ORIGIN, "GET")).not.toBeNull();
    expect(legalDocumentResponse("/privacy/", ORIGIN, "GET")).not.toBeNull();
    expect(legalDocumentResponse("/terms", ORIGIN, "HEAD")!.body).toBeNull();
    for (const other of ["/", "/account", "/terms/x", "/termss", "/week"]) {
      expect(legalDocumentResponse(other, ORIGIN, "GET"), other).toBeNull();
    }
    /* الـPOST على نفس المسار بيكمل على مساره العادي، مش بياخد صفحة ثابتة. */
    expect(legalDocumentResponse("/terms", ORIGIN, "POST")).toBeNull();
    expect(legalDocumentResponse("/privacy", ORIGIN, "PUT")).toBeNull();
  });

  it("escapes text instead of trusting it", () => {
    const hostile: LegalDoc = {
      slug: "terms",
      title: "شروط <b>",
      version: "v1",
      updatedAt: "اليوم",
      lead: 'اقرأ <script>alert("x")</script>',
      sections: [{ heading: "قسم", blocks: [{ kind: "p", text: "5 < 6 & 7 > 4" }] }],
    };
    const html = renderLegalDocument(hostile, ORIGIN);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("5 &lt; 6 &amp; 7 &gt; 4");
  });

  it("says fourteen days, and says it from the one number the app uses", () => {
    expect(TRIAL_DAYS).toBe(14);
    expect(TRIAL_DAYS_AR).toBe("١٤");
    expect(arabicNumber(7)).toBe("٧");
    const terms = allTexts(TERMS_DOC).join(" ");
    expect(terms).toContain(`أول ${TRIAL_DAYS_AR} يوم`);
    expect(terms).toContain(`بعد الـ${TRIAL_DAYS_AR} يوم`);
    /* الـ٧ اللي في سياسة الخصوصية مش التجربة: دي مدة النسخة الاحتياطية بعد
       الحذف، ومالهاش علاقة بعدد أيام التجربة. */
    expect(allTexts(PRIVACY_DOC).join(" ")).toContain("٧ أيام على خطتنا الحالية");
  });

  it("keeps both documents on the same version, so one consent covers both", () => {
    expect(TERMS_DOC.version).toBe(PRIVACY_DOC.version);
    expect(TERMS_DOC.updatedAt).toBe(PRIVACY_DOC.updatedAt);
    expect(TERMS_DOC.sections.length).toBeGreaterThan(3);
    expect(PRIVACY_DOC.sections.length).toBeGreaterThan(3);
  });
});

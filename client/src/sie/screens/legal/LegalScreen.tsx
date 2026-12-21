/**
 * الشروط وسياسة الخصوصية — الشاشة اللي جوه التطبيق.
 *
 * النص نفسه مش هنا: مكانه `shared/legal-doc`، وبيتعرض هنا وفي الصفحتين
 * الثابتتين (`/terms` و`/privacy`) اللي الـworker بيرجّعهم HTML جاهز. السبب إن
 * الاتنين كانوا هيتفرّقوا مع أول تعديل: صفحة بتتعدل وشاشة بتتنسى، أو العكس.
 *
 * الشاشة دي بتبان لما الطالب بيتنقّل جوه التطبيق (الراوتر بيغيّر العنوان من غير
 * ما يطلب الصفحة من السيرفر)، والصفحة الثابتة بتبان لما اللينك بيتفتح من برّه
 * أو الصفحة بتتعمل reload — أو لما حد بيقرا الموقع من غير JavaScript.
 */
import { ArrowRight } from "lucide-react";
import { useLocation } from "wouter";
import { LEGAL_FOOTNOTE, PRIVACY_DOC, TERMS_DOC, type LegalBlock } from "@shared/legal-doc";
import styles from "./LegalScreen.module.css";

function Block({ block }: { block: LegalBlock }) {
  if (block.kind === "p") return <p>{block.text}</p>;
  return (
    <ul>
      {block.items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export default function LegalScreen({ kind }: { kind: "terms" | "privacy" }) {
  const [, setLocation] = useLocation();
  const doc = kind === "terms" ? TERMS_DOC : PRIVACY_DOC;
  return (
    <div className={styles.page}>
      <button type="button" className={styles.back} onClick={() => setLocation("/account")}>
        <ArrowRight size={16} aria-hidden />
        رجوع
      </button>
      <article className={styles.doc}>
        <h1 className={styles.title}>{doc.title}</h1>
        <p className={styles.meta}>
          النسخة {doc.version} · آخر تحديث {doc.updatedAt}
        </p>
        <p className={styles.lead}>{doc.lead}</p>
        {doc.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            {section.blocks.map((block, index) => (
              <Block key={`${section.heading}-${index}`} block={block} />
            ))}
          </section>
        ))}
      </article>
      <p className={styles.footer}>{LEGAL_FOOTNOTE}</p>
    </div>
  );
}

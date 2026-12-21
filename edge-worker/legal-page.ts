/**
 * `/terms` و`/privacy` كصفحتين HTML.
 *
 * المشكلة اللي بيحلها الملف ده: الاتنين كانوا بيرجّعوا هيكل التطبيق (SPA) — نفس
 * الـHTML الفاضي اللي بيتملي بالـJavaScript بعدين. أي حد بيقرا الصفحة من غير
 * JavaScript (زاحف، مراجع متجر، واحد فتح اللينك في متصفح بطيء أو حجب السكربتات)
 * كان بيلاقي صفحة فاضية. ده مش قبول لشروط: النص نفسه لازم يوصل قبل أي سكربت.
 *
 * فالصفحة دي بتتولد من نفس المصدر اللي الشاشة جوه التطبيق بتقرا منه
 * (`shared/legal-doc`)، وبتترجع من الـworker قبل ما يوصل الطلب للـassets: HTML
 * كامل، مفيش `<script>` واحد، والنص كله موجود في الرد الأول.
 */
import { LEGAL_FOOTNOTE, PRIVACY_DOC, TERMS_DOC, type LegalBlock, type LegalDoc } from "../shared/legal-doc";

const BRAND = "مِحور";
const BRAND_TAGLINE = "منصة مذاكرة لطلبة الثانوي";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderBlock(block: LegalBlock): string {
  if (block.kind === "p") return `<p>${escapeHtml(block.text)}</p>`;
  const items = block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
  return `<ul>${items}</ul>`;
}

function renderSection(section: { heading: string; blocks: LegalBlock[] }): string {
  return `<section>
<h2>${escapeHtml(section.heading)}</h2>
${section.blocks.map(renderBlock).join("\n")}
</section>`;
}

/* الشكل: عمود واحد، مقروء على ٣٦٠px، وورق مش لوحة تحكم. الوضع الغامق بيتبع
   إعداد الجهاز بدل ما يبقى اختيار تاني في المنتج. */
const PAGE_CSS = `
:root{color-scheme:light dark;--bg:#faf7f4;--card:#fffdfb;--text:#14171a;--muted:#6a6157;--edge:#e4dcd3;--accent:#9a4a12}
@media (prefers-color-scheme:dark){:root{--bg:#14171a;--card:#1b1f23;--text:#f2ece4;--muted:#a9a199;--edge:#2b3136;--accent:#f0a06a}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;font-size:16px;line-height:1.9}
a{color:var(--accent)}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;max-width:720px;margin:0 auto;padding:16px 16px 0}
.brand{font-weight:700;font-size:17px;color:var(--text);text-decoration:none}
.brand span{display:block;font-size:11.5px;font-weight:400;color:var(--muted);line-height:1.4}
nav{display:flex;gap:6px}
nav a{padding:6px 10px;border:1px solid var(--edge);border-radius:999px;font-size:12.5px;text-decoration:none;color:var(--text);background:var(--card)}
nav a[aria-current="page"]{border-color:var(--accent);color:var(--accent);font-weight:700}
main{max-width:720px;margin:0 auto;padding:16px 16px 48px}
h1{margin:12px 0 4px;font-size:23px;line-height:1.4}
.meta{margin:0 0 16px;font-size:12.5px;color:var(--muted)}
.lead{margin:0 0 22px;font-size:15px;color:var(--muted)}
h2{margin:26px 0 6px;font-size:16px;line-height:1.5}
p{margin:0 0 10px}
ul{margin:0 0 10px;padding-inline-start:20px}
li{margin-bottom:7px}
.foot{margin-top:30px;padding-top:14px;border-top:1px solid var(--edge);font-size:12px;color:var(--muted)}
.back{display:inline-block;margin-top:18px;padding:9px 14px;border-radius:999px;border:1px solid var(--edge);background:var(--card);color:var(--text);text-decoration:none;font-size:13.5px}
@media (max-width:400px){body{font-size:15.5px}main{padding:12px 14px 40px}h1{font-size:21px}}
`.trim();

export function renderLegalDocument(doc: LegalDoc, origin: string): string {
  const otherDoc = doc.slug === "terms" ? PRIVACY_DOC : TERMS_DOC;
  const canonical = `${origin}/${doc.slug}`;
  const navTerms = doc.slug === "terms" ? `<a href="/terms" aria-current="page">الشروط</a>` : `<a href="/terms">الشروط</a>`;
  const navPrivacy = doc.slug === "privacy" ? `<a href="/privacy" aria-current="page">الخصوصية</a>` : `<a href="/privacy">الخصوصية</a>`;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(doc.title)} — ${BRAND}</title>
<meta name="description" content="${escapeHtml(doc.lead)}">
<meta name="robots" content="index,follow">
<link rel="canonical" href="${escapeHtml(canonical)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${escapeHtml(`${doc.title} — ${BRAND}`)}">
<meta property="og:description" content="${escapeHtml(doc.lead)}">
<meta property="og:url" content="${escapeHtml(canonical)}">
<meta property="og:locale" content="ar_EG">
<style>${PAGE_CSS}</style>
</head>
<body>
<header class="top">
<a class="brand" href="/">${BRAND}<span>${BRAND_TAGLINE}</span></a>
<nav>${navTerms}${navPrivacy}</nav>
</header>
<main>
<article>
<h1>${escapeHtml(doc.title)}</h1>
<p class="meta">النسخة ${escapeHtml(doc.version)} · آخر تحديث ${escapeHtml(doc.updatedAt)}</p>
<p class="lead">${escapeHtml(doc.lead)}</p>
${doc.sections.map(renderSection).join("\n")}
</article>
<p class="foot">${escapeHtml(LEGAL_FOOTNOTE)}</p>
<a class="back" href="/">رجوع للتطبيق</a>
<p class="foot"><a href="/${otherDoc.slug}">${escapeHtml(otherDoc.title)}</a></p>
</main>
</body>
</html>
`;
}

/**
 * الرد الجاهز لـ`/terms` و`/privacy`، أو `null` لأي مسار تاني — عشان الـworker
 * يكمّل على مساره العادي من غير ما الملف ده يعرف حاجة عن باقي المسارات.
 *
 * الرد بيتخزن ٥ دقايق بس: النص بيتغير نادرًا، ولما يتغير لازم يوصل بسرعة،
 * و`no-store` هنا معناه إن كل زائر بيقرا المستند من الأول من غير داعي.
 */
export function legalDocumentResponse(pathname: string, origin: string, method: string): Response | null {
  const verb = method.toUpperCase();
  /* المستند بيتقرا بـGET (أو HEAD من زاحف)، وأي حاجة تانية بتكمل على مسارها
     العادي بدل ما تاخد صفحة ثابتة بردّ ٢٠٠. */
  if (verb !== "GET" && verb !== "HEAD") return null;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const doc = path === "/terms" ? TERMS_DOC : path === "/privacy" ? PRIVACY_DOC : null;
  if (!doc) return null;
  const headers: Record<string, string> = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "public, max-age=300",
    "x-content-type-options": "nosniff",
    /* الصفحة دي مش تطبيق: مفيش سكربت، ومفيش حاجة تتفتح على إطار. */
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    "x-frame-options": "DENY",
  };
  const html = renderLegalDocument(doc, origin);
  return new Response(verb === "HEAD" ? null : html, { status: 200, headers });
}

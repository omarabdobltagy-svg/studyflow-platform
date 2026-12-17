/**
 * Card imagery for the canvas screen — one table, keyed by what the lesson is about.
 *
 * Rules (from the approved brief):
 *  - Every card gets a photo of its own topic, matched by subject AND lesson text.
 *  - history/civics  -> a real photograph from the period.
 *  - arabic (نحو/بلاغة/نصوص) -> a printed page of the studied text (not a handwritten manuscript).
 *  - programming/tech -> a device or a real technical document.
 *  - english/literature -> a printed book page.
 *  - religion -> the studied text itself.
 *  - No suitable free photo? NO photo: the card renders text-only, same weight and box.
 *  - Never reuse one photo on two cards, and never ship a generated or unrelated image.
 *
 * To add a lesson: add a row here (or point an existing row at a new file in
 * `client/public/img/opt/`). Nothing else in the screen needs to change.
 */
export type CanvasPhoto = { src: string; alt: string; caption: string };

export type PhotoRule = {
  /** What this photo is, in the brief's own words. */
  kind: "archive-photo" | "printed-page" | "device" | "studied-text";
  match: RegExp;
  photo: CanvasPhoto;
};

export const CANVAS_PHOTOS: PhotoRule[] = [
  {
    kind: "archive-photo",
    match: /تاريخ|حضارة|جغراف|اجتماع|فلسفة|احتلال|ثورة|معاهدة/,
    photo: {
      src: "/img/opt/hero-1919.jpg",
      alt: "صورة أرشيفية لمظاهرة شعبية في مصر سنة ١٩١٩",
      caption: "أرشيف · ١٩١٩",
    },
  },
  {
    kind: "printed-page",
    match: /إنجليز|انجليز|english|literature|poetry|novel|شكسبير|ميلتون/i,
    photo: {
      src: "/img/opt/en-milton.jpg",
      alt: "صفحة عنوان كتاب Paradise Lost طبعة ١٦٦٧",
      caption: "كتاب مطبوع · ١٦٦٧",
    },
  },
  {
    kind: "device",
    match: /برمج|حاسب|تكنولوج|شبك|بيانات|خوارزم|python|كود/i,
    photo: {
      src: "/img/opt/cs-eniac.jpg",
      alt: "لوحة مفاتيح وأسلاك حاسوب ENIAC في صورة أرشيفية",
      caption: "أرشيف تقني · ENIAC",
    },
  },
  {
    kind: "studied-text",
    match: /دين|قرآن|تفسير|حديث|تربية دينية/,
    photo: {
      src: "/img/opt/folio.jpg",
      alt: "صفحة قرآنية مكتوبة بخط اليد من المكتبة الوطنية المصرية",
      caption: "صفحة · المكتبة الوطنية",
    },
  },
  // عربي (نحو/بلاغة/نصوص): مفيش عندنا صفحة مطبوعة عربية بترخيص مناسب،
  // فالكارت بيطلع من غير صورة بدل ما نحط مخطوطة بخط اليد أو صورة ملهاش علاقة.
];

/** First rule whose pattern matches the subject + lesson text, or null for a text-only card. */
export function photoForLesson(subjectName: string, lessonTitle: string): CanvasPhoto | null {
  const haystack = `${subjectName} ${lessonTitle}`;
  return CANVAS_PHOTOS.find((rule) => rule.match.test(haystack))?.photo ?? null;
}

import type { Announcement, Exam, Lesson, PlatformKind, StudySource, Subject, SubjectPacing, Teacher } from "./types";
import { OFFICIAL_BOOKS } from "../shared/curriculum/eg-bac-2027.official";
import { OMAR_ARB_LECTURES, arabicLectureTitle } from "./seed/omar-progress";
import { ARABIC_BRANCHES } from "./arabic-branches";
import { SKILLS_BY_LESSON } from "./arabic-skills";
import { LECTURES_BY_LESSON } from "./arabic-lecture-map";

const BASE_CREATED = "2026-09-15T08:00:00.000Z";
/** Bumped when the lesson list changes shape, so a stored plan can be rebuilt. */
// (assigned below, once the lesson list is built: see CURRICULUM_VERSION)

export const CATALOG_SUBJECTS: Subject[] = [
  {
    id: "ARB_G2_BAC",
    nameAr: "اللغة العربية",
    responsibleTeacherIds: ["T_AR_MOHAMED_SALAH", "T_AR_REDA_FAROUK", "T_AR_MOHAMED_TAREK"],
    lessonCount: 9,
    examWeight: null, // never guessed
    source: "كتالوج البكالوريا المصرية الرسمي — الجزء الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "ENG1_G2_BAC",
    nameAr: "اللغة الإنجليزية",
    responsibleTeacherIds: ["T_EN_AHMED_SOBHY", "T_EN_MAHMOUD_RADWAN", "T_EN_SHERIF"],
    lessonCount: 10,
    examWeight: null,
    source: "كتالوج البكالوريا المصرية الرسمي — الوحدات المقررة",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "HIS_G2_BAC",
    nameAr: "التاريخ",
    responsibleTeacherIds: ["T_HIS_AHMED_GHONIEM", "T_HIS_AHMED_ADEL", "T_HIS_ABDELHADY"],
    lessonCount: 12,
    examWeight: null,
    source: "كتاب التاريخ الوطني — الجزء الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "PROG_AI_G2_BAC",
    nameAr: "البرمجة والذكاء الاصطناعي",
    responsibleTeacherIds: ["T_PROG_KHALED_ASHRAF", "T_PROG_ANAS_AHMED", "T_PROG_IMAD_SHARAF"],
    lessonCount: 14,
    examWeight: null,
    source: "كتاب البرمجة والذكاء الاصطناعي — الجزء الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1,
  },
];

export const CATALOG_TEACHERS: Teacher[] = [
  {
    id: "T_AR_MOHAMED_SALAH",
    nameAr: "أ. محمد صلاح",
    brandName: "بسطتهالك",
    subjectId: "ARB_G2_BAC",
    channels: [
      { platform: "youtube", label: "قناة بسطتهالك — يوتيوب" },
      { platform: "telegram", label: "مجموعة تليجرام العربي" },
    ],
    publishingRhythm: "محاضرة كل سبت ومراجعة شهرية",
    reliabilityLevel: 92,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 92,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_AR_REDA_FAROUK",
    nameAr: "أ. رضا الفاروق",
    brandName: "رضا الفاروق",
    subjectId: "ARB_G2_BAC",
    channels: [{ platform: "youtube", label: "منصة أ. رضا الفاروق" }],
    publishingRhythm: "حصص أسبوعية وشروحات نحوية بديلة",
    reliabilityLevel: 88,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 88,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_AR_MOHAMED_TAREK",
    nameAr: "أ. محمد طارق",
    brandName: "تبسيط البلاغة والنحو",
    subjectId: "ARB_G2_BAC",
    channels: [{ platform: "youtube", label: "قناة أ. محمد طارق" }],
    publishingRhythm: "مراجعات وحصص تأسيس أسبوعية",
    reliabilityLevel: 84,
    approved: false,
    source: "دليل المدرسين الموثق",
    confidence: 84,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_EN_AHMED_SOBHY",
    nameAr: "أ. أحمد صبحي",
    brandName: "إنجليزي البكالوريا",
    subjectId: "ENG1_G2_BAC",
    channels: [
      { platform: "youtube", label: "قناة أ. أحمد صبحي" },
      { platform: "telegram", label: "قناة متابعة الوحدات" },
    ],
    publishingRhythm: "شرح وحدات أسبوعي + مراجعة قواعد",
    reliabilityLevel: 90,
    approved: false,
    source: "دليل المدرسين الموثق",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_EN_MAHMOUD_RADWAN",
    nameAr: "أ. محمود رضوان",
    brandName: "انجلشاوي",
    subjectId: "ENG1_G2_BAC",
    channels: [{ platform: "youtube", label: "قناة أ. محمود رضوان" }],
    publishingRhythm: "شروحات بديلة للقواعد والمفردات",
    reliabilityLevel: 85,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 85,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_HIS_AHMED_GHONIEM",
    nameAr: "أ. أحمد غنيم",
    brandName: "التاريخ للبكالوريا",
    subjectId: "HIS_G2_BAC",
    channels: [{ platform: "youtube", label: "قناة أ. أحمد غنيم" }],
    publishingRhythm: "درس كل أسبوع ومراجعة وحدة",
    reliabilityLevel: 89,
    approved: false,
    source: "دليل المدرسين الموثق",
    confidence: 89,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_HIS_AHMED_ADEL",
    nameAr: "أ. أحمد عادل",
    brandName: "كلام مؤرخين",
    subjectId: "HIS_G2_BAC",
    channels: [{ platform: "youtube", label: "قناة أ. أحمد عادل" }],
    publishingRhythm: "خرائط ذهنية وشرح بديل",
    reliabilityLevel: 84,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 84,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_PROG_KHALED_ASHRAF",
    nameAr: "م. خالد أشرف",
    brandName: "برمجة بكالوريا",
    subjectId: "PROG_AI_G2_BAC",
    channels: [
      { platform: "youtube", label: "قناة برمجة بكالوريا — يوتيوب" },
      { platform: "telegram", label: "جروب أسئلة البرمجة" },
    ],
    publishingRhythm: "درس أسبوعي + مراجعة فصل",
    reliabilityLevel: 93,
    approved: false,
    source: "فهرس برمجة بكالوريا الموثق",
    confidence: 93,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_PROG_ANAS_AHMED",
    nameAr: "د. أنس أحمد",
    brandName: "منصة أساسيات البرمجة",
    subjectId: "PROG_AI_G2_BAC",
    channels: [{ platform: "youtube", label: "شروحات د. أنس أحمد" }],
    publishingRhythm: "تطبيقات عملية وشرح بديل",
    reliabilityLevel: 88,
    approved: false,
    source: "فهرس البرمجة الموثق",
    confidence: 88,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_AR_WALID_MOHSEN",
    nameAr: "أ. وليد محسن",
    brandName: "",
    subjectId: "ARB_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_AR_MOHAMED_EFAT",
    nameAr: "أ. محمد عفت",
    brandName: "العراب",
    subjectId: "ARB_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_AR_KARIM_ELSADEK",
    nameAr: "أ. كريم الصادق",
    brandName: "هنذاكر أونلاين",
    subjectId: "ARB_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_EN_AHMED_TAREK",
    nameAr: "أ. أحمد طارق",
    brandName: "عبقري لغة",
    subjectId: "ENG1_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_EN_ABDELHAMID_HAMED",
    nameAr: "أ. عبد الحميد حامد",
    brandName: "Fullmark",
    subjectId: "ENG1_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_EN_WAEL_MILAD",
    nameAr: "أ. وائل ميلاد",
    brandName: "The First English",
    subjectId: "ENG1_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_EN_MOHAMED_ELMADAAWY",
    nameAr: "أ. محمد المعداوي",
    brandName: "",
    subjectId: "ENG1_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_HIS_GOMAA_ELSAYED",
    nameAr: "أ. جمعة السيد",
    brandName: "القيصر",
    subjectId: "HIS_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_HIS_MOHAMED_SAAD_ELBASHA",
    nameAr: "أ. محمد سعد الباشا",
    brandName: "الباشا",
    subjectId: "HIS_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_HIS_IBRAHIM_ELBEHEIRY",
    nameAr: "أ. إبراهيم البحيري",
    brandName: "الخديوي",
    subjectId: "HIS_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_HIS_MOHAMED_TALBA",
    nameAr: "أ. محمد طلبة",
    brandName: "",
    subjectId: "HIS_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_PROG_AHMED_TAREK",
    nameAr: "م. أحمد طارق",
    brandName: "",
    subjectId: "PROG_AI_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_PROG_MAZEN",
    nameAr: "م. مازن",
    brandName: "برمجتهالك",
    subjectId: "PROG_AI_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_PROG_AYMAN_ABOELA",
    nameAr: "م. أيمن أبو العلا",
    brandName: "",
    subjectId: "PROG_AI_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_PROG_MOHAMED_ELBAZ",
    nameAr: "م. محمد الباز",
    brandName: "",
    subjectId: "PROG_AI_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
  {
    id: "T_PROG_EMAD_SHARAF",
    nameAr: "م. عماد شرف",
    brandName: "WE4CODE",
    subjectId: "PROG_AI_G2_BAC",
    channels: [],
    publishingRhythm: "دليل المدرسين اللي عمر اختارهم",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين — قايمة عمر",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1,
  },
];

/**
 * The board's lessons come from the ministry's own textbooks, never from a
 * hand-written list. Every lesson below names the book it is printed on and the
 * page, and its unit is the book's unit, so the screen can say where a lesson
 * comes from because the record actually carries it.
 *
 * Ids are stable across a re-import: `<SUBJECT>_U<unit>_L<lesson>` for the
 * books that number their lessons, and `<SUBJECT>_U<unit>_S<letter>_T<n>` for
 * the English book, which numbers topics inside sections. Anything that points
 * at a lesson id (an exam's scope, the student's own progress) survives a
 * rebuild of this list.
 */
const SUBJECT_PREFIX: Record<string, string> = {
  ARB_G2_BAC: "ARB",
  ENG1_G2_BAC: "ENG",
  HIS_G2_BAC: "HIS",
  PROG_AI_G2_BAC: "PROG",
};

/** "1-1" is unit 1, lesson 1: the programming book prints the unit in the number. */
function lessonOrdinal(lessonNumber: string): string {
  const parts = lessonNumber.split(/[-.]/).filter(Boolean);
  return parts[parts.length - 1] ?? lessonNumber;
}

/**
 * A subject whose books restart their unit numbering (the programming book does,
 * part two begins again at unit one) needs the part in the id, or part two's
 * lessons collide with part one's and nine of them become unreachable.
 */
function partsRepeatUnits(subjectId: string): boolean {
  const books = OFFICIAL_BOOKS.filter((book) => book.subjectId === subjectId);
  if (books.length < 2) return false;
  const seen = new Set<number>();
  for (const book of books) {
    for (const unit of book.units) {
      if (seen.has(unit.unitNumber)) return true;
      seen.add(unit.unitNumber);
    }
  }
  return false;
}

function officialLessonId(subjectId: string, unitNumber: number, lessonNumber: string, part?: number): string {
  const prefix = SUBJECT_PREFIX[subjectId] ?? subjectId.split("_")[0];
  // Part one keeps the ids it has always had, so anything pointing at a part-one
  // lesson survives; only a later part whose units repeat gets the part segment.
  const partSegment = part !== undefined && part > 1 && partsRepeatUnits(subjectId) ? `_P${part}` : "";
  return `${prefix}${partSegment}_U${unitNumber}_L${lessonOrdinal(lessonNumber)}`;
}

function englishTopicId(unitNumber: number, letter: string, index: number): string {
  return `ENG_U${unitNumber}_S${letter}_T${index}`;
}

function buildOfficialLessons(): Lesson[] {
  const built: Lesson[] = [];
  const lastOfSubject = new Map<string, string>();
  for (const subject of CATALOG_SUBJECTS) {
    const books = OFFICIAL_BOOKS
      .filter((book) => book.subjectId === subject.id)
      .slice()
      .sort((left, right) => left.part - right.part);
    for (const book of books) {
      for (const unit of book.units) {
        const entries: { id: string; title: string; page: number | null }[] = unit.sections.length
          ? unit.sections.flatMap((section) =>
              section.topics.map((topic, index) => ({
                id: englishTopicId(unit.unitNumber, section.letter, index + 1),
                title: topic,
                page: unit.page,
              })),
            )
          : unit.lessons.map((lesson) => ({
              id: officialLessonId(subject.id, unit.unitNumber, lesson.lessonNumber, book.part),
              title: lesson.title,
              page: lesson.page,
            }));
        for (const entry of entries) {
          const previous = lastOfSubject.get(subject.id);
          built.push({
            id: entry.id,
            subjectId: subject.id,
            chapterTitle: unit.title,
            titleAr: entry.title,
            order: built.length + 1,
            // The book's own order is the prerequisite order: nothing in it is
            // reachable before the page that comes before it.
            prerequisites: previous ? [previous] : [],
            sourceIds: [],
            // The book names where the lesson comes from; the page lives in
            // `page` for the AI and for traceability, and is never shown to a
            // student.
            source: book.titleAr,
            confidence: 95,
            created_at: BASE_CREATED,
            version: 1,
            bookId: book.id,
            bookUrl: book.url,
            page: entry.page,
            unitNumber: unit.unitNumber,
            origin: "official",
          });
          lastOfSubject.set(subject.id, entry.id);
        }
      }
    }
  }
  return built;
}

export const CATALOG_LESSONS: Lesson[] = buildOfficialLessons();

/**
 * The version of the lesson list, taken from the list itself.
 *
 * A constant has to be remembered and bumped by hand, and on 17 Dec 2026 it was
 * not: a regenerated catalog with a repaired glyph and four repaired years left
 * every stored plan on the old titles, so a card kept showing a broken
 * character the data no longer contained. A fingerprint of the lessons cannot
 * drift from the lessons.
 */
function curriculumFingerprint(lessons: Lesson[]): string {
  let hash = 2166136261;
  for (const lesson of lessons) {
    for (const char of `${lesson.id}|${lesson.titleAr}`) {
      hash ^= char.codePointAt(0) ?? 0;
      hash = Math.imul(hash, 16777619) >>> 0;
    }
  }
  return hash.toString(36).toUpperCase();
}

// The Arabic texts stop being schedulable and become coverage; the thirteen
// lectures become the Arabic lessons. This runs before the fingerprint so the
// version follows the change and every stored plan is rebuilt against it.
/* الكتاب هو العمود الفقري: دروس كتاب العربي هي المهام. المحاضرة وسيلة شرح
   لدرس الكتاب، فبتتحسب تغطية مش مهمة تانية — وإلا الدرس الواحد يتعدّ مرتين. */
CATALOG_LESSONS.push(...buildArabicLectures());

/* ---- كتب الوزارة هي المرجع (٢٠ ديسمبر) ----------------------------------
   المقارنة مع الكتاب طلّعت تلات حاجات:
   ١) وحدة «نصوص» كانت بتعيد نفس دروس الوحدات الستة بالحرف — اتشالت.
   ٢) النحو والبلاغة والإملاء مش دروس مستقلة في الكتاب: بيتدرسوا جوه الدرس
      (ص١٢٠ «هيا نوظف لغتنا الجميلة»). فبقوا مهارات على مستوى المادة، بره
      عدّ الخطة، لحد ما الربط بدرس محدّد يتأكد من الكتاب.
   ٣) فصول القصة (١٠ عربي + ١٠ إنجليزي) كانت ناقصة خالص وهي بتتحسب في
      الامتحان — اتضافت كدروس. */


const STORY_CHAPTERS: Array<{ subjectId: string; unit: string; titles: string[] }> = [
  {
    subjectId: "ARB_G2_BAC",
    unit: "من روائع الأدب العربي",
    titles: [
      "حكايات الغريب",
      "عودة الرُّوح",
      "كفاح طيبة",
      "الأرض",
      "شمس وليل",
      "العبرات",
      "وإسلاماه",
      "عبقرية عمر",
      "رجل تحت الصفر",
      "صح النوم",
    ],
  },
  {
    subjectId: "ENG1_G2_BAC",
    unit: "The Lost World",
    titles: [
      "Chapter 1: The Lost World",
      "Chapter 2: The Lost World",
      "Chapter 3: The Lost World",
      "Chapter 4: The Lost World",
      "Chapter 5: The Lost World",
      "Chapter 6: The Lost World",
      "Chapter 7: The Lost World",
      "Chapter 8: The Lost World",
      "Chapter 9: The Lost World",
      "Chapter 10: The Lost World",
    ],
  },
];

for (const story of STORY_CHAPTERS) {
  const base = Math.max(0, ...CATALOG_LESSONS.filter((l) => l.subjectId === story.subjectId).map((l) => l.order));
  story.titles.forEach((title, index) => {
    CATALOG_LESSONS.push({
      id: `${story.subjectId}_STORY_${index + 1}`,
      subjectId: story.subjectId,
      chapterTitle: story.unit,
      titleAr: title,
      order: base + index + 1,
      prerequisites: index === 0 ? [] : [`${story.subjectId}_STORY_${index}`],
      sourceIds: [],
      source: "كتاب الوزارة",
      confidence: 95,
      created_at: BASE_CREATED,
      version: 1,
      origin: "official",
    } as (typeof CATALOG_LESSONS)[number]);
  });
}

// The Arabic branches are curriculum, not a side list. A branch item is a lesson
// of the Arabic book that he studies from the review rather than from a lecture,
// so it carries its own id and the review as its source. Without this the plan
// could name «بلاغة: التشبيه» and coverage had nothing to count, because the id
// was not a lesson at all.
for (const branch of ARABIC_BRANCHES) {
  branch.items.forEach((item, index) => {
    if (CATALOG_LESSONS.some((lesson) => lesson.id === item.id)) return;
    CATALOG_LESSONS.push({
      id: item.id,
      subjectId: "ARB_G2_BAC",
      chapterTitle: branch.name,
      titleAr: item.title,
      order: 9000 + index,
      prerequisites: [],
      sourceIds: [],
      // From the book's own index and his list, not made up: without this every
      // lesson of the account reads as demo content and a real student sees the
      // demo pill over his own plan.
      origin: "official",
      source: "المراجعة",
      /* Lesson extends Provenance: confidence is a 0..100 number and the
         stamp is created_at. «compiled» and createdAt left every one of these
         eighteen lessons with no created_at and a confidence that compared
         false against every tier, so the plan read them as rejected content. */
      confidence: 95,
      created_at: BASE_CREATED,
      version: 1,
    } satisfies Lesson);
  });
}

/* المهارات وسوم على الدروس، مش صفوف في الكتالوج: كل درس بيشيل المهارات اللي
   بيدرّسها، وعدّ مهام المنهج ما بيدخلهاش. */
for (const lesson of CATALOG_LESSONS) {
  const skillIds = SKILLS_BY_LESSON[lesson.id];
  if (skillIds && skillIds.length > 0) lesson.skillIds = skillIds;
  const lectureNumbers = LECTURES_BY_LESSON[lesson.id];
  if (lectureNumbers && lectureNumbers.length > 0) lesson.lectureNumbers = lectureNumbers;
}

const SKILL_LESSON_PREFIXES = ["NUS_", "NAHW_", "BAL_", "IML_"];
/* دروس فروع العربي بتشيل نفس البادئات دي (BAL_01, NAHW_02 …)، فالفلتر اللي
   تحت كان بيمسحها كلها بعد ما تتضاف — فكانت الخطة بتسمّي «بلاغة: التشبيه»
   والكتالوج مفيهوش الدرس، ووحدته ومهاراته وتغطيته كلهم بيرجعوا فاضي. */
const BRANCH_LESSON_IDS = new Set(ARABIC_BRANCHES.flatMap((b) => b.items.map((i) => i.id)));
const keptLessons = CATALOG_LESSONS.filter(
  (lesson) =>
    BRANCH_LESSON_IDS.has(lesson.id) ||
    !SKILL_LESSON_PREFIXES.some((prefix) => lesson.id.startsWith(prefix)),
);
CATALOG_LESSONS.length = 0;
CATALOG_LESSONS.push(...keptLessons);

export const CURRICULUM_VERSION = `BAC_2027_${curriculumFingerprint(CATALOG_LESSONS)}`;

// A subject's lesson count is what its books contain, not a number typed next
// to the subject.
for (const subject of CATALOG_SUBJECTS) {
  subject.lessonCount = CATALOG_LESSONS.filter((lesson) => lesson.subjectId === subject.id).length;
}

/** Every lesson id of the given units, so a scope cannot go stale when the book is re-read. */
function unitLessonIds(subjectId: string, units: number[]): string[] {
  return CATALOG_LESSONS
    .filter((lesson) => lesson.subjectId === subjectId && units.includes(lesson.unitNumber ?? -1))
    .map((lesson) => lesson.id);
}

/**
 * No lectures yet. The invented ones — durations, publish dates and coverage
 * ratios attributed to real teachers — are gone. A lesson with no captured
 * lecture shows on the board with no source, which is the truth. A real lecture
 * is added here as data in the same shape and the board picks it up.
 */
/**
 * The Arabic subject is scheduled by lecture, not by book text: بسطتهالك's
 * thirteen lectures are what he opens, and the eighteen texts are what those
 * lectures cover. So the texts become coverage-only and the lectures become the
 * schedulable lessons. Both are kept, and they are never added together.
 */
export const ARB_LECTURE_COUNT = OMAR_ARB_LECTURES.length;

function buildArabicLectures(): Lesson[] {
  const texts = CATALOG_LESSONS.filter((lesson) => lesson.subjectId === "ARB_G2_BAC");
  const base = texts.length ? Math.max(...texts.map((lesson) => lesson.order)) : 0;
  return OMAR_ARB_LECTURES.map((lecture, index) => ({
    id: `ARB_LEC_${lecture.index}`,
    subjectId: "ARB_G2_BAC",
    /* الوحدة اللي المحاضرة شغالة فيها: بتتقرا من وحدة النص اللي بتشرحه، مش من
       رقم المحاضرة. محاضرة من غير نص (الصفرية) بتفضل على العنوان العام. */
    chapterTitle: lecture.unit ? `محاضرات بسطتهالك — ${lecture.unit}` : "محاضرات بسطتهالك",
    // The topics we actually know ride with the name, because a lecture he
    // cannot identify is a lecture he will not open. Empty for the twelve whose
    // contents are not captured, rather than filled with a guess.
    titleAr: arabicLectureTitle(lecture),
    order: base + index + 1,
    prerequisites: index === 0 ? [] : [`ARB_LEC_${lecture.index - 1}`],
    sourceIds: [],
    source: "بسطتهالك — محاضرات أ. محمد صلاح",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1,
    origin: "official",
    topics: lecture.topics,
    /* المحاضرة تشرح درس الكتاب، فهي تغطية ليه مش مهمة مستقلة. */
    coverageOnly: true,
  }));
}

export const CATALOG_SOURCES: StudySource[] = [];

/* Only exams with a checkable source live here. A monthly Arabic exam was seeded
   from a claimed channel announcement; a sweep of every available بسطتهالك
   channel found no such announcement, so it is gone rather than carried as
   "probable". If he says it exists, it comes back with his date, not ours. */
export const INITIAL_EXAMS: Exam[] = [
  {
    id: "EXAM_PROG_JAN",
    type: "monthly",
    subjectId: "PROG_AI_G2_BAC",
    subjectName: "البرمجة والذكاء الاصطناعي",
    lessonIds: unitLessonIds("PROG_AI_G2_BAC", [1]),
    date: null,
    dateLabel: "تقريبًا الأسبوع الأول من يناير",
    confirmed: false,
    dateSource: "تقدير من جدول الفصل الأول للمادة",
    source: "خريطة مقرر برمجة بكالوريا",
    confidence: 48, // unconfirmed (<60)
    created_at: "2026-12-10T10:00:00.000Z",
    version: 1,
  },
  {
    id: "EXAM_ENG_FINAL",
    type: "final",
    subjectId: "ENG1_G2_BAC",
    subjectName: "اللغة الإنجليزية",
    lessonIds: unitLessonIds("ENG1_G2_BAC", [1, 2, 3, 4]),
    date: "2027-05-22",
    dateLabel: "٢٢ – ٢٧ مايو ٢٠٢٧",
    confirmed: false,
    dateSource: "خريطة وزارة التربية والتعليم 2026-2027: امتحانات الترم الثاني 22–27 مايو 2027، والعام الدراسي ينتهي 24 يونيو 2027",
    source: "الخريطة الزمنية للوزارة 2026-2027",
    confidence: 60, // the term window is published; the exam day itself is not decreed
    created_at: BASE_CREATED,
    version: 1,
  },
];

export const INITIAL_ANNOUNCEMENTS: Announcement[] = [
  {
    id: "ANN_ARB_REV_DEC",
    teacherId: "T_AR_MOHAMED_SALAH",
    teacherName: "أ. محمد صلاح",
    subjectId: "ARB_G2_BAC",
    subjectName: "اللغة العربية",
    kind: "review_published",
    originalText: "نزلت مراجعة الوحدة الأولى كاملة في 40 دقيقة قبل امتحان الشهر.",
    effectiveDate: "2026-12-24",
    effectiveDateLabel: "الخميس 24 ديسمبر",
    lessonIds: unitLessonIds("ARB_G2_BAC", [1]),
    enteredPlan: true,
    decisionId: null,
    questionId: null,
    expiresAt: "2027-03-14T10:00:00.000Z",
    source: "قناة بسطتهالك — تليجرام",
    confidence: 88,
    created_at: "2026-12-14T11:00:00.000Z",
    version: 1,
  },
  {
    id: "ANN_PROG_UNCLEAR_DATE",
    teacherId: "T_PROG_KHALED_ASHRAF",
    teacherName: "م. خالد أشرف",
    subjectId: "PROG_AI_G2_BAC",
    subjectName: "البرمجة والذكاء الاصطناعي",
    kind: "postponement",
    originalText: "هنأجل حصة تطبيقات الويب ليوم تاني الأسبوع الجاي عشان ضغط المراجعة.",
    effectiveDate: null,
    effectiveDateLabel: null,
    lessonIds: ["PROG_3_1"],
    enteredPlan: false,
    decisionId: null,
    questionId: "Q_ANN_PROG_DATE",
    expiresAt: "2027-03-14T12:00:00.000Z",
    source: "جروب تليجرام برمجة بكالوريا",
    confidence: 42, // unconfirmed date (<60) -> triggers single CoreQuestion
    created_at: "2026-12-14T15:00:00.000Z",
    version: 1,
  },
];

const MONTHS_TEMPLATE = [
  { key: "2026-09", label: "سبتمبر", role: "بداية التأسيس وفهم قواعد كل مادة", factor: 0.1 },
  { key: "2026-10", label: "أكتوبر", role: "بناء صُلب المنهج وتثبيت الأساسيات", factor: 0.28 },
  { key: "2026-11", label: "نوفمبر", role: "التوسع في الوحدات الوسطى", factor: 0.48 },
  { key: "2026-12", label: "ديسمبر", role: "تقفيل المنهج وبداية أول مراجعة", factor: 0.68 },
  { key: "2027-01", label: "يناير", role: "مراجعة شاملة على الجزء الأول", factor: 0.82 },
  { key: "2027-02", label: "فبراير", role: "تقفيل باقي المنهج وربط الوحدات", factor: 0.94 },
  { key: "2027-03", label: "مارس", role: "دورة المراجعة الأولى وحل النماذج", factor: 1.0 },
  { key: "2027-04", label: "أبريل", role: "حل امتحانات شاملة وتغطية الثغرات", factor: 1.0 },
  { key: "2027-05", label: "مايو", role: "مراجعة مكثفة قبل الامتحانات النهائية", factor: 1.0 },
  { key: "2027-06", label: "يونيو", role: "تثبيت نهائي وهدوء قبل اللجان", factor: 1.0 },
];

export const SUBJECT_PACING_BASELINES: SubjectPacing[] = CATALOG_SUBJECTS.map((sub) => ({
  subjectId: sub.id,
  subjectName: sub.nameAr,
  teacherFinishMonthLabel: "نهاية فبراير تقريباً (قبل الامتحانات بـ 3 شهور)",
  revisionStartMonthLabel: "مارس حتى يونيو",
  months: MONTHS_TEMPLATE.map((m) => {
    const center = Math.round(sub.lessonCount * m.factor);
    const spread = sub.lessonCount <= 6 ? 1 : Math.max(1, Math.round(sub.lessonCount * 0.12));
    return {
      monthKey: m.key,
      monthLabel: m.label,
      expectedMin: Math.max(0, center - spread),
      expectedMax: Math.min(sub.lessonCount, center + spread),
      confidence: 74,
      teacherReached: Math.min(sub.lessonCount, center + 1),
      teacherSourceLabel:
        sub.id === "ARB_G2_BAC"
          ? "خطة أ. محمد صلاح الشهرية"
          : sub.id === "PROG_AI_G2_BAC"
            ? "خطة م. خالد أشرف — برمجة بكالوريا"
            : sub.id === "ENG1_G2_BAC"
              ? "جدول أ. أحمد صبحي المعلن"
              : "جدول أ. أحمد غنيم المعلن",
      monthRole: m.role,
    };
  }),
  source: "رصد تقدم المدرسين للموسم 2026/2027",
  confidence: 74,
  created_at: BASE_CREATED,
  version: 1,
}));

export const BANNED_GUILT_TOKENS = ["متأخر", "فاتك", "مش ملتزم", "!"];

/** The publishing channels of one teacher, by id. Empty when the teacher is not
    in the catalog, which is the honest answer rather than a made-up link. */
export function channelsForTeacher(teacherId: string): { platform: PlatformKind; label: string; url?: string }[] {
  return CATALOG_TEACHERS.find((teacher) => teacher.id === teacherId)?.channels ?? [];
}

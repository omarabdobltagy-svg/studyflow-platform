/**
 * A picture about the lesson, not about the teacher.
 *
 * Two sources, both checked against the subject before they are used:
 *  1. the curated set the canvas already ships (`public/img/opt/`), one photo
 *     per subject, hand-picked for the topic;
 *  2. Wikimedia Commons, searched inside the subject's own categories, with a
 *     relevance gate: a file is only accepted when its own name carries a word
 *     from that subject's list.
 * Nothing passes the gate? The card draws its plate. It never shows a random
 * picture, a teacher's face, or a broken image.
 */
import { photoForLesson } from "../canvas/canvasPhotos";

type Subject = "history" | "arabic" | "english" | "code" | "neutral";

/**
 * A lesson can be more specific than its subject: «Social Media and Self-Image»
 * is not «a book page», and «أساسيات التعلم الآلي» is not «an old computer».
 * These are checked before the subject's own rules.
 */
const LESSON_RULES: { test: RegExp; categories: string[]; words: RegExp }[] = [
  {
    test: /social media|selfie|سوشيال|سيلفي/i,
    categories: ["Category:Social media", "Category:Selfies", "Category:Smartphones"],
    words: /social|selfie|smartphone|phone|instagram|facebook|twitter|screen/i,
  },
  {
    test: /brand|marketing|إعلان|تسويق|social|media/i,
    categories: ["Category:Billboards", "Category:Advertising", "Category:Supermarket shelves"],
    words: /billboard|advert|brand|shelf|product|packaging|market|campaign/i,
  },
  {
    test: /machine learning|تعلم الآلي|neural|شبكات عصبية|بيانات/i,
    categories: ["Category:Machine learning", "Category:Artificial neural networks", "Category:Data visualization"],
    words: /machine learning|neural|data|learning|algorithm|network/i,
  },
];

/** The subject's own categories on Commons, and the words a file must carry. */
const SUBJECT_RULES: {
  test: RegExp;
  subject: Subject;
  categories: string[];
  words: RegExp;
}[] = [
  {
    test: /تاريخ|حضارة|احتلال|ثورة|معاهدة/,
    subject: "history",
    categories: ["Category:History of Egypt", "Category:1919 Egyptian Revolution", "Category:Egyptian revolution of 1919"],
    words: /egypt|1919|revolution|cairo|history|demonstration|protest/i,
  },
  {
    test: /عربي|عربية|نحو|بلاغة|نصوص/,
    subject: "arabic",
    categories: ["Category:Arabic calligraphy", "Category:Arabic manuscripts"],
    words: /arab|calligraph|manuscript|script|quran|folio/i,
  },
  {
    test: /إنجليز|انجليز|english|literature/i,
    subject: "english",
    categories: ["Category:Billboards", "Category:Advertising", "Category:Supermarket shelves"],
    words: /billboard|advert|brand|shelf|product|packaging|market|campaign/i,
  },
  {
    test: /برمج|حاسب|تكنولوج|شبك|بيانات|خوارزم|code|cs/i,
    subject: "code",
    categories: ["Category:Computer programming", "Category:Source code", "Category:Server rooms"],
    words: /code|program|source|server|computer|software|algorithm|terminal/i,
  },
];

function ruleFor(node: { subjectName?: string | null; title?: string | null }) {
  const title = node.title ?? "";
  const hay = `${node.subjectName ?? ""} ${title}`;
  const lesson = LESSON_RULES.find((rule) => rule.test.test(title));
  if (lesson) return lesson;
  return SUBJECT_RULES.find((rule) => rule.test.test(hay)) ?? null;
}

/** A photo already used on another card is not reused: two lessons, two pictures. */
const USED = new Set<string>();
const CACHE = new Map<string, string | null>();

/** A photograph, not a drawing: vector art, diagrams and logos are refused. */
const DRAWING = /diagram|logo|icon|chart|graph|scheme|clipart|drawing|illustration|vector|svg|map\b|poster|flag|coat of arms|how much|talking|mentions|survey|statistic|trend|share of|analysis|infographic/i;

function acceptable(mime: string | undefined, width: number | undefined, name: string): boolean {
  if (!mime || !/^image\/(jpeg|png|webp)$/.test(mime)) return false;
  if ((width ?? 0) < 600) return false;
  if (DRAWING.test(name)) return false;
  return true;
}

type Page = { title?: string; imageinfo?: { thumburl?: string; url?: string; mime?: string; width?: number }[] };

async function fromCategory(category: string): Promise<Page[]> {
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    `&generator=categorymembers&gcmtitle=${encodeURIComponent(category)}` +
    "&gcmtype=file&gcmlimit=20&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=800";
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, Page> } };
    return Object.values(data.query?.pages ?? {});
  } catch {
    return [];
  }
}

/**
 * Is this actually a photograph? A drawing or a chart is a flat field of a few
 * colours; a photo has thousands. Sampled on a 64x64 canvas. A check that cannot
 * run (no canvas, a tainted draw) lets the picture through rather than blocking
 * the card.
 */
async function looksLikePhoto(url: string, strictBrightness = true): Promise<boolean> {
  if (typeof document === "undefined") return true;
  return new Promise<boolean>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const done = (ok: boolean) => resolve(ok);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext("2d");
        if (!ctx) return done(true);
        ctx.drawImage(img, 0, 0, 64, 64);
        const { data } = ctx.getImageData(0, 0, 64, 64);
        const seen = new Set<number>();
        const lum: number[] = [];
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          seen.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
          lum.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
        }
        const meanLum = lum.reduce((sum, v) => sum + v, 0) / lum.length;
        const variance = lum.reduce((sum, v) => sum + (v - meanLum) ** 2, 0) / lum.length;
        const spread = Math.sqrt(variance);
        /* A photo has many colours, or — a scanned page — a wide tonal spread.
           A flat drawing has neither. A bright, evenly lit graphic is refused. */
        const photographic = seen.size >= 400 || spread >= 26;
        /* A scanned manuscript is a bright, pale page and still a photograph:
           for the calligraphy and manuscript categories the brightness gate is
           off, and only the "is it a drawing" test stays. */
        done(photographic && (!strictBrightness || meanLum / 255 <= 0.86));
      } catch {
        done(true);
      }
    };
    img.onerror = () => done(false);
    img.src = url;
  });
}

function hashOf(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

/** The lesson's picture, once per card per session. A miss is remembered too. */
export async function imageFor(node: { id: string; subjectName?: string | null; title?: string | null }): Promise<string | null> {
  if (CACHE.has(node.id)) return CACHE.get(node.id) ?? null;
  /* Only two subjects have a picture that passed review: Arabic and History.
     Everywhere else the card draws its plate — a photo is the exception. */
  if (!/عربي|عربية|تاريخ|إنجليز|انجليز|english/i.test(node.subjectName ?? "")) {
    CACHE.set(node.id, null);
    return null;
  }

  /* 1. The curated photo for this subject, when the lesson is not about
     something more specific than its subject. */
  const hay = `${node.subjectName ?? ""} ${node.title ?? ""}`;
  const specific =
    LESSON_RULES.some((rule) => rule.test.test(node.title ?? "")) ||
    /إنجليز|انجليز|english|برمج|حاسب|تكنولوج|code|cs/i.test(hay);
  const curated = specific ? null : photoForLesson(node.subjectName ?? "", node.title ?? "");
  if (curated && !USED.has(curated.src)) {
    USED.add(curated.src);
    CACHE.set(node.id, curated.src);
    return curated.src;
  }

  /* 2. Commons, inside the subject's own categories, with the gate on the name. */
  const rule = ruleFor(node);
  let found: string | null = null;
  if (rule) {
    const candidates: { url: string; name: string }[] = [];
    for (const category of rule.categories) {
      const pages = await fromCategory(category);
      for (const page of pages) {
        const info = page.imageinfo?.[0];
        if (!info) continue;
        const name = page.title ?? "";
        if (!acceptable(info.mime, info.width, name)) continue;
        if (!rule.words.test(name)) continue;
        const url = info.thumburl ?? info.url;
        if (!url) continue;
        candidates.push({ url, name });
      }
      if (candidates.length >= 6) break;
    }
    /* The manuscript categories are pale pages by nature: no brightness gate. */
    const strictBrightness = !rule.categories.some((category) => /calligraphy|manuscript/i.test(category));
    if (candidates.length > 0) {
      /* A stable start per card, then the first one that is really a photograph. */
      const start = hashOf(node.id) % candidates.length;
      for (let step = 0; step < candidates.length && step < 5; step += 1) {
        const pick = candidates[(start + step) % candidates.length];
        if (USED.has(pick.url)) continue;
        if (!(await looksLikePhoto(pick.url, strictBrightness))) continue;
        found = pick.url;
        USED.add(pick.url);
        break;
      }
    }
  }

  CACHE.set(node.id, found);
  return found;
}

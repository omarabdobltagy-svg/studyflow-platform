/**
 * A picture about the lesson, not about the teacher.
 *
 * Every term is built from the lesson's own subject and title, never from a
 * person, and every picture comes from a free source with no key: Wikimedia
 * Commons first, then the Arabic Wikipedia lead image. A miss returns null and
 * the card draws its own plate instead — a card never shows a broken image.
 */

/** One search phrase per lesson: the subject says what world, the title says what in it. */
const BY_TITLE: { test: RegExp; term: string }[] = [
  { test: /١٩١٩|1919|الاحتلال|مقاومة/, term: "Egyptian Revolution 1919" },
  { test: /محمد علي/, term: "Muhammad Ali Pasha" },
  { test: /الأسماء الخمسة|نحو|إعراب/, term: "Arabic calligraphy manuscript" },
  { test: /خط|بلاغة|أدب/, term: "Arabic calligraphy" },
  { test: /vocabulary|مفردات/, term: "London street" },
  { test: /grammar|قواعد/, term: "English grammar book" },
  { test: /ذكاء|AI|neural/, term: "Artificial neural network diagram" },
  { test: /برمج|كود|code/, term: "Source code screenshot" },
];

const BY_SUBJECT: { test: RegExp; term: string }[] = [
  { test: /تاريخ/, term: "History of Egypt" },
  { test: /عربي|عربية/, term: "Arabic manuscript" },
  { test: /إنجليز|انجليز|english/i, term: "England countryside" },
  { test: /برمج|program|code|cs/i, term: "Source code screenshot" },
];

export function imageTermFor(node: { subjectName?: string | null; title?: string | null }): string {
  const title = node.title ?? "";
  const subject = node.subjectName ?? "";
  const byTitle = BY_TITLE.find((entry) => entry.test.test(title));
  if (byTitle) return byTitle.term;
  const bySubject = BY_SUBJECT.find((entry) => entry.test.test(subject));
  return bySubject?.term ?? "Study desk";
}

const CACHE = new Map<string, string | null>();

function acceptable(mime: string | undefined, width: number | undefined): boolean {
  if (!mime || !/^image\/(jpeg|png|webp)$/.test(mime)) return false;
  return (width ?? 0) >= 600;
}

async function fromCommons(term: string): Promise<string | null> {
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    "&generator=search&gsrnamespace=6&gsrlimit=8" +
    `&gsrsearch=${encodeURIComponent(`${term} filetype:bitmap`)}` +
    "&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=800";
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = (await res.json()) as {
    query?: { pages?: Record<string, { title?: string; imageinfo?: { thumburl?: string; url?: string; mime?: string; width?: number }[] }> };
  };
  const pages = Object.values(data.query?.pages ?? {});
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    if (!acceptable(info.mime, info.width)) continue;
    return info.thumburl ?? info.url ?? null;
  }
  return null;
}

async function fromWikipedia(term: string): Promise<string | null> {
  const res = await fetch(`https://ar.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(term)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { thumbnail?: { source?: string; width?: number } };
  return data.thumbnail?.source ?? null;
}

/** The lesson's picture, once per card per session. A miss is remembered too. */
export async function imageFor(node: { id: string; subjectName?: string | null; title?: string | null }): Promise<string | null> {
  if (CACHE.has(node.id)) return CACHE.get(node.id) ?? null;
  const term = imageTermFor(node);
  let found: string | null = null;
  try {
    found = await fromCommons(term);
  } catch {
    found = null;
  }
  if (!found) {
    try {
      found = await fromWikipedia(term);
    } catch {
      found = null;
    }
  }
  CACHE.set(node.id, found);
  return found;
}

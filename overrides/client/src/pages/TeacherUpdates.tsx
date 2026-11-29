import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import {
  ArrowLeft,
  BellRing,
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Facebook,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Video,
  Youtube,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

type UpdateKind =
  | "new_content"
  | "lecture_cancelled"
  | "class_suspended"
  | "schedule_changed"
  | "revision"
  | "general";

type TeacherUpdate = {
  externalId: string;
  teacherId: string;
  teacherName: string;
  sourceType: "youtube" | "facebook";
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  observedAt: string;
  savedReferenceAt?: string;
  announcementType?: UpdateKind;
  confidence?: "high" | "medium" | "low";
  durationMinutes?: number;
  contentAnalysis?: {
    contentType?: "revision" | "lesson" | "announcement" | "mixed" | "unknown";
    status?: "processing" | "retry_wait" | "complete" | "failed";
    summaryAr?: string;
    topics?: Array<{
      titleAr?: string;
      descriptionAr?: string;
      startSeconds?: number;
      confidence?: "high" | "medium" | "low";
    }>;
    teacherInstructions?: Array<{
      instructionAr?: string;
      kind?: string;
      confidence?: "high" | "medium" | "low";
      explicit?: boolean;
    }>;
  };
};

type UpdateFilter = "all" | "today" | "week" | "alerts" | "saved";

const ALERT_KINDS = new Set<UpdateKind>([
  "lecture_cancelled",
  "class_suspended",
  "schedule_changed",
]);

function parseSelection(value: unknown): Record<string, any> {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, any>
    : {};
}

function safeSourceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    const allowed = [
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "youtu.be",
      "www.youtu.be",
      "facebook.com",
      "www.facebook.com",
      "m.facebook.com",
    ];
    return allowed.includes(host) ? url.toString() : null;
  } catch {
    return null;
  }
}

function readUpdates(value: unknown, now = Date.now(), retainExpired = false): TeacherUpdate[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((candidate: any) => {
    if (!candidate || typeof candidate !== "object") return [];
    const externalId = String(candidate.externalId ?? "");
    const url = safeSourceUrl(candidate.url);
    const publishedAt = String(candidate.publishedAt ?? "");
    const observedAt = String(candidate.observedAt ?? "");
    const publishedTimestamp = Date.parse(publishedAt);
    const retentionCutoff = now - 30 * 24 * 60 * 60 * 1000;
    if (!externalId || seen.has(externalId) || !url || !Number.isFinite(publishedTimestamp)
      || (!retainExpired && publishedTimestamp < retentionCutoff)
      || publishedTimestamp > now + 5 * 60 * 1000) return [];
    seen.add(externalId);
    return [{
      externalId,
      teacherId: String(candidate.teacherId ?? ""),
      teacherName: String(candidate.teacherName ?? "مدرس غير محدد"),
      sourceType: candidate.sourceType === "facebook" ? ("facebook" as const) : ("youtube" as const),
      title: String(candidate.title ?? "تحديث جديد من المدرس"),
      description: String(candidate.description ?? ""),
      url,
      publishedAt,
      observedAt,
      ...(typeof candidate.savedReferenceAt === "string" ? { savedReferenceAt: candidate.savedReferenceAt } : {}),
      announcementType: candidate.announcementType,
      confidence: candidate.confidence,
      durationMinutes: Number.isFinite(Number(candidate.durationMinutes)) ? Number(candidate.durationMinutes) : undefined,
      contentAnalysis: candidate.contentAnalysis && typeof candidate.contentAnalysis === "object"
        ? candidate.contentAnalysis
        : undefined,
    }];
  }).sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt));
}

function cairoDateKey(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(date);
}

function publishedWithinDays(item: TeacherUpdate, days: number, now = Date.now()): boolean {
  const publishedAt = Date.parse(item.publishedAt);
  const age = now - publishedAt;
  return Number.isFinite(publishedAt) && age >= 0 && age <= days * 24 * 60 * 60 * 1000;
}

function formatDateTime(value: string | undefined, includeTime = true): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "غير متاح";
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(includeTime ? { hour: "numeric", minute: "2-digit", hour12: true } : {}),
  }).format(new Date(value));
}

function kindPresentation(item: TeacherUpdate) {
  if (item.contentAnalysis?.status === "complete" && item.contentAnalysis.contentType === "lesson") {
    return { label: "محاضرة مؤكدة بالتحليل", className: "is-lesson", detail: "تم تحليل محتوى الفيديو وتصنيفه كمحاضرة." };
  }
  if (item.contentAnalysis?.status === "complete" && item.contentAnalysis.contentType === "revision") {
    return { label: "مراجعة", className: "is-revision", detail: "تم تحليل محتوى الفيديو وتصنيفه كمراجعة." };
  }
  switch (item.announcementType) {
    case "lecture_cancelled": return { label: "إلغاء محاضرة", className: "is-alert", detail: "إعلان مصنف كإلغاء محاضرة." };
    case "class_suspended": return { label: "تعليق حصص", className: "is-alert", detail: "إعلان مصنف كتعليق للحصص." };
    case "schedule_changed": return { label: "تغيير موعد", className: "is-alert", detail: "إعلان مصنف كتغيير في الموعد." };
    case "revision": return { label: "مراجعة", className: "is-revision", detail: "صُنّف العنوان أو الوصف كمراجعة، ولم يثبت بعد تحليل المحتوى." };
    case "new_content": return { label: "فيديو جديد", className: "is-new", detail: "فيديو منشور حديثًا من قناة المدرس المختار. لا يعني وحده أن الفيديو محاضرة جديدة." };
    default: return { label: "تحديث من المدرس", className: "is-neutral", detail: "تحديث عام من مصدر المدرس." };
  }
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

export default function TeacherUpdates() {
  const [, setLocation] = useLocation();
  const profile = trpc.studentProfile.get.useQuery(undefined, {
    retry: 1,
    refetchOnWindowFocus: true,
    staleTime: 20_000,
  });
  const [filter, setFilter] = useState<UpdateFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState(() =>
    typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("update") || ""
  );

  const selection = useMemo(() => parseSelection(profile.data?.selection), [profile.data?.selection]);
  const recentUpdates = useMemo(() => readUpdates(selection.teacherPublicUpdates), [selection.teacherPublicUpdates]);
  const savedUpdates = useMemo(
    () => readUpdates(selection.teacherSavedUpdates, Date.now(), true),
    [selection.teacherSavedUpdates],
  );
  const savedIds = useMemo(() => new Set(savedUpdates.map(item => item.externalId)), [savedUpdates]);
  const updates = useMemo(() => {
    const merged = new Map<string, TeacherUpdate>();
    for (const item of savedUpdates) merged.set(item.externalId, item);
    // Prefer the live copy because analysis may have been refreshed after pinning.
    for (const item of recentUpdates) merged.set(item.externalId, item);
    return [...merged.values()].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }, [recentUpdates, savedUpdates]);
  const saveTeacherUpdate = trpc.teacherUpdates.setSaved.useMutation({
    onSuccess: async result => {
      await profile.refetch();
      toast.success(result.saved ? "تم حفظ المرجع في المحفوظات." : "تمت إزالة المرجع من المحفوظات.");
    },
    onError: error => toast.error(error.message || "تعذّر حفظ المرجع."),
  });
  const scanState = selection.teacherPublicScanState && typeof selection.teacherPublicScanState === "object"
    ? selection.teacherPublicScanState as Record<string, string>
    : {};
  const latestScanAt = useMemo(() => {
    const timestamps = Object.values(scanState)
      .map(value => Date.parse(String(value)))
      .filter(Number.isFinite);
    return timestamps.length ? new Date(Math.max(...timestamps)).toISOString() : "";
  }, [scanState]);
  const todayKey = cairoDateKey(new Date());
  const todayCount = updates.filter(item => cairoDateKey(item.publishedAt) === todayKey).length;
  const teacherCount = new Set(updates.map(item => item.teacherId).filter(Boolean)).size;
  const selectedUpdate = updates.find(item => item.externalId === selectedId) ?? null;

  useEffect(() => {
    const syncFromUrl = () => setSelectedId(new URLSearchParams(window.location.search).get("update") || "");
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const visibleUpdates = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("ar");
    const now = Date.now();
    return updates.filter(item => {
      const published = Date.parse(item.publishedAt);
      const isToday = cairoDateKey(item.publishedAt) === todayKey;
      const withinWeek = Number.isFinite(published) && now - published <= 7 * 24 * 60 * 60 * 1000;
      if (filter === "today" && !isToday) return false;
      if (filter === "week" && !withinWeek) return false;
      if (filter === "alerts" && !ALERT_KINDS.has(item.announcementType || "general")) return false;
      if (filter === "saved" && !savedIds.has(item.externalId)) return false;
      if (query && ![item.title, item.teacherName, item.description].join(" ").toLocaleLowerCase("ar").includes(query)) return false;
      return true;
    });
  }, [updates, filter, searchQuery, todayKey, savedIds]);

  const openUpdate = (item: TeacherUpdate) => {
    setSelectedId(item.externalId);
    setLocation("/teacher-updates?update=" + encodeURIComponent(item.externalId));
  };

  const closeUpdate = () => {
    setSelectedId("");
    setLocation("/teacher-updates");
  };

  const toggleSaved = (item: TeacherUpdate) => {
    saveTeacherUpdate.mutate({ externalId: item.externalId, saved: !savedIds.has(item.externalId) });
  };

  const filterItems: Array<{ id: UpdateFilter; label: string; count: number }> = [
    { id: "all", label: "كل التحديثات", count: updates.length },
    { id: "today", label: "نُشرت اليوم", count: todayCount },
    { id: "week", label: "آخر 7 أيام", count: updates.filter(item => publishedWithinDays(item, 7)).length },
    { id: "alerts", label: "إعلانات مهمة", count: updates.filter(item => ALERT_KINDS.has(item.announcementType || "general")).length },
    { id: "saved", label: "المحفوظات", count: savedUpdates.length },
  ];

  return (
    <DashboardLayout
      title="تحديثات المدرسين"
      description="سجل ثابت للمحاضرات والفيديوهات والإعلانات العامة المنشورة من قنوات مدرسيك."
      action={
        <Button type="button" variant="outline" className="rounded-xl" onClick={() => void profile.refetch()} disabled={profile.isFetching}>
          {profile.isFetching ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          <span>تحديث السجل</span>
        </Button>
      }
    >
      <div className="sf-teacher-updates">
        <section className="sf-tu-hero">
          <div className="sf-tu-hero-copy">
            <span className="sf-tu-kicker"><BellRing className="size-3.5" /> MONITORING / TEACHER FEED</span>
            <h2>كل جديد من مدرسيك، في مكان واحد.</h2>
            <p>احفظ أي فيديو مهم في المحفوظات؛ يظل مرجعه متاحًا بعد انتهاء التغذية الحديثة. تاريخ النشر منفصل عن وقت اكتشاف المنصة، حتى لا نخلط بين «نُشر اليوم» و«اكتُشف اليوم».</p>
            <div className="sf-tu-sync">
              <span className="sf-tu-live-dot" />
              <span>{latestScanAt ? "آخر مزامنة ناجحة: " + formatDateTime(latestScanAt) : "في انتظار أول مزامنة لقنوات المدرسين المختارة"}</span>
            </div>
          </div>
          <div className="sf-tu-hero-orbit" aria-hidden="true">
            <div className="sf-tu-orbit-ring sf-tu-orbit-ring-one" />
            <div className="sf-tu-orbit-ring sf-tu-orbit-ring-two" />
            <div className="sf-tu-orbit-core"><Video className="size-7" /><span>LIVE FEED</span></div>
          </div>
          <div className="sf-tu-metrics">
            <article><span>منشور اليوم</span><strong>{todayCount.toLocaleString("en-US")}</strong><small>وفق تاريخ النشر بتوقيت القاهرة</small></article>
            <article><span>تحديث محفوظ</span><strong>{updates.length.toLocaleString("en-US")}</strong><small>خلال آخر 30 يومًا</small></article>
            <article><span>مدرس مرصود</span><strong>{teacherCount.toLocaleString("en-US")}</strong><small>من المدرسين المختارين</small></article>
          </div>
        </section>

        {profile.isLoading ? (
          <section className="sf-tu-state"><Loader2 className="size-5 animate-spin" /> جارٍ تحميل سجل المدرسين.</section>
        ) : profile.isError ? (
          <section className="sf-tu-state is-error">
            <p>تعذّر تحميل سجل التحديثات. لم يتم حذف أي بيانات.</p>
            <Button type="button" variant="outline" onClick={() => void profile.refetch()}>إعادة المحاولة</Button>
          </section>
        ) : selectedId ? (
          selectedUpdate ? (
            <motion.section className="sf-tu-detail" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <div className="sf-tu-detail-topline">
                <Button type="button" variant="ghost" className="sf-tu-back" onClick={closeUpdate}>
                  <ArrowLeft className="size-4" /> العودة إلى سجل التحديثات
                </Button>
                <div className="sf-tu-reference-actions">
                  <span className="sf-tu-reference">مرجع: {selectedUpdate.externalId}</span>
                  <Button type="button" size="sm" variant="outline" disabled={saveTeacherUpdate.isPending}
                    onClick={() => toggleSaved(selectedUpdate)}>
                    {savedIds.has(selectedUpdate.externalId) ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
                    {savedIds.has(selectedUpdate.externalId) ? "إزالة من المحفوظات" : "حفظ المرجع"}
                  </Button>
                </div>
              </div>
              <div className="sf-tu-detail-heading">
                <span className={"sf-tu-kind " + kindPresentation(selectedUpdate).className}>{kindPresentation(selectedUpdate).label}</span>
                <h2>{selectedUpdate.title}</h2>
                <p>{selectedUpdate.teacherName} · {selectedUpdate.sourceType === "youtube" ? "قناة YouTube" : "صفحة Facebook"}</p>
              </div>
              <div className="sf-tu-date-grid">
                <article>
                  <CalendarClock className="size-5" />
                  <span>تاريخ النشر الأصلي</span>
                  <strong>{formatDateTime(selectedUpdate.publishedAt)}</strong>
                  <small>{cairoDateKey(selectedUpdate.publishedAt) === todayKey ? "نُشرت اليوم بتوقيت القاهرة" : "هذا هو وقت النشر الذي يقدمه المصدر"}</small>
                </article>
                <article>
                  <Clock3 className="size-5" />
                  <span>وقت اكتشاف StudyFlow</span>
                  <strong>{formatDateTime(selectedUpdate.observedAt)}</strong>
                  <small>وقت رصد التحديث في آخر عملية مزامنة سجلته</small>
                </article>
              </div>
              <div className="sf-tu-detail-body">
                <div className="sf-tu-detail-copy">
                  <h3>حالة التحقق</h3>
                  <p>{kindPresentation(selectedUpdate).detail}</p>
                  {selectedUpdate.contentAnalysis?.status === "processing" && <p className="sf-tu-analysis-state">يجري تحليل محتوى الفيديو لتحديد ما إذا كان محاضرة أو مراجعة.</p>}
                  {selectedUpdate.contentAnalysis?.summaryAr && (
                    <>
                      <h3>ملخص تحليل المحتوى</h3>
                      <p>{selectedUpdate.contentAnalysis.summaryAr}</p>
                    </>
                  )}
                  {!!selectedUpdate.contentAnalysis?.topics?.length && (
                    <>
                      <h3>موضوعات تم التعرف عليها</h3>
                      <div className="sf-tu-topics">
                        {selectedUpdate.contentAnalysis.topics.map((topic, index) => (
                          <article key={selectedUpdate.externalId + "-topic-" + index}>
                            <strong>{topic.titleAr || "موضوع من الفيديو"}</strong>
                            <span>{topic.descriptionAr || ""}</span>
                            {Number.isFinite(topic.startSeconds) && (
                              <small>بداية المقطع: {formatDuration(Number(topic.startSeconds))}</small>
                            )}
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                  {!!selectedUpdate.contentAnalysis?.teacherInstructions?.length && (
                    <>
                      <h3>تعليمات المدرس التي ظهرت في الفيديو</h3>
                      <div className="sf-tu-instructions">
                        {selectedUpdate.contentAnalysis.teacherInstructions.map((instruction, index) => (
                          <p key={selectedUpdate.externalId + "-instruction-" + index}>{instruction.instructionAr}</p>
                        ))}
                      </div>
                    </>
                  )}
                  {selectedUpdate.description && (
                    <>
                      <h3>وصف المصدر</h3>
                      <p className="sf-tu-description">{selectedUpdate.description}</p>
                    </>
                  )}
                </div>
                <aside className="sf-tu-source-panel">
                  <span className="sf-tu-source-mark">{selectedUpdate.sourceType === "youtube" ? <Youtube className="size-5" /> : <Facebook className="size-5" />}</span>
                  <strong>العودة إلى المصدر الأصلي</strong>
                  <p>افتح المنشور لدى المدرس للتأكد من التفاصيل أو مشاهدة الفيديو كاملًا.</p>
                  <a href={selectedUpdate.url} target="_blank" rel="noopener noreferrer" className="sf-tu-source-link">
                    فتح المصدر <ExternalLink className="size-4" />
                  </a>
                  <small>معرّف المرجع: {selectedUpdate.externalId}</small>
                </aside>
              </div>
            </motion.section>
          ) : (
            <section className="sf-tu-state is-error">
              <p>هذا العنصر لم يعد موجودًا في السجل الحالي؛ قد يكون تجاوز فترة الاحتفاظ البالغة 30 يومًا.</p>
              <Button type="button" variant="outline" onClick={closeUpdate}>العودة إلى السجل</Button>
            </section>
          )
        ) : (
          <>
            <section className="sf-tu-toolbar">
              <div className="sf-tu-filter-list" role="tablist" aria-label="تصفية تحديثات المدرسين">
                {filterItems.map(item => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={filter === item.id}
                    className={filter === item.id ? "is-active" : ""}
                    key={item.id}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}<span>{item.count.toLocaleString("en-US")}</span>
                  </button>
                ))}
              </div>
              <label className="sf-tu-search">
                <Search className="size-4" />
                <Input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="ابحث باسم المدرس أو عنوان الفيديو..." />
              </label>
            </section>
            {visibleUpdates.length ? (
              <section className="sf-tu-feed" aria-label="سجل تحديثات المدرسين">
                <header className="sf-tu-feed-heading">
                  <div><span>PUBLIC SOURCE ARCHIVE</span><h3>سجل المنشورات</h3></div>
                  <p>{visibleUpdates.length.toLocaleString("en-US")} نتيجة · الأحدث أولًا</p>
                </header>
                <div className="sf-tu-grid">
                  <AnimatePresence initial={false}>
                    {visibleUpdates.map((item, index) => {
                      const kind = kindPresentation(item);
                      const isToday = cairoDateKey(item.publishedAt) === todayKey;
                      const isLesson = item.contentAnalysis?.status === "complete" && item.contentAnalysis.contentType === "lesson";
                      return (
                        <motion.article
                          key={item.externalId}
                          className="sf-tu-card"
                          layout
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.24, delay: Math.min(index * 0.025, 0.2) }}
                        >
                          <div className="sf-tu-card-top">
                            <span className={"sf-tu-kind " + kind.className}>{kind.label}</span>
                            <span className="sf-tu-source-type">{item.sourceType === "youtube" ? <><Youtube className="size-3.5" /> YouTube</> : <><Facebook className="size-3.5" /> Facebook</>}</span>
                          </div>
                          <button type="button" className="sf-tu-card-title" onClick={() => openUpdate(item)}>
                            <strong>{item.title}</strong>
                            <ArrowLeft className="size-4" />
                          </button>
                          <p className="sf-tu-teacher">{item.teacherName}</p>
                          <div className="sf-tu-card-dates">
                            <span className={isToday ? "is-today" : ""}><CalendarClock className="size-3.5" /> النشر: {formatDateTime(item.publishedAt)}</span>
                            <span><Clock3 className="size-3.5" /> الرصد: {formatDateTime(item.observedAt)}</span>
                          </div>
                          {!isLesson && item.announcementType === "new_content" && item.contentAnalysis?.status !== "complete" && (
                            <p className="sf-tu-unverified">فيديو جديد من المدرس؛ لم يؤكد التحليل بعد أنه محاضرة.</p>
                          )}
                          <div className="sf-tu-card-actions">
                            <Button type="button" variant="outline" size="sm" onClick={() => openUpdate(item)}>
                              فتح المرجع <ArrowLeft className="size-3.5" />
                            </Button>
                            <Button type="button" variant="ghost" size="sm" disabled={saveTeacherUpdate.isPending}
                              aria-label={savedIds.has(item.externalId) ? "إزالة من المحفوظات" : "حفظ المرجع"}
                              onClick={() => toggleSaved(item)}>
                              {savedIds.has(item.externalId) ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
                              {savedIds.has(item.externalId) ? "محفوظ" : "حفظ"}
                            </Button>
                            {isToday && <span className="sf-tu-today-mark"><CheckCircle2 className="size-3.5" /> نُشرت اليوم</span>}
                          </div>
                        </motion.article>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </section>
            ) : (
              <section className="sf-tu-empty">
                <span><BellRing className="size-6" /></span>
                <h3>{filter === "saved" ? "لا توجد مراجع محفوظة بعد" : updates.length ? "لا توجد نتائج لهذا الفلتر" : "لا توجد منشورات محفوظة حتى الآن"}</h3>
                <p>
                  {updates.length
                    ? "جرّب فلترًا آخر أو احذف كلمات البحث."
                    : filter === "saved"
                      ? "عند حفظ مرجع، سيظل ظاهرًا هنا حتى بعد انتهاء فترة الاحتفاظ بالتغذية الحديثة."
                      : "سيظهر هنا المحتوى الذي يرصد من قنوات المدرسين المختارين. يحتفظ السجل الحديث بالتحديثات لمدة 30 يومًا، بينما تحتفظ المحفوظات بالمراجع التي ثبّتها بنفسك."}
                </p>
                {updates.length > 0 && <Button type="button" variant="outline" onClick={() => { setFilter("all"); setSearchQuery(""); }}>عرض كل التحديثات</Button>}
              </section>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

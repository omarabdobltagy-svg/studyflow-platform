import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import DashboardLayout from "@/components/DashboardLayout";
import {
  ConfirmationBadge,
  EmptyStateCard,
  GlassPanel,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { useShell } from "@/contexts/ShellContext";
import { displayBranchTitle, displayCurriculumTitle } from "@/lib/curriculum-display";
import { trpc } from "@/lib/trpc";
import {
  getEnglishCategoryBadgeLabel,
  getEnglishLessonCategory,
  getSIECheckpointProgressBranches,
  getSIEStudentVisibleBranches,
  getSIESubject,
  getSIETeacher,
} from "@shared/sie-catalog";
import {
  ArrowUpRight,
  BookOpenCheck,
  Check,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  Youtube,
} from "lucide-react";

type ReviewCandidate = {
  externalId: string;
  teacherId: string;
  teacherName: string;
  teacherBrand: string;
  title: string;
  channelTitle: string;
  url: string;
  publishedAt: string;
  description: string;
  matchedSignals: number;
  matchedTopics?: string[];
  isSelectedTeacher?: boolean;
  analysisStatus?: string;
  accepted: boolean;
  verificationState: string;
  relevance: string;
};

function getYouTubeId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^youtube:([A-Za-z0-9_-]{6,20})$/.exec(value);
  return match?.[1] ?? null;
}

export default function YouTubeReviews() {
  const utils = trpc.useUtils();
  const { openLessonDetail } = useShell();

  const profile = trpc.studentProfile.get.useQuery(undefined, {
    retry: 1,
    refetchOnWindowFocus: true,
  });
  const subjects = useMemo(
    () => (profile.data?.subjectIds ?? []).filter(id => /_G2_BAC$/.test(id)),
    [profile.data?.subjectIds],
  );

  const [initialSearch] = useState(() =>
    typeof window === "undefined" ? "" : window.location.search,
  );
  const initialParams = new URLSearchParams(initialSearch);
  const requestedNodeId = initialParams.get("nodeId") || undefined;

  const [subjectId, setSubjectId] = useState(initialParams.get("subjectId") || "");
  const [branchId, setBranchId] = useState(initialParams.get("branchId") || "");
  const [items, setItems] = useState<ReviewCandidate[]>([]);
  const [note, setNote] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const branchOptions = useMemo(
    () => (subjectId ? getSIEStudentVisibleBranches(subjectId) : []),
    [subjectId],
  );
  const selection = (profile.data?.selection ?? {}) as Record<string, any>;
  const selectedTeacherId =
    selection.teacherChoices?.[subjectId] ??
    profile.data?.teacherSelections?.[subjectId] ??
    undefined;
  const selectedTeacherName = selectedTeacherId
    ? getSIETeacher(selectedTeacherId)?.nameAr ?? null
    : null;
  const currentSubjectName = getSIESubject(subjectId)?.nameAr ?? "";
  const currentBranch = branchOptions.find(branch => branch.branchId === branchId);

  const exactRequestedLesson = requestedNodeId
    ? getSIECheckpointProgressBranches(subjectId)
        .find(branch => branch.branchId === branchId)
        ?.choices.find(choice => choice.nodeId === requestedNodeId)
    : undefined;

  const exactLessonCategoryLabel =
    exactRequestedLesson && subjectId === "ENG1_G2_BAC"
      ? getEnglishCategoryBadgeLabel(getEnglishLessonCategory(exactRequestedLesson))
      : null;

  useEffect(() => {
    if (!subjects.length) {
      setSubjectId("");
      return;
    }
    if (!subjects.includes(subjectId)) setSubjectId(subjects[0]);
  }, [subjects, subjectId]);

  useEffect(() => {
    if (!branchOptions.length) {
      setBranchId("");
      return;
    }
    if (!branchOptions.some(branch => branch.branchId === branchId)) {
      setBranchId(branchOptions[0].branchId);
    }
  }, [branchOptions, branchId]);

  useEffect(() => {
    setItems([]);
    setNote("");
    setHasSearched(false);
  }, [subjectId, branchId]);

  const searchReviews = trpc.teachers.recommendReviews.useMutation({
    onSuccess: result => {
      setItems(result.items as ReviewCandidate[]);
      setNote(result.note);
      setHasSearched(true);
    },
    onError: error => {
      setNote(
        error.message ||
          "تعذّر الوصول إلى البحث الآن. يمكنك إعادة المحاولة دون التأثير على جدولك أو تقدمك.",
      );
      setHasSearched(true);
    },
  });

  const acceptReview = trpc.teachers.acceptAlternativeReview.useMutation({
    onSuccess: async (result, variables) => {
      setItems(current =>
        current.map(item =>
          item.externalId === variables.externalId
            ? { ...item, accepted: true, analysisStatus: "processing" }
            : item,
        ),
      );
      await Promise.all([
        utils.studentProfile.get.invalidate(),
        utils.ai.activity.invalidate(),
      ]);
      toast.success(result.message);
    },
    onError: error => toast.error(error.message || "تعذّر قبول مؤشر المراجعة."),
  });

  const declineReview = trpc.teachers.declineAlternativeReview.useMutation({
    onSuccess: async (_result, variables) => {
      setItems(current => current.filter(item => item.externalId !== variables.externalId));
      await utils.studentProfile.get.invalidate();
      toast.success("تم إخفاء هذا المقترح من قائمة المراجعة.");
    },
    onError: error => toast.error(error.message || "تعذّر إخفاء المقترح."),
  });

  const runSearch = () => {
    if (profile.isLoading || !subjectId || !branchId || searchReviews.isPending) return;
    setHasSearched(false);
    setNote("");
    searchReviews.mutate({
      subjectId,
      branchId,
      ...(exactRequestedLesson ? { nodeId: exactRequestedLesson.nodeId } : {}),
      teacherId: selectedTeacherId,
    });
  };

  const canSearch =
    !profile.isLoading &&
    !profile.isError &&
    profile.data?.educationSystem === "baccalaureate" &&
    Boolean(subjectId && branchId && currentBranch) &&
    !searchReviews.isPending;

  return (
    <DashboardLayout
      title="مؤشرات المراجعة وجدولة الفيديو"
      description="أداة توجيه لربط مهام المراجعة بمقاطع المدرسين الخارجية المطابقة للمنهج — دون استبدال مسار الدراسة أو اختراع محتوى تعليمي."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/planner"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] px-3 text-xs font-bold text-foreground hover:border-[var(--sf-gold)]"
          >
            خطة اليوم <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      }
    >
      <div className="min-w-0 space-y-5 pb-8">
        {/* Operational Scope Banner */}
        <GlassPanel accent="wine" intensity="strong" padding="lg" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-wine-border)] bg-[var(--sf-wine-subtle)] text-[var(--sf-gold)]">
                <Youtube className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1">
                <span className="eyebrow block">مؤشر مراجعة تشغيلي</span>
                <h1 className="text-base font-extrabold text-foreground sm:text-lg">
                  {exactRequestedLesson
                    ? `ابحث عن مؤشر مراجعة لدرس: ${
                        subjectId === "ENG1_G2_BAC"
                          ? exactRequestedLesson.title
                          : displayCurriculumTitle(exactRequestedLesson.title)
                      }`
                    : "ابحث عن مراجعة خارجية مرتبطة بمادتك وفرعك"}
                </h1>
                <p className="max-w-3xl text-xs leading-6 text-muted-foreground">
                  هذا القسم موجّه لجدولة المراجعة فقط: نبدأ بقناة مدرسك المختار ثم بدائل موثقة، ولا يُربط أي فيديو بالمنهج من العنوان وحده بل بتطابق الوصف أو تحليل المحتوى.
                </p>
              </div>
            </div>

            {exactRequestedLesson && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  openLessonDetail({
                    subjectId,
                    subjectName: currentSubjectName,
                    branchId,
                    branchName: currentBranch ? displayBranchTitle(currentBranch.branchTitle) : branchId,
                    nodeId: exactRequestedLesson.nodeId,
                    lessonTitle:
                      subjectId === "ENG1_G2_BAC"
                        ? exactRequestedLesson.title
                        : displayCurriculumTitle(exactRequestedLesson.title),
                    teacherId: selectedTeacherId ?? null,
                    teacherName: selectedTeacherName,
                  })
                }
                className="min-h-10 shrink-0 rounded-xl border-[var(--sf-gold-border)] text-xs font-bold"
              >
                <BookOpenCheck className="size-3.5 text-[var(--sf-gold)]" aria-hidden="true" />
                تحديث حالة الدرس
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1.5">
              <span className="text-xs font-bold text-foreground">المادة</span>
              <select
                data-testid="youtube-review-subject"
                value={subjectId}
                disabled={profile.isLoading || subjects.length === 0}
                onChange={event => {
                  setSubjectId(event.target.value);
                  setBranchId("");
                }}
                className="h-11 w-full min-w-0 rounded-xl border border-border bg-[var(--sf-bg-base)] px-3 text-sm text-foreground outline-none focus:border-[var(--sf-gold)] disabled:opacity-50"
              >
                {subjects.map(id => (
                  <option key={id} value={id}>
                    {getSIESubject(id)?.nameAr ?? id}
                  </option>
                ))}
              </select>
            </label>

            <label className="grid min-w-0 gap-1.5">
              <span className="text-xs font-bold text-foreground">الفرع</span>
              <select
                data-testid="youtube-review-branch"
                value={branchId}
                disabled={!branchOptions.length}
                onChange={event => setBranchId(event.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-border bg-[var(--sf-bg-base)] px-3 text-sm text-foreground outline-none focus:border-[var(--sf-gold)] disabled:opacity-50"
              >
                {branchOptions.map(branch => (
                  <option key={branch.branchId} value={branch.branchId}>
                    {displayBranchTitle(branch.branchTitle)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              data-testid="youtube-review-search"
              disabled={!canSearch}
              onClick={runSearch}
              className="sf-btn-gold min-h-11 w-full sm:w-auto"
            >
              {searchReviews.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  جارٍ البحث والتحقق
                </>
              ) : (
                <>
                  <Search className="size-4" aria-hidden="true" />
                  {exactRequestedLesson
                    ? "ابحث عن مراجعة لهذا الدرس"
                    : "ابحث عن مراجعات هذا الفرع"}
                </>
              )}
            </Button>

            {hasSearched && (
              <Button
                type="button"
                variant="outline"
                disabled={!canSearch}
                onClick={runSearch}
                className="min-h-11 w-full rounded-xl border-[var(--sf-gold-border)] sm:w-auto"
              >
                <RefreshCw className="size-4" aria-hidden="true" /> إعادة البحث
              </Button>
            )}

            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {currentSubjectName && <span>{currentSubjectName}</span>}
              {currentBranch && (
                <span>· {displayBranchTitle(currentBranch.branchTitle)}</span>
              )}
              {exactLessonCategoryLabel && (
                <span className="sf-gold-pill text-[11px]">{exactLessonCategoryLabel}</span>
              )}
            </div>
          </div>
        </GlassPanel>

        {/* Loading / Error / Guard States */}
        {profile.isLoading && (
          <SurfaceCard padding="md" className="text-sm text-muted-foreground" role="status">
            <Loader2 className="ml-2 inline size-4 animate-spin text-[var(--sf-gold)]" />
            جارٍ تحميل ملفك الدراسي...
          </SurfaceCard>
        )}

        {profile.isError && (
          <SurfaceCard
            padding="md"
            className="border-[var(--sf-state-danger-border)] bg-[var(--sf-state-danger-subtle)]/35 text-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>تعذّر تحميل ملفك الدراسي.</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl"
                onClick={() => void profile.refetch()}
              >
                إعادة تحميل الملف
              </Button>
            </div>
          </SurfaceCard>
        )}

        {!profile.isLoading &&
          !profile.isError &&
          profile.data?.educationSystem !== "baccalaureate" && (
            <EmptyStateCard
              compact
              title="مركز مؤشرات المراجعة مفعّل لمسار البكالوريا"
              description="عدّل مسارك الدراسي من الإعدادات إذا كنت تدرس ضمن البكالوريا المصرية."
            />
          )}

        {!profile.isLoading &&
          !profile.isError &&
          profile.data?.educationSystem === "baccalaureate" &&
          subjects.length === 0 && (
            <EmptyStateCard
              compact
              title="لا توجد مواد بكالوريا في ملفك بعد"
              description="أضف موادك من الإعدادات للبحث عن مراجعات مطابقة لفروعها."
            />
          )}

        {searchReviews.isPending && (
          <SurfaceCard
            padding="md"
            className="text-sm text-muted-foreground"
            role="status"
            aria-live="polite"
          >
            <Loader2 className="ml-2 inline size-4 animate-spin text-[var(--sf-gold)]" />
            نبحث عن مؤشرات مراجعة خارجية ونطابقها مع دروس هذا الفرع.
          </SurfaceCard>
        )}

        {hasSearched && !searchReviews.isPending && note && (
          <SurfaceCard
            variant="subtle"
            padding="sm"
            className="text-xs leading-6 text-foreground sm:text-sm"
            role="status"
            aria-live="polite"
          >
            {note}
          </SurfaceCard>
        )}

        {hasSearched && !searchReviews.isPending && items.length === 0 && (
          <EmptyStateCard
            compact
            title="لا توجد نتائج مؤكدة حاليًا"
            description="قد يكون البحث الخارجي متوقفًا أو لم يطابق أي فيديو دروس هذا الفرع بدقة. لن نعرض مقاطع غير متحققة على أنها مراجعة مطابقة."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canSearch}
                onClick={runSearch}
                className="rounded-xl"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" /> إعادة المحاولة
              </Button>
            }
          />
        )}

        {items.length > 0 && (
          <section className="space-y-3" aria-label="نتائج مؤشرات المراجعة">
            <SectionHeader
              eyebrow="النتائج المرتبطة بالفرع"
              title="مؤشرات المراجعة الخارجية"
              badge={
                <span className="sf-gold-pill num">
                  {items.length.toLocaleString("ar-EG")} نتيجة
                </span>
              }
            />

            <div className="space-y-3">
              {items.map(item => {
                const videoId = getYouTubeId(item.externalId);
                if (!videoId) return null;
                const videoUrl = "https://www.youtube.com/watch?v=" + videoId;
                const canAccept = !item.accepted && !item.isSelectedTeacher;
                const isVerified =
                  item.verificationState === "content_verified" ||
                  item.verificationState === "description_verified";

                return (
                  <SurfaceCard
                    key={item.externalId}
                    as="article"
                    padding="none"
                    className="overflow-hidden border-[var(--sf-border-default)]"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-[220px_minmax(0,1fr)]">
                      <div className="relative aspect-video w-full overflow-hidden bg-[var(--sf-bg-base)] sm:aspect-auto sm:min-h-[140px]">
                        <img
                          src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute right-2 bottom-2 rounded-md border border-white/20 bg-black/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                          YouTube
                        </span>
                      </div>

                      <div className="min-w-0 space-y-2.5 p-3.5 sm:p-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={
                              item.isSelectedTeacher
                                ? "sf-gold-pill text-[11px]"
                                : "sf-wine-badge text-[11px]"
                            }
                          >
                            {item.isSelectedTeacher ? "مدرسك المختار" : "مدرس بديل"}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {item.teacherName} · {item.teacherBrand}
                          </span>
                          <ConfirmationBadge
                            status={isVerified ? "confirmed" : "estimated"}
                            label={
                              item.verificationState === "content_verified"
                                ? "مطابق بتحليل المحتوى"
                                : item.verificationState === "description_verified"
                                  ? "مطابق من الوصف"
                                  : "تطابق غير مؤكد بعد"
                            }
                            size="sm"
                          />
                          {item.analysisStatus === "processing" && (
                            <StatusBadge status="running" label="جارٍ التحليل" size="sm" />
                          )}
                          {item.analysisStatus === "failed" && (
                            <StatusBadge status="failed" label="تعذر التحليل" size="sm" />
                          )}
                        </div>

                        <h2 className="break-words text-sm font-bold leading-6 text-foreground">
                          {item.title}
                        </h2>
                        <p className="text-[11px] text-muted-foreground">
                          القناة: {item.channelTitle}
                        </p>

                        {item.description && (
                          <p className="line-clamp-3 break-words text-xs leading-5 text-muted-foreground">
                            {item.description}
                          </p>
                        )}

                        {item.matchedTopics?.length ? (
                          <p className="break-words text-[11px] leading-5 text-[var(--sf-state-completed)]">
                            موضوعات طابقت المنهج: {item.matchedTopics.join("، ")}
                          </p>
                        ) : null}

                        <p className="break-words text-[11px] leading-5 text-muted-foreground">
                          {item.relevance}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <a
                            href={videoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] px-3 text-xs font-bold text-foreground transition-colors hover:border-[var(--sf-gold)]"
                          >
                            فتح الفيديو الخارجي
                            <ExternalLink className="size-3.5 text-[var(--sf-gold)]" />
                          </a>

                          {canAccept && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={acceptReview.isPending || declineReview.isPending}
                              onClick={() =>
                                acceptReview.mutate({
                                  subjectId,
                                  branchId,
                                  externalId: item.externalId,
                                })
                              }
                              className="sf-btn-gold min-h-10 text-xs"
                            >
                              حلّل الفيديو وطابقه مع المنهج
                            </Button>
                          )}

                          {canAccept && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={acceptReview.isPending || declineReview.isPending}
                              onClick={() =>
                                declineReview.mutate({ externalId: item.externalId })
                              }
                              className="min-h-10 rounded-xl text-xs text-muted-foreground"
                            >
                              إخفاء
                            </Button>
                          )}

                          {item.accepted && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sf-state-completed)]">
                              <Check className="size-3.5" aria-hidden="true" />
                              تم قبول مؤشر المراجعة
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}

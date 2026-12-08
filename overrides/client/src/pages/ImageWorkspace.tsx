import DashboardLayout from "@/components/DashboardLayout";
import QueryErrorNotice from "@/components/QueryErrorNotice";
import {
  EmptyStateCard,
  GlassPanel,
  MetricTile,
  RouteSkeleton,
  SectionHeader,
  StatusBadge,
  SurfaceCard,
  type StudyFlowStatus,
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { getSIECheckpointChoices, getSIESubject } from "@shared/sie-catalog";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

type ImageMode = "study_diagram" | "generate" | "edit" | "variation";
type AspectRatio = "1:1" | "16:9" | "4:3" | "9:16";
type AssetFilter = "all" | "study_diagram" | "reference_upload" | "generated_image";

const MODE_OPTIONS: Array<{
  id: ImageMode;
  label: string;
  subtitle: string;
  zeroCost: boolean;
}> = [
  {
    id: "study_diagram",
    label: "بطاقة / خريطة دراسية",
    subtitle: "توليد عربي RTL فوري (SVG) — صفر تكلفة",
    zeroCost: true,
  },
  {
    id: "generate",
    label: "توليد صورة خارجية",
    subtitle: "يتطلب مزوّد صور مهيأ",
    zeroCost: false,
  },
  {
    id: "edit",
    label: "تعديل صورة مرجعية",
    subtitle: "يتطلب مزوّد صور وصورة مرجعية",
    zeroCost: false,
  },
  {
    id: "variation",
    label: "تنويعات من مرجع",
    subtitle: "يتطلب مزوّد صور وصورة مرجعية",
    zeroCost: false,
  },
];

const ASPECT_OPTIONS: Array<{ value: AspectRatio; label: string }> = [
  { value: "1:1", label: "مربع 1:1" },
  { value: "16:9", label: "عريض 16:9" },
  { value: "4:3", label: "بطاقة 4:3" },
  { value: "9:16", label: "عمودي 9:16" },
];

const KIND_LABELS: Record<string, string> = {
  study_diagram: "بطاقة دراسية",
  reference_upload: "صورة مرجعية",
  generated_image: "صورة مولّدة",
};

function mapJobStatus(status: string): StudyFlowStatus {
  if (
    status === "completed" ||
    status === "running" ||
    status === "queued" ||
    status === "failed" ||
    status === "blocked_missing_credentials"
  ) {
    return status;
  }
  return "pending";
}

function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذّر قراءة ملف الصورة."));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.readAsDataURL(file);
  });
}

export default function ImageWorkspace() {
  const utils = trpc.useUtils();
  const providerStatus = trpc.imageWorkspace.providerStatus.useQuery();
  const assetsQuery = trpc.imageWorkspace.listAssets.useQuery();
  const jobsQuery = trpc.imageWorkspace.listJobs.useQuery();
  const profileQuery = trpc.studentProfile.get.useQuery();

  const [mode, setMode] = useState<ImageMode>("study_diagram");
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [subjectId, setSubjectId] = useState("");
  const [nodeId, setNodeId] = useState("");
  const [referenceAssetId, setReferenceAssetId] = useState<number | null>(null);
  const [assetFilter, setAssetFilter] = useState<AssetFilter>("all");

  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadingRef, setUploadingRef] = useState(false);

  const subjectIds = profileQuery.data?.subjectIds ?? [];
  const lessonChoices = useMemo(
    () => (subjectId ? getSIECheckpointChoices(subjectId) : []),
    [subjectId],
  );

  const assets = assetsQuery.data ?? [];
  const jobs = jobsQuery.data ?? [];
  const rasterStatus = providerStatus.data?.rasterGeneration;
  const rasterAvailable = Boolean(rasterStatus?.available);
  const isExternalMode = mode !== "study_diagram";

  const filteredAssets = useMemo(() => {
    if (assetFilter === "all") return assets;
    return assets.filter((asset) => asset.kind === assetFilter);
  }, [assets, assetFilter]);

  const referenceAssets = useMemo(
    () => assets.filter((asset) => asset.kind === "reference_upload" || asset.kind === "study_diagram"),
    [assets],
  );

  const createJob = trpc.imageWorkspace.createJob.useMutation({
    onSuccess: async (result) => {
      await Promise.all([
        utils.imageWorkspace.listAssets.invalidate(),
        utils.imageWorkspace.listJobs.invalidate(),
      ]);
      if (result.job.status === "blocked_missing_credentials") {
        toast.error(
          result.job.failureReason ||
            "المزوّد الخارجي للصور غير مهيأ. راجع API_KEYS_SETUP.md أو استخدم البطاقة الدراسية المجانية.",
        );
        return;
      }
      if (result.job.status === "failed") {
        toast.error(result.job.failureReason || "تعذّر إتمام توليد الصورة.");
        return;
      }
      toast.success(
        result.job.mode === "study_diagram"
          ? "تم إنشاء البطاقة الدراسية وحفظها في المعرض."
          : "تم إنشاء الصورة وحفظها في المعرض.",
      );
      setTitle("");
      setPrompt("");
      setNegativePrompt("");
    },
    onError: (error) => {
      toast.error(error.message || "تعذّر تنفيذ طلب الاستوديو.");
    },
  });

  const uploadReference = trpc.imageWorkspace.uploadReference.useMutation({
    onSuccess: async (asset) => {
      await utils.imageWorkspace.listAssets.invalidate();
      setReferenceAssetId(asset.id);
      setUploadTitle("");
      toast.success("تم رفع الصورة المرجعية بنجاح.");
    },
    onError: (error) => {
      toast.error(error.message || "تعذّر رفع الصورة المرجعية.");
    },
  });

  const deleteAsset = trpc.imageWorkspace.deleteAsset.useMutation({
    onSuccess: async (_res, vars) => {
      if (referenceAssetId === vars.assetId) {
        setReferenceAssetId(null);
      }
      await utils.imageWorkspace.listAssets.invalidate();
      toast.success("تم حذف المورد المرئي من المعرض.");
    },
    onError: (error) => {
      toast.error(error.message || "تعذّر حذف الصورة.");
    },
  });

  const handleReferenceFile = async (file?: File | null) => {
    if (!file || uploadingRef) return;
    const maxBytes = providerStatus.data?.maxUploadBytes ?? 8 * 1024 * 1024;
    if (file.size <= 0 || file.size > maxBytes) {
      toast.error("حجم الصورة يجب أن يكون أكبر من صفر وألا يتجاوز 8 ميغابايت.");
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const mimeMap: Record<string, "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml"> = {
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      webp: "image/webp",
      svg: "image/svg+xml",
    };
    const resolvedMime =
      (file.type in Object.fromEntries(Object.values(mimeMap).map((m) => [m, true]))
        ? (file.type as "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml")
        : mimeMap[ext]) ?? null;

    if (!resolvedMime) {
      toast.error("الصيغ المدعومة هي PNG و JPEG و WebP و SVG فقط.");
      return;
    }

    setUploadingRef(true);
    try {
      const contentBase64 = await readFileAsBase64(file);
      const cleanName = file.name.replace(/\.[^.]+$/, "").trim();
      await uploadReference.mutateAsync({
        title: uploadTitle.trim() || cleanName || "صورة مرجعية",
        fileName: file.name,
        mimeType: resolvedMime,
        contentBase64,
        subjectId: subjectId || null,
        nodeId: nodeId || null,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر قراءة الصورة المرفوعة.");
    } finally {
      setUploadingRef(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!prompt.trim()) {
      toast.error("اكتب وصفًا واضحًا للفكرة أو البطاقة الدراسية.");
      return;
    }
    if ((mode === "edit" || mode === "variation") && !referenceAssetId) {
      toast.error("اختر صورة مرجعية من المعرض أو ارفع صورة جديدة أولًا.");
      return;
    }
    createJob.mutate({
      mode,
      prompt: prompt.trim(),
      negativePrompt: negativePrompt.trim() || null,
      aspectRatio,
      referenceAssetId,
      subjectId: subjectId || null,
      nodeId: nodeId || null,
      title: title.trim() || null,
    });
  };

  const diagramCount = assets.filter((a) => a.kind === "study_diagram").length;
  const referenceCount = assets.filter((a) => a.kind === "reference_upload").length;

  return (
    <DashboardLayout
      title="استوديو البطاقات والصور"
      description="أنشئ بطاقات وخرائط مفاهيم عربية مجانية فورًا، وأرفق صورًا مرجعية لدروسك مع شفافية كاملة حول جاهزية مزوّد الصور الخارجي."
      action={
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void providerStatus.refetch();
            void assetsQuery.refetch();
            void jobsQuery.refetch();
          }}
          className="min-h-[44px] gap-2 rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-xs"
        >
          <RefreshCw
            className={cn(
              "size-4",
              (providerStatus.isFetching || assetsQuery.isFetching || jobsQuery.isFetching) && "animate-spin",
            )}
          />
          تحديث الاستوديو
        </Button>
      }
    >
      <div data-testid="image-workspace-page" dir="rtl" className="min-w-0 space-y-5 pb-8">
        {(providerStatus.isError || assetsQuery.isError || jobsQuery.isError) && (
          <QueryErrorNotice
            onRetry={() => {
              void providerStatus.refetch();
              void assetsQuery.refetch();
              void jobsQuery.refetch();
            }}
            label="تعذّر تحميل بيانات استوديو الصور."
          />
        )}

        {/* Provider Readiness Banner */}
        <GlassPanel accent="gold" padding="md" className="space-y-4">
          <SectionHeader
            eyebrow="جاهزية التوليد والتخزين"
            title="محرّكات الاستوديو المرئي"
            description="مولّد البطاقات الدراسية العربي يعمل محليًا فورًا بدون تكلفة، بينما أوضاع التوليد النقطي الخارجي تتطلب مفاتيح خدمة صريحة."
            badge={
              rasterAvailable ? (
                <StatusBadge status="ready" label="كل المزوّدات جاهزة" />
              ) : (
                <StatusBadge status="blocked_missing_credentials" label="التوليد الخارجي متوقف" />
              )
            }
          />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <SurfaceCard variant="subtle" padding="sm" className="space-y-2 border-[var(--sf-state-completed-border)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--sf-ink-primary)]">
                  {providerStatus.data?.studyDiagram.labelAr ?? "مولّد البطاقات والخرائط الدراسية (RTL SVG)"}
                </span>
                <StatusBadge status="ready" size="sm" label="جاهز · صفر تكلفة" />
              </div>
              <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                ينتج بطاقات مراجعة وخطوط مفاهيم عربية متجاوبة ومربوطة بفهرس دروسك مباشرة بدون استدعاء أي API خارجي.
              </p>
            </SurfaceCard>

            <SurfaceCard
              variant={rasterAvailable ? "subtle" : "wine"}
              padding="sm"
              className="space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--sf-ink-primary)]">
                  التوليد النقطي الخارجي (Generate / Edit / Variation)
                </span>
                <StatusBadge
                  status={rasterAvailable ? "ready" : "blocked_missing_credentials"}
                  size="sm"
                />
              </div>
              {rasterAvailable ? (
                <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                  مزوّد الصور الخارجي مفعّل وجاهز لاستقبال مهام التوليد والتعديل والتنويع.
                </p>
              ) : (
                <div className="space-y-1.5 text-xs leading-6 text-[var(--sf-ink-secondary)]">
                  <p>{rasterStatus?.blockedReason ?? "توليد الصور النقطية غير مفعّل حاليًا لعدم اكتمال بيانات الاعتماد."}</p>
                  {rasterStatus?.missingEnvVars?.length ? (
                    <p className="text-[11px] text-[var(--sf-ink-muted)]">
                      المتغيرات المطلوبة:{" "}
                      <span className="num font-medium text-[var(--sf-gold-bright)]">
                        {rasterStatus.missingEnvVars.join(" · ")}
                      </span>
                    </p>
                  ) : null}
                  <p className="text-[11px] font-semibold text-[var(--sf-gold-bright)]">
                    راجع ملف <code className="num">API_KEYS_SETUP.md</code> لإعداده، ولا نُظهر أي نتائج مزيفة عند غياب المفتاح.
                  </p>
                </div>
              )}
            </SurfaceCard>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <MetricTile
              label="البطاقات الدراسية"
              value={diagramCount}
              hint="مولّدة محليًا بصفر تكلفة"
              icon={<Sparkles className="size-4" />}
              tone="gold"
              loading={assetsQuery.isLoading}
            />
            <MetricTile
              label="الصور المرجعية"
              value={referenceCount}
              hint="مرفوعة في مساحتك"
              icon={<ImageIcon className="size-4" />}
              tone="default"
              loading={assetsQuery.isLoading}
            />
            <MetricTile
              label="سجل المهام"
              value={jobs.length}
              hint={`وضع التخزين: ${providerStatus.data?.storageMode === "cloud_s3" ? "S3 السحابي" : "تخزين محلي تطويري"}`}
              icon={<Layers className="size-4" />}
              tone="wine"
              loading={jobsQuery.isLoading}
            />
          </div>
        </GlassPanel>

        {/* Main Workspace Split */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.15fr_0.85fr]">
          {/* Generator Form */}
          <SurfaceCard variant="elevated" padding="lg" className="space-y-5">
            <SectionHeader
              eyebrow="الإنشاء والتصميم"
              title="مولّد البطاقات والصور الدراسية"
              description="اختر الوضع المناسب، وحدد المادة أو الدرس إن رغبت في ربط البطاقة بخريطة منهجك."
            />

            <div
              role="tablist"
              aria-label="أوضاع الاستوديو"
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {MODE_OPTIONS.map((opt) => {
                const active = mode === opt.id;
                const blocked = !opt.zeroCost && !rasterAvailable;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMode(opt.id)}
                    className={cn(
                      "flex min-h-[56px] min-w-0 flex-col items-start justify-center gap-1 rounded-xl border p-3 text-right transition",
                      active
                        ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)]"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] hover:border-[var(--sf-gold-border)]",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[var(--sf-ink-primary)]">
                        {opt.label}
                      </span>
                      {opt.zeroCost ? (
                        <span className="sf-gold-pill text-[10px]">صفر تكلفة</span>
                      ) : blocked ? (
                        <StatusBadge status="blocked_missing_credentials" size="sm" label="يتطلب مفتاح" />
                      ) : (
                        <StatusBadge status="ready" size="sm" label="خارجي" />
                      )}
                    </div>
                    <span className="text-[11px] text-[var(--sf-ink-secondary)]">{opt.subtitle}</span>
                  </button>
                );
              })}
            </div>

            {isExternalMode && !rasterAvailable && (
              <SurfaceCard variant="wine" padding="sm" className="space-y-2.5" role="alert">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--sf-ink-primary)]">
                    <ShieldAlert className="size-4 text-[var(--sf-state-danger)]" />
                    <span>الوضع الخارجي متوقف لغياب بيانات الاعتماد</span>
                  </div>
                  <StatusBadge status="blocked_missing_credentials" size="sm" />
                </div>
                <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                  {rasterStatus?.blockedReason ??
                    "يتطلب هذا الوضع تهيئة BUILT_IN_FORGE_API_URL و BUILT_IN_FORGE_API_KEY و STUDYFLOW_ALLOW_IMAGE_GENERATION=true. راجع API_KEYS_SETUP.md."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setMode("study_diagram")}
                    className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] bg-[var(--sf-bg-elevated)] text-xs font-bold text-[var(--sf-gold-bright)]"
                  >
                    <Sparkles className="size-4" />
                    استخدم مولّد البطاقات المجاني (study_diagram)
                  </Button>
                </div>
              </SurfaceCard>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="iw-title" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                    عنوان البطاقة / التصميم (اختياري)
                  </label>
                  <Input
                    id="iw-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: خريطة مراجعة التفاضل"
                    maxLength={180}
                    className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="iw-aspect" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                    الأبعاد (Aspect Ratio)
                  </label>
                  <select
                    id="iw-aspect"
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-sm text-[var(--sf-ink-primary)]"
                  >
                    {ASPECT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {subjectIds.length > 0 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="iw-subject" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      ربط بمادة دراسية (اختياري)
                    </label>
                    <select
                      id="iw-subject"
                      value={subjectId}
                      onChange={(e) => {
                        setSubjectId(e.target.value);
                        setNodeId("");
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-sm text-[var(--sf-ink-primary)]"
                    >
                      <option value="">دراسة عامة (بدون ربط)</option>
                      {subjectIds.map((id) => (
                        <option key={id} value={id}>
                          {getSIESubject(id)?.nameAr ?? id}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="iw-node" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      الدرس المستهدف (اختياري)
                    </label>
                    <select
                      id="iw-node"
                      value={nodeId}
                      onChange={(e) => setNodeId(e.target.value)}
                      disabled={!subjectId || lessonChoices.length === 0}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-sm text-[var(--sf-ink-primary)] disabled:opacity-50"
                    >
                      <option value="">كل فروع المادة</option>
                      {lessonChoices.map((choice) => (
                        <option key={choice.nodeId} value={choice.nodeId}>
                          {choice.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="iw-prompt" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                  المحتوى أو الوصف المطلوب <span className="text-[var(--sf-gold)]">*</span>
                </label>
                <Textarea
                  id="iw-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="اكتب النقاط أو المفاهيم مفصولة بفاصلة أو سطر جديد (مثال: تعريف النهايات، قوانين الاشتقاق، أخطاء شائعة، ملخص القواعد)..."
                  maxLength={4000}
                  required
                  className="min-h-[112px] rounded-xl bg-[var(--sf-bg-base)] leading-7"
                />
              </div>

              {isExternalMode && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="iw-negative" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      استثناءات الوصف (Negative Prompt)
                    </label>
                    <Input
                      id="iw-negative"
                      value={negativePrompt}
                      onChange={(e) => setNegativePrompt(e.target.value)}
                      placeholder="ما لا تريد ظهوره في الصورة..."
                      maxLength={1000}
                      className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="iw-ref" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                      صورة مرجعية (للتعديل / التنويع)
                    </label>
                    <select
                      id="iw-ref"
                      value={referenceAssetId ?? ""}
                      onChange={(e) => setReferenceAssetId(e.target.value ? Number(e.target.value) : null)}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] px-3 text-sm text-[var(--sf-ink-primary)]"
                    >
                      <option value="">بدون صورة مرجعية</option>
                      {referenceAssets.map((asset) => (
                        <option key={asset.id} value={asset.id}>
                          #{asset.id} — {asset.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Button
                  type="submit"
                  disabled={createJob.isPending || !prompt.trim()}
                  className={cn(
                    "min-h-[44px] rounded-xl px-5 font-bold",
                    mode === "study_diagram" ? "sf-btn-gold" : "sf-btn-wine",
                  )}
                >
                  {createJob.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      جارٍ التنفيذ…
                    </>
                  ) : mode === "study_diagram" ? (
                    <>
                      <Wand2 className="size-4" />
                      توليد البطاقة الدراسية الآن
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-4" />
                      إرسال مهمة التوليد
                    </>
                  )}
                </Button>
                <span className="text-xs text-[var(--sf-ink-muted)]">
                  {mode === "study_diagram"
                    ? "يُحفظ كملف SVG تفاعلي قابل للعرض والتحميل فورًا."
                    : "تُسجَّل حالة المهمة في سجل التنفيذ أدناه بشفافية."}
                </span>
              </div>
            </form>
          </SurfaceCard>

          {/* Reference Image Upload */}
          <SurfaceCard variant="default" padding="lg" className="space-y-4">
            <SectionHeader
              eyebrow="مكتبة المراجع"
              title="رفع صورة مرجعية"
              description="ارفع صورة من ملخصاتك أو سبورتك (PNG, JPEG, WebP, SVG حتى 8 MB) لاستخدامها في البطاقات أو التعديلات."
            />

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="iw-upload-title" className="block text-xs font-semibold text-[var(--sf-ink-secondary)]">
                  اسم المرجع (اختياري)
                </label>
                <Input
                  id="iw-upload-title"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="مثال: مخطط السبورة - حصة الفيزياء"
                  maxLength={180}
                  className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
                />
              </div>

              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
                  <Upload className="size-5" />
                </span>
                <p className="text-xs leading-6 text-[var(--sf-ink-secondary)]">
                  اختر ملف صورة لقراءته بأمان وإضافته لمعرض الاستوديو الخاص بك.
                </p>
                <label
                  htmlFor="iw-reference-file"
                  className={cn(
                    "sf-btn-gold inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-bold",
                    uploadingRef && "pointer-events-none opacity-60",
                  )}
                >
                  {uploadingRef ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      جارٍ الرفع…
                    </>
                  ) : (
                    <>
                      <Upload className="size-4" />
                      اختيار صورة مرجعية
                    </>
                  )}
                </label>
                <input
                  id="iw-reference-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
                  className="sr-only"
                  disabled={uploadingRef}
                  onChange={(e) => {
                    void handleReferenceFile(e.target.files?.[0]);
                    e.currentTarget.value = "";
                  }}
                />
              </div>

              {referenceAssetId && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] px-3 py-2 text-xs">
                  <span className="font-semibold text-[var(--sf-gold-bright)]">
                    المرجع المختار للمهمة: #{referenceAssetId}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setReferenceAssetId(null)}
                    className="min-h-[36px] text-xs"
                  >
                    إلغاء الاختيار
                  </Button>
                </div>
              )}
            </div>
          </SurfaceCard>
        </div>

        {/* Assets Gallery */}
        <SurfaceCard variant="default" padding="lg" className="space-y-4">
          <SectionHeader
            eyebrow="المعرض الشخصي"
            title="البطاقات والصور المحفوظة"
            description="تُعرض جميع البطاقات الدراسية والمراجع المرفوعة من مسار التحقق الآمن."
            action={
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="تصفية المعرض">
                {(
                  [
                    ["all", `الكل (${assets.length})`],
                    ["study_diagram", "البطاقات الدراسية"],
                    ["reference_upload", "المراجع"],
                    ["generated_image", "الصور المولّدة"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={assetFilter === key}
                    onClick={() => setAssetFilter(key)}
                    className={cn(
                      "min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition",
                      assetFilter === key
                        ? "border-[var(--sf-gold)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]"
                        : "border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)]",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            }
          />

          {assetsQuery.isLoading ? (
            <RouteSkeleton variant="cards" cards={3} />
          ) : filteredAssets.length === 0 ? (
            <EmptyStateCard
              tone="gold"
              icon={<ImageIcon className="size-5" />}
              title="المعرض فارغ حاليًا"
              description="ابدأ بتوليد بطاقة مراجعة عربية مجانية أو ارفع صورة مرجعية من ملخصاتك."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredAssets.map((asset) => {
                const contentSrc = `/api/image-workspace/assets/${asset.id}/content`;
                const isSelectedRef = referenceAssetId === asset.id;
                return (
                  <article
                    key={asset.id}
                    className={cn(
                      "flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-[var(--sf-bg-base)] transition",
                      isSelectedRef
                        ? "border-[var(--sf-gold)] ring-1 ring-[var(--sf-gold)]"
                        : "border-[var(--sf-border-default)] hover:border-[var(--sf-gold-border)]",
                    )}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[var(--sf-border-subtle)] bg-[#0B0B0D]">
                      <img
                        src={contentSrc}
                        alt={asset.title}
                        loading="lazy"
                        className="h-full w-full object-contain"
                      />
                      <span className="sf-gold-pill absolute top-2.5 right-2.5 text-[10px]">
                        {KIND_LABELS[asset.kind] ?? asset.kind}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <div className="min-w-0 space-y-1">
                        <h3 className="truncate text-sm font-bold text-[var(--sf-ink-primary)]">
                          {asset.title}
                        </h3>
                        <p className="text-[11px] text-[var(--sf-ink-muted)]">
                          {asset.subjectId ? (getSIESubject(asset.subjectId)?.nameAr ?? asset.subjectId) : "عام"} ·{" "}
                          <span className="num">
                            {Math.max(1, Math.round(asset.sizeBytes / 1024))} KB
                          </span>
                          {asset.width && asset.height ? (
                            <span className="num"> · {asset.width}×{asset.height}</span>
                          ) : null}
                        </p>
                        {asset.prompt && (
                          <p className="line-clamp-2 text-xs leading-5 text-[var(--sf-ink-secondary)]">
                            {asset.prompt}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setReferenceAssetId(asset.id);
                            toast.success(`تم تحديد «${asset.title}» كصورة مرجعية.`);
                          }}
                          className="min-h-[44px] flex-1 rounded-xl border-[var(--sf-border-default)] text-xs"
                        >
                          {isSelectedRef ? (
                            <>
                              <CheckCircle2 className="size-3.5 text-[var(--sf-state-completed)]" />
                              مرجع نشط
                            </>
                          ) : (
                            "استخدام كمرجع"
                          )}
                        </Button>

                        <a
                          href={contentSrc}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`فتح ${asset.title}`}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-elevated)] text-[var(--sf-ink-secondary)] hover:border-[var(--sf-gold-border)] hover:text-[var(--sf-gold-bright)]"
                        >
                          <ExternalLink className="size-4" />
                        </a>

                        <Button
                          type="button"
                          variant="ghost"
                          disabled={deleteAsset.isPending}
                          onClick={() => {
                            if (window.confirm(`حذف «${asset.title}» من المعرض؟`)) {
                              deleteAsset.mutate({ assetId: asset.id });
                            }
                          }}
                          aria-label={`حذف ${asset.title}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        {/* Job History / Queue */}
        <SurfaceCard variant="default" padding="lg" className="space-y-4">
          <SectionHeader
            eyebrow="سجل المهام"
            title="طابور وسجل التوليد"
            description="يعرض الحالة الفعلية لكل مهمة توليد أو حظر بسبب غياب الاعتماد."
          />

          {jobsQuery.isLoading ? (
            <RouteSkeleton variant="list" cards={3} />
          ) : jobs.length === 0 ? (
            <EmptyStateCard
              compact
              icon={<Layers className="size-5" />}
              title="لم تُسجَّل مهام توليد بعد"
              description="عند إنشاء بطاقة دراسية أو إرسال طلب توليد سيظهر هنا بحالته الكاملة."
            />
          ) : (
            <div className="space-y-2.5">
              {jobs.map((job) => (
                <article
                  key={job.id}
                  className="flex flex-col gap-2 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={mapJobStatus(job.status)} size="sm" />
                      <span className="sf-gold-pill text-[10px]">
                        {MODE_OPTIONS.find((m) => m.id === job.mode)?.label ?? job.mode}
                      </span>
                      <span className="num text-[11px] text-[var(--sf-ink-muted)]">
                        {job.providerId} · {job.aspectRatio}
                      </span>
                    </div>
                    <p className="break-words text-sm font-semibold text-[var(--sf-ink-primary)]">
                      {job.prompt}
                    </p>
                    {job.failureReason && (
                      <p className="flex items-start gap-1.5 text-xs leading-5 text-[var(--sf-state-danger)]">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                        <span>{job.failureReason}</span>
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-xs text-[var(--sf-ink-muted)] sm:text-left">
                    <div className="num font-semibold text-[var(--sf-ink-secondary)]">
                      {job.progressPct}%
                    </div>
                    <div>{formatDateTime(job.createdAt)}</div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>
    </DashboardLayout>
  );
}

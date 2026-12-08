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
} from "@/components/design-system";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  BookOpenText,
  ChevronLeft,
  FilePlus2,
  FileText,
  Layers3,
  Paperclip,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useLocation, useRoute } from "wouter";

const COVER_ACCENTS: Record<
  string,
  { border: string; badge: string; gradient: string; label: string }
> = {
  amber: {
    border: "border-[var(--sf-gold-border)]",
    badge: "bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)] border-[var(--sf-gold-border)]",
    gradient: "from-[#272014] via-[#17171D] to-[#111115]",
    label: "ذهبي",
  },
  red: {
    border: "border-[var(--sf-wine-border)]",
    badge: "bg-[var(--sf-wine-subtle)] text-[var(--sf-ink-primary)] border-[var(--sf-wine-border)]",
    gradient: "from-[#35131B] via-[#1B1317] to-[#111115]",
    label: "خمري",
  },
  emerald: {
    border: "border-[var(--sf-state-completed-border)]",
    badge: "bg-[var(--sf-state-completed-subtle)] text-[var(--sf-state-completed)] border-[var(--sf-state-completed-border)]",
    gradient: "from-[#12261F] via-[#151A1D] to-[#111115]",
    label: "زمردي",
  },
  charcoal: {
    border: "border-[var(--sf-border-default)]",
    badge: "bg-[var(--sf-bg-surface)] text-[var(--sf-ink-secondary)] border-[var(--sf-border-default)]",
    gradient: "from-[#202028] via-[#17171D] to-[#0B0B0D]",
    label: "فحمي",
  },
  violet: {
    border: "border-[var(--sf-wine-border)]",
    badge: "bg-[var(--sf-wine-subtle)] text-[var(--sf-ink-primary)] border-[var(--sf-wine-border)]",
    gradient: "from-[#2B141D] via-[#17171D] to-[#111115]",
    label: "داكن",
  },
  sky: {
    border: "border-[var(--sf-gold-border)]",
    badge: "bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)] border-[var(--sf-gold-border)]",
    gradient: "from-[#1B1D24] via-[#15161C] to-[#111115]",
    label: "رمادي",
  },
};

function getCoverStyle(color: string | null | undefined) {
  return COVER_ACCENTS[color || "amber"] ?? COVER_ACCENTS.charcoal;
}

export default function Books() {
  const [, params] = useRoute("/books/:id");
  const bookId = params?.id ? Number(params.id) : null;
  return bookId ? <BookDetail bookId={bookId} /> : <BookLibrary />;
}

function BookLibrary() {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const [formOpen, setFormOpen] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [dropActive, setDropActive] = useState(false);

  const booksQuery = trpc.books.list.useQuery();
  const studentProfile = trpc.studentProfile.get.useQuery();

  const createBook = trpc.books.create.useMutation({
    onSuccess: () => {
      void utils.books.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setFormOpen(false);
      toast.success("أُضيف الكتاب إلى مكتبتك.");
    },
    onError: (error) => toast.error(error.message),
  });
  const uploadAttachment = trpc.books.uploadAttachment.useMutation();
  const deleteBookRecord = trpc.books.delete.useMutation();

  const handleQuickUpload = async (file?: File | null) => {
    if (!file || uploadingFile) return;
    if (file.size <= 0 || file.size > 8 * 1024 * 1024) {
      toast.error("حجم الملف يجب أن يكون أكبر من صفر وألا يتجاوز 8 ميغابايت.");
      return;
    }
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const mimeByExtension: Record<string, string> = {
      pdf: "application/pdf",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      txt: "text/plain",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };
    const mimeType = file.type || mimeByExtension[extension];
    if (!mimeType || !Object.values(mimeByExtension).includes(mimeType)) {
      toast.error("الملف غير مدعوم. استخدم PDF أو DOCX أو TXT أو JPG أو PNG أو WEBP.");
      return;
    }

    let createdBookId: number | undefined;
    setUploadingFile(true);
    try {
      const cleanTitle = file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180);
      const title = cleanTitle || "كتاب جديد";
      const subjects = studentProfile.data?.subjects ?? [];
      const normalizeText = (value: string) =>
        value
          .toLocaleLowerCase("ar")
          .replace(/ال/g, "")
          .replace(/[^\u0600-\u06FFa-z0-9]+/gi, " ")
          .trim();
      const fileTerms = new Set(
        normalizeText(title)
          .split(/\s+/)
          .filter((term) => term.length > 2),
      );
      const matchedSubject = subjects.find((subjectName) =>
        normalizeText(subjectName)
          .split(/\s+/)
          .some((term) => term.length > 2 && fileTerms.has(term)),
      );
      const subject = matchedSubject || subjects[0] || "دراسة عامة";

      createdBookId = await createBook.mutateAsync({
        title,
        author: null,
        subject,
        totalPages: 0,
        coverColor: "amber",
      });

      const bytes = new Uint8Array(await file.arrayBuffer());
      let raw = "";
      const chunkSize = 0x8000;
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        raw += String.fromCharCode(
          ...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)),
        );
      }
      await uploadAttachment.mutateAsync({
        bookId: createdBookId,
        chapterId: null,
        fileName: file.name,
        mimeType,
        contentBase64: btoa(raw),
      });
      await Promise.all([
        utils.books.list.invalidate(),
        utils.dashboard.summary.invalidate(),
      ]);
      toast.success("تم استيراد الكتاب وإضافته للمكتبة.");
      setLocation(`/books/${createdBookId}`);
    } catch (error) {
      if (createdBookId) {
        try {
          await deleteBookRecord.mutateAsync({ id: createdBookId });
        } catch {
          /* Keep the original upload error visible. */
        }
      }
      toast.error(
        error instanceof Error
          ? error.message
          : "تعذّر استيراد الكتاب. تحقق من إعداد التخزين وحاول مرة أخرى.",
      );
    } finally {
      setUploadingFile(false);
      setDropActive(false);
    }
  };

  const books = booksQuery.data ?? [];
  const avgProgress = books.length
    ? Math.round(
        books.reduce((total, book) => total + (Number(book.progress) || 0), 0) /
          books.length,
      )
    : 0;
  const completedBooks = books.filter((b) => b.status === "completed").length;

  return (
    <DashboardLayout
      title="المكتبة"
      description="اجمع كتبك ومذكراتك في مكان واحد، ثم قسّم كل كتاب إلى فصول صغيرة وأرفق ملفاته لتبقى رحلة القراءة واضحة."
      action={
        <Button
          type="button"
          onClick={() => setFormOpen(true)}
          className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs font-bold"
        >
          <Plus className="size-4" />
          إضافة كتاب يدويًا
        </Button>
      }
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-8">
        {booksQuery.isError && (
          <QueryErrorNotice
            onRetry={() => void booksQuery.refetch()}
            label="تعذّر تحميل مكتبتك."
          />
        )}

        {formOpen && (
          <BookForm
            onClose={() => setFormOpen(false)}
            loading={createBook.isPending}
            onSubmit={(data) => createBook.mutate(data)}
          />
        )}

        {/* Quick File Import Dropzone */}
        <GlassPanel
          intensity="strong"
          accent="gold"
          padding="lg"
          onDragOver={(event) => {
            event.preventDefault();
            setDropActive(true);
          }}
          onDragLeave={() => setDropActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDropActive(false);
            void handleQuickUpload(event.dataTransfer.files?.[0]);
          }}
          className={cn(
            "flex flex-col items-center justify-center gap-3 border-dashed text-center transition",
            dropActive
              ? "border-[var(--sf-gold-bright)] bg-[var(--sf-gold-subtle)]"
              : "border-[var(--sf-gold-border)]",
          )}
        >
          <span className="flex size-12 items-center justify-center rounded-2xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
            <Upload className="size-5" />
          </span>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[var(--sf-ink-primary)]">
              استيراد كتاب مباشرة من ملف
            </h2>
            <p className="max-w-xl text-xs leading-6 text-[var(--sf-ink-secondary)] sm:text-sm">
              اسحب الملف هنا أو اختره من جهازك؛ سننشئ بطاقة الكتاب تلقائيًا ونربطها بأقرب مادة في ملفك الدراسي.
            </p>
          </div>
          <label
            htmlFor="studyflow-book-import"
            className={cn(
              "sf-btn-gold inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-5 text-xs font-bold",
              uploadingFile && "pointer-events-none opacity-60",
            )}
          >
            {uploadingFile ? (
              <>
                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                جارٍ استيراد الكتاب…
              </>
            ) : (
              <>
                <Upload className="size-4" />
                اختر ملف الكتاب
              </>
            )}
          </label>
          <input
            id="studyflow-book-import"
            type="file"
            accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploadingFile}
            onChange={(event) => {
              void handleQuickUpload(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
          />
          <p className="num text-[11px] text-[var(--sf-ink-muted)]">
            PDF · DOCX · TXT · JPG / PNG / WEBP · Max 8 MB
          </p>
        </GlassPanel>

        {/* Library Metrics */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="إحصاءات المكتبة">
          <MetricTile
            label="الكتب والمذكرات"
            value={books.length}
            hint="في مكتبتك الحالية"
            icon={<BookOpenText className="size-4" />}
            tone="gold"
            loading={booksQuery.isLoading}
          />
          <MetricTile
            label="متوسط التقدم"
            value={`${avgProgress}%`}
            hint="محسوب من الصفحات المنجزة"
            icon={<Layers3 className="size-4" />}
            tone="wine"
            loading={booksQuery.isLoading}
          />
          <MetricTile
            label="كتب مكتملة"
            value={completedBooks}
            hint="أُنجزت صفحاتها بالكامل"
            icon={<FileText className="size-4" />}
            tone="completed"
            loading={booksQuery.isLoading}
          />
        </section>

        {/* Books Grid */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {booksQuery.isLoading ? (
            <div className="col-span-full">
              <RouteSkeleton variant="cards" cards={3} />
            </div>
          ) : books.length ? (
            books.map((book) => {
              const style = getCoverStyle(book.coverColor);
              const badgeStatus =
                book.status === "completed"
                  ? "completed"
                  : book.status === "reading"
                    ? "in_progress"
                    : "queued";
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => setLocation(`/books/${book.id}`)}
                  className={cn(
                    "sf-card sf-card-interactive pressable group flex min-w-0 flex-col overflow-hidden text-right",
                    style.border,
                  )}
                >
                  <div
                    className={cn(
                      "relative flex h-28 items-end justify-between overflow-hidden border-b border-[var(--sf-border-subtle)] bg-gradient-to-br p-4",
                      style.gradient,
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex size-11 items-center justify-center rounded-xl border",
                        style.badge,
                      )}
                    >
                      <BookOpenText className="size-5" />
                    </span>
                    <StatusBadge
                      status={badgeStatus}
                      size="sm"
                      label={
                        book.status === "completed"
                          ? "مكتمل"
                          : book.status === "reading"
                            ? "قيد القراءة"
                            : "في الانتظار"
                      }
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-bold text-[var(--sf-ink-primary)]">
                          {book.title}
                        </h2>
                        <p className="mt-1 truncate text-xs text-[var(--sf-ink-secondary)]">
                          {book.author || "بلا مؤلف"} · {book.subject}
                        </p>
                      </div>
                      <span className="num shrink-0 text-base font-bold text-[var(--sf-gold-bright)]">
                        {book.progress}%
                      </span>
                    </div>

                    <div className="space-y-3">
                      <Progress
                        value={book.progress}
                        className="h-2 bg-[var(--sf-bg-base)]"
                      />
                      <div className="flex items-center justify-between text-xs text-[var(--sf-ink-muted)]">
                        <span className="num">{book.chapterCount} فصول</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--sf-gold-bright)]">
                          فتح الكتاب
                          <ChevronLeft className="size-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="col-span-full">
              <EmptyStateCard
                tone="gold"
                icon={<BookOpenText className="size-5" />}
                title="ابدأ مكتبتك الدراسية"
                description="ارفع ملف الكتاب مباشرة من الأعلى أو أضف كتابًا يدويًا لتقسيمه إلى فصول ومتابعة تقدمك."
                action={
                  <Button
                    type="button"
                    onClick={() => setFormOpen(true)}
                    className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs font-bold"
                  >
                    <Plus className="size-4" />
                    أضف أول كتاب
                  </Button>
                }
              />
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}

function BookDetail({ bookId }: { bookId: number }) {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const [chapterForm, setChapterForm] = useState(false);
  const [bookEditOpen, setBookEditOpen] = useState(false);
  const [chapterEditId, setChapterEditId] = useState<number | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string>("book");

  const detail = trpc.books.detail.useQuery({ id: bookId });

  const addChapter = trpc.books.addChapter.useMutation({
    onSuccess: () => {
      void utils.books.detail.invalidate({ id: bookId });
      void utils.books.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setChapterForm(false);
      toast.success("تمت إضافة الفصل.");
    },
    onError: (error) => toast.error(error.message),
  });
  const updateProgress = trpc.books.updateChapterProgress.useMutation({
    onSuccess: () => {
      void utils.books.detail.invalidate({ id: bookId });
      void utils.books.list.invalidate();
      void utils.dashboard.summary.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const updateBook = trpc.books.update.useMutation({
    onSuccess: () => {
      void utils.books.detail.invalidate({ id: bookId });
      void utils.books.list.invalidate();
      void utils.dashboard.summary.invalidate();
      setBookEditOpen(false);
      toast.success("تم حفظ تعديلات الكتاب.");
    },
    onError: (error) => toast.error(error.message),
  });
  const deleteBook = trpc.books.delete.useMutation({
    onSuccess: () => {
      void utils.books.list.invalidate();
      void utils.dashboard.summary.invalidate();
      toast.success("حُذف الكتاب من المكتبة.");
      setLocation("/books");
    },
    onError: (error) => toast.error(error.message),
  });
  const updateChapter = trpc.books.updateChapter.useMutation({
    onSuccess: () => {
      void utils.books.detail.invalidate({ id: bookId });
      void utils.books.list.invalidate();
      setChapterEditId(null);
      toast.success("تم حفظ الفصل.");
    },
    onError: (error) => toast.error(error.message),
  });
  const deleteChapter = trpc.books.deleteChapter.useMutation({
    onSuccess: () => {
      void utils.books.detail.invalidate({ id: bookId });
      void utils.books.list.invalidate();
      toast.success("حُذف الفصل.");
    },
    onError: (error) => toast.error(error.message),
  });
  const uploadAttachment = trpc.books.uploadAttachment.useMutation({
    onSuccess: () => {
      void utils.books.detail.invalidate({ id: bookId });
      toast.success("تم رفع المرفق.");
    },
    onError: (error) => toast.error(error.message),
  });
  const deleteAttachment = trpc.books.deleteAttachment.useMutation({
    onSuccess: () => {
      void utils.books.detail.invalidate({ id: bookId });
      toast.success("حُذف المرفق.");
    },
    onError: (error) => toast.error(error.message),
  });

  const book = detail.data;

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    const maxSize = 8 * 1024 * 1024;
    if (file.size <= 0 || file.size > maxSize) {
      toast.error("حجم المرفق يجب أن يكون أكبر من صفر وألا يتجاوز 8 ميغابايت.");
      return;
    }
    const extension = file.name.split(".").pop()?.toLowerCase();
    const mimeByExtension: Record<string, string> = {
      pdf: "application/pdf",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      txt: "text/plain",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };
    const mimeType = file.type || mimeByExtension[extension || ""];
    if (!mimeType || !Object.values(mimeByExtension).includes(mimeType)) {
      toast.error("نوع الملف غير مدعوم. استخدم PDF أو DOCX أو TXT أو صورة JPG/PNG/WEBP.");
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let raw = "";
      const chunkSize = 0x8000;
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        raw += String.fromCharCode(
          ...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)),
        );
      }
      uploadAttachment.mutate({
        bookId,
        chapterId: selectedChapterId === "book" ? null : Number(selectedChapterId),
        fileName: file.name,
        mimeType,
        contentBase64: btoa(raw),
      });
    } catch {
      toast.error("تعذّر قراءة الملف. جرّب ملفًا آخر.");
    }
  };

  return (
    <DashboardLayout
      title={book?.title || "تفاصيل الكتاب"}
      description="قسّم الكتاب إلى فصول، ودوّن ملاحظاتك وأرفق ملفات المراجعة في مساحة واحدة."
      action={
        <div className="flex flex-wrap gap-2">
          {book && (
            <Button
              type="button"
              onClick={() => setBookEditOpen(true)}
              variant="outline"
              className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] text-xs"
            >
              <Pencil className="size-4" />
              تعديل
            </Button>
          )}
          <Button
            type="button"
            onClick={() => setLocation("/books")}
            variant="outline"
            className="min-h-[44px] rounded-xl text-xs"
          >
            <ArrowRight className="size-4" />
            المكتبة
          </Button>
        </div>
      }
    >
      <div dir="rtl" className="min-w-0 space-y-5 pb-8">
        {detail.isError && (
          <QueryErrorNotice
            onRetry={() => void detail.refetch()}
            label="تعذّر تحميل تفاصيل الكتاب."
          />
        )}

        {detail.isLoading ? (
          <RouteSkeleton variant="page" cards={3} />
        ) : !book ? (
          <EmptyStateCard
            tone="warning"
            icon={<BookOpenText className="size-5" />}
            title="لم نعثر على هذا الكتاب"
            description="ربما تم حذفه أو أن الرابط غير صحيح."
            action={
              <Button
                type="button"
                onClick={() => setLocation("/books")}
                className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs font-bold"
              >
                العودة إلى المكتبة
              </Button>
            }
          />
        ) : (
          <>
            {/* Book Hero */}
            <GlassPanel intensity="strong" accent="gold" padding="lg">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex min-w-0 items-start gap-4">
                  <span
                    className={cn(
                      "flex h-20 w-14 shrink-0 items-center justify-center rounded-2xl border bg-gradient-to-br",
                      getCoverStyle(book.coverColor).gradient,
                      getCoverStyle(book.coverColor).border,
                    )}
                  >
                    <BookOpenText className="size-6 text-[var(--sf-gold-bright)]" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold text-[var(--sf-gold)]">
                      {book.subject}
                      {book.author ? ` · ${book.author}` : ""}
                    </p>
                    <h2 className="truncate text-xl font-extrabold text-[var(--sf-ink-primary)] sm:text-2xl">
                      {book.title}
                    </h2>
                    <p className="text-xs text-[var(--sf-ink-secondary)]">
                      <span className="num">{book.chapters.length}</span> فصول ·{" "}
                      <span className="num">{book.progress}%</span> من رحلة القراءة
                    </p>
                  </div>
                </div>

                <div className="w-full sm:max-w-xs space-y-2">
                  <div className="flex justify-between text-xs text-[var(--sf-ink-secondary)]">
                    <span>تقدم الكتاب</span>
                    <span className="num font-bold text-[var(--sf-gold-bright)]">
                      {book.progress}%
                    </span>
                  </div>
                  <Progress value={book.progress} className="h-2.5 bg-[var(--sf-bg-base)]" />
                </div>
              </div>
            </GlassPanel>

            {bookEditOpen && (
              <BookEditForm
                book={book}
                onClose={() => setBookEditOpen(false)}
                loading={updateBook.isPending}
                onSubmit={(data) => updateBook.mutate({ id: book.id, ...data })}
                onDelete={() => {
                  if (window.confirm("هل تريد حذف الكتاب بكل فصوله ومرفقاته؟")) {
                    deleteBook.mutate({ id: book.id });
                  }
                }}
              />
            )}

            {chapterForm && (
              <ChapterForm
                onClose={() => setChapterForm(false)}
                loading={addChapter.isPending}
                onSubmit={(data) => addChapter.mutate({ bookId, ...data })}
              />
            )}

            {/* Book Notes */}
            <SurfaceCard variant="default" padding="lg" className="space-y-3">
              <SectionHeader
                eyebrow="ملاحظات الكتاب"
                title="ملخصاتك وأسئلتك حول هذا الكتاب"
                badge={<FileText className="size-4 text-[var(--sf-gold)]" />}
              />
              <Textarea
                defaultValue={book.notes || ""}
                onBlur={(event) => {
                  if (event.currentTarget.value !== (book.notes || "")) {
                    updateBook.mutate({
                      id: book.id,
                      title: book.title,
                      author: book.author,
                      subject: book.subject,
                      totalPages: book.totalPages,
                      coverColor: book.coverColor,
                      notes: event.currentTarget.value || null,
                    });
                  }
                }}
                placeholder="ألخّص هنا الأفكار والأسئلة والمراجع المهمة… (يُحفظ تلقائيًا عند مغادرة الحقل)"
                className="min-h-28 rounded-xl bg-[var(--sf-bg-base)] leading-7"
              />
            </SurfaceCard>

            {/* Attachments */}
            <SurfaceCard variant="default" padding="lg" className="space-y-4">
              <SectionHeader
                eyebrow="المرفقات"
                title="ملفات ومراجع الكتاب"
                description="حتى 8 ميغابايت للملف الواحد (PDF, DOCX, TXT, صور)."
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={selectedChapterId}
                      onValueChange={setSelectedChapterId}
                    >
                      <SelectTrigger className="min-h-[44px] w-44 rounded-xl bg-[var(--sf-bg-base)] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="book">الكتاب كاملًا</SelectItem>
                        {book.chapters.map((chapter) => (
                          <SelectItem key={chapter.id} value={String(chapter.id)}>
                            {chapter.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <label className="sf-btn-gold inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 text-xs font-bold">
                      <Upload className="size-4" />
                      رفع ملف
                      <input
                        type="file"
                        accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(event) => {
                          void handleFile(event.target.files?.[0]);
                          event.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </div>
                }
              />

              {book.attachments.length ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {book.attachments.map((attachment) => (
                    <div
                      key={attachment.id}
                      className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--sf-border-default)] bg-[var(--sf-bg-base)] p-3"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--sf-gold-subtle)] text-[var(--sf-gold-bright)]">
                        <Paperclip className="size-4" />
                      </span>
                      <a
                        href={attachment.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-w-0 flex-1"
                      >
                        <p className="truncate text-sm font-semibold text-[var(--sf-ink-primary)] hover:text-[var(--sf-gold-bright)]">
                          {attachment.fileName}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--sf-ink-muted)]">
                          <span className="num">
                            {Math.max(1, Math.round(attachment.sizeBytes / 1024))}
                          </span>{" "}
                          كيلوبايت
                          {attachment.chapterId ? " · فصل مرتبط" : ""}
                        </p>
                      </a>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`حذف ${attachment.fileName}`}
                        onClick={() => {
                          if (window.confirm("حذف هذا المرفق؟")) {
                            deleteAttachment.mutate({ attachmentId: attachment.id });
                          }
                        }}
                        className="min-h-[44px] min-w-[44px] shrink-0 rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyStateCard
                  compact
                  icon={<Paperclip className="size-5" />}
                  title="لا توجد مرفقات بعد"
                  description="أضف ملخصًا أو ملف PDF أو صورة مرجعية للرجوع إليها أثناء المذاكرة."
                />
              )}
            </SurfaceCard>

            {/* Chapters */}
            <SurfaceCard variant="default" padding="none" className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sf-border-subtle)] p-5 sm:px-6">
                <div>
                  <p className="eyebrow">فصول الكتاب</p>
                  <h2 className="mt-1 text-base font-bold text-[var(--sf-ink-primary)]">
                    قسّم التقدم على أجزاء أصغر
                  </h2>
                </div>
                <Button
                  type="button"
                  onClick={() => setChapterForm(true)}
                  variant="outline"
                  className="min-h-[44px] rounded-xl border-[var(--sf-gold-border)] text-xs"
                >
                  <FilePlus2 className="size-4" />
                  فصل جديد
                </Button>
              </div>

              <div className="divide-y divide-[var(--sf-border-subtle)]">
                {book.chapters.length ? (
                  book.chapters.map((chapter, index) => {
                    const pct = chapter.totalPages
                      ? Math.round((chapter.completedPages / chapter.totalPages) * 100)
                      : 0;
                    return (
                      <div key={chapter.id} className="space-y-3 p-5 sm:px-6">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                          <span className="num flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-gold-subtle)] text-sm font-bold text-[var(--sf-gold-bright)]">
                            {index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[var(--sf-ink-primary)]">
                              {chapter.title}
                            </p>
                            <p className="mt-1 text-xs text-[var(--sf-ink-secondary)]">
                              <span className="num">{chapter.completedPages}</span> من{" "}
                              <span className="num">{chapter.totalPages}</span> صفحة ({pct}%)
                            </p>
                          </div>
                          <div className="flex items-center gap-2 sm:w-72">
                            <Progress
                              value={pct}
                              className="h-2 flex-1 bg-[var(--sf-bg-base)]"
                            />
                            <Input
                              type="number"
                              min="0"
                              max={chapter.totalPages}
                              defaultValue={chapter.completedPages}
                              aria-label={`الصفحات المكتملة في ${chapter.title}`}
                              onBlur={(event) => {
                                const pages = Number(event.target.value);
                                if (
                                  pages !== chapter.completedPages &&
                                  Number.isFinite(pages)
                                ) {
                                  updateProgress.mutate({
                                    chapterId: chapter.id,
                                    completedPages: pages,
                                  });
                                }
                              }}
                              className="num min-h-[44px] w-20 rounded-xl bg-[var(--sf-bg-base)] text-center text-xs"
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label={`تعديل فصل ${chapter.title}`}
                              onClick={() => setChapterEditId(chapter.id)}
                              className="min-h-[44px] min-w-[44px] rounded-xl"
                            >
                              <Pencil className="size-4" />
                            </Button>
                          </div>
                        </div>

                        {chapterEditId === chapter.id ? (
                          <ChapterEditForm
                            chapter={chapter}
                            loading={updateChapter.isPending}
                            onClose={() => setChapterEditId(null)}
                            onSubmit={(data) =>
                              updateChapter.mutate({ chapterId: chapter.id, ...data })
                            }
                            onDelete={() => {
                              if (window.confirm("حذف هذا الفصل ومرفقاته؟")) {
                                deleteChapter.mutate({ chapterId: chapter.id });
                              }
                            }}
                          />
                        ) : (
                          <Textarea
                            defaultValue={chapter.notes || ""}
                            onBlur={(event) => {
                              if (event.currentTarget.value !== (chapter.notes || "")) {
                                updateChapter.mutate({
                                  chapterId: chapter.id,
                                  title: chapter.title,
                                  totalPages: chapter.totalPages,
                                  completedPages: chapter.completedPages,
                                  notes: event.currentTarget.value || null,
                                });
                              }
                            }}
                            placeholder="ملاحظات هذا الفصل…"
                            className="min-h-20 rounded-xl bg-[var(--sf-bg-base)] text-sm leading-6"
                          />
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="p-6">
                    <EmptyStateCard
                      compact
                      icon={<Layers3 className="size-5" />}
                      title="لا توجد فصول بعد"
                      description="أضف الفصل الأول لتبدأ تتبع الصفحات والملاحظات خطوة بخطوة."
                    />
                  </div>
                )}
              </div>
            </SurfaceCard>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

function BookForm({
  onClose,
  onSubmit,
  loading,
}: {
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: {
    title: string;
    author: string | null;
    subject: string;
    totalPages: number;
    coverColor: string;
  }) => void;
}) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [subject, setSubject] = useState("دراسة");
  const [pages, setPages] = useState("0");
  const [color, setColor] = useState("amber");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      toast.error("اكتب عنوان الكتاب.");
      return;
    }
    onSubmit({
      title: title.trim(),
      author: author.trim() || null,
      subject: subject.trim() || "دراسة",
      totalPages: Math.max(0, Number(pages) || 0),
      coverColor: color,
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">إضافة إلى المكتبة</p>
          <h2 className="mt-1 text-base font-bold text-[var(--sf-ink-primary)]">
            كتاب أو مذكرة جديدة
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="إغلاق"
          className="min-h-[44px] min-w-[44px] rounded-xl"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <div>
          <label htmlFor="bf-title" className="mb-1.5 block text-xs font-semibold">
            عنوان الكتاب
          </label>
          <Input
            id="bf-title"
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="مثال: ملخص التفاضل والتكامل"
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label htmlFor="bf-author" className="mb-1.5 block text-xs font-semibold">
            المؤلف <span className="font-normal text-[var(--sf-ink-muted)]">(اختياري)</span>
          </label>
          <Input
            id="bf-author"
            value={author}
            onChange={(event) => setAuthor(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label htmlFor="bf-subject" className="mb-1.5 block text-xs font-semibold">
            المادة أو التصنيف
          </label>
          <Input
            id="bf-subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label htmlFor="bf-pages" className="mb-1.5 block text-xs font-semibold">
            إجمالي الصفحات
          </label>
          <Input
            id="bf-pages"
            type="number"
            min="0"
            value={pages}
            onChange={(event) => setPages(event.target.value)}
            className="num min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold">لون الغلاف</label>
          <Select value={color} onValueChange={setColor}>
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="amber">ذهبي</SelectItem>
              <SelectItem value="red">خمري</SelectItem>
              <SelectItem value="emerald">زمردي</SelectItem>
              <SelectItem value="charcoal">فحمي</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="min-h-[44px] rounded-xl"
          >
            إلغاء
          </Button>
          <Button
            type="submit"
            disabled={loading}
            className="sf-btn-gold min-h-[44px] rounded-xl px-5"
          >
            إضافة الكتاب
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}

function BookEditForm({
  book,
  onClose,
  onSubmit,
  onDelete,
  loading,
}: {
  book: {
    title: string;
    author: string | null;
    subject: string;
    totalPages: number;
    coverColor: string;
    notes: string | null;
  };
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    author: string | null;
    subject: string;
    totalPages: number;
    coverColor: string;
    notes: string | null;
  }) => void;
  onDelete: () => void;
  loading: boolean;
}) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author || "");
  const [subject, setSubject] = useState(book.subject);
  const [pages, setPages] = useState(String(book.totalPages));
  const [color, setColor] = useState(book.coverColor);
  const [notes, setNotes] = useState(book.notes || "");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      toast.error("اكتب عنوان الكتاب.");
      return;
    }
    onSubmit({
      title: title.trim(),
      author: author.trim() || null,
      subject: subject.trim() || "دراسة",
      totalPages: Math.max(0, Number(pages) || 0),
      coverColor: color,
      notes: notes.trim() || null,
    });
  };

  return (
    <SurfaceCard variant="gold" padding="none" className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--sf-border-subtle)] px-5 py-4">
        <div>
          <p className="eyebrow">تعديل المحتوى</p>
          <h2 className="mt-1 text-base font-bold text-[var(--sf-ink-primary)]">
            بيانات الكتاب وملاحظاته
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="إغلاق"
          className="min-h-[44px] min-w-[44px] rounded-xl"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>
      <form onSubmit={submit} className="grid gap-4 p-5 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold">عنوان الكتاب</label>
          <Input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold">المؤلف</label>
          <Input
            value={author}
            onChange={(event) => setAuthor(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold">التصنيف</label>
          <Input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold">إجمالي الصفحات</label>
          <Input
            type="number"
            min="0"
            value={pages}
            onChange={(event) => setPages(event.target.value)}
            className="num min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold">لون الغلاف</label>
          <Select value={color} onValueChange={setColor}>
            <SelectTrigger className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="amber">ذهبي</SelectItem>
              <SelectItem value="red">خمري</SelectItem>
              <SelectItem value="emerald">زمردي</SelectItem>
              <SelectItem value="charcoal">فحمي</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold">ملاحظات الكتاب</label>
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className="min-h-24 rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onDelete}
            className="min-h-[44px] rounded-xl text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
          >
            <Trash2 className="size-4" />
            حذف الكتاب
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="min-h-[44px] rounded-xl"
            >
              إلغاء
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="sf-btn-gold min-h-[44px] rounded-xl px-5"
            >
              <Save className="size-4" />
              حفظ التعديلات
            </Button>
          </div>
        </div>
      </form>
    </SurfaceCard>
  );
}

function ChapterEditForm({
  chapter,
  onClose,
  onSubmit,
  onDelete,
  loading,
}: {
  chapter: {
    title: string;
    totalPages: number;
    completedPages: number;
    notes: string | null;
  };
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    totalPages: number;
    completedPages: number;
    notes: string | null;
  }) => void;
  onDelete: () => void;
  loading: boolean;
}) {
  const [title, setTitle] = useState(chapter.title);
  const [totalPages, setTotalPages] = useState(String(chapter.totalPages));
  const [completedPages, setCompletedPages] = useState(String(chapter.completedPages));
  const [notes, setNotes] = useState(chapter.notes || "");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      toast.error("اكتب عنوان الفصل.");
      return;
    }
    onSubmit({
      title: title.trim(),
      totalPages: Math.max(0, Number(totalPages) || 0),
      completedPages: Math.max(0, Number(completedPages) || 0),
      notes: notes.trim() || null,
    });
  };

  return (
    <form
      onSubmit={submit}
      className="mt-3 grid gap-3 rounded-xl border border-[var(--sf-gold-border)] bg-[var(--sf-bg-base)] p-4 sm:grid-cols-2"
    >
      <div>
        <label className="mb-1.5 block text-xs font-semibold">عنوان الفصل</label>
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="min-h-[44px] rounded-xl bg-[var(--sf-bg-elevated)]"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold">إجمالي الصفحات</label>
          <Input
            type="number"
            min="0"
            value={totalPages}
            onChange={(event) => setTotalPages(event.target.value)}
            className="num min-h-[44px] rounded-xl bg-[var(--sf-bg-elevated)]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold">المكتمل</label>
          <Input
            type="number"
            min="0"
            value={completedPages}
            onChange={(event) => setCompletedPages(event.target.value)}
            className="num min-h-[44px] rounded-xl bg-[var(--sf-bg-elevated)]"
          />
        </div>
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1.5 block text-xs font-semibold">ملاحظات الفصل</label>
        <Textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className="min-h-20 rounded-xl bg-[var(--sf-bg-elevated)] text-sm"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onDelete}
          className="min-h-[44px] rounded-xl text-xs text-[var(--sf-state-danger)] hover:bg-[var(--sf-state-danger-subtle)]"
        >
          <Trash2 className="size-3.5" />
          حذف الفصل
        </Button>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="min-h-[44px] rounded-xl text-xs"
          >
            إلغاء
          </Button>
          <Button
            type="submit"
            disabled={loading}
            className="sf-btn-gold min-h-[44px] rounded-xl px-4 text-xs"
          >
            <Save className="size-3.5" />
            حفظ
          </Button>
        </div>
      </div>
    </form>
  );
}

function ChapterForm({
  onClose,
  onSubmit,
  loading,
}: {
  onClose: () => void;
  loading: boolean;
  onSubmit: (data: { title: string; totalPages: number }) => void;
}) {
  const [title, setTitle] = useState("");
  const [pages, setPages] = useState("0");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      toast.error("اكتب اسم الفصل.");
      return;
    }
    onSubmit({
      title: title.trim(),
      totalPages: Math.max(0, Number(pages) || 0),
    });
  };

  return (
    <SurfaceCard variant="default" padding="md">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="mb-1.5 block text-xs font-semibold">اسم الفصل</label>
          <Input
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="مثال: الفصل الأول — المفاهيم الأساسية"
            className="min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <div className="sm:w-36">
          <label className="mb-1.5 block text-xs font-semibold">الصفحات</label>
          <Input
            type="number"
            min="0"
            value={pages}
            onChange={(event) => setPages(event.target.value)}
            className="num min-h-[44px] rounded-xl bg-[var(--sf-bg-base)]"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          className="min-h-[44px] rounded-xl"
        >
          إلغاء
        </Button>
        <Button
          type="submit"
          disabled={loading}
          className="sf-btn-gold min-h-[44px] rounded-xl px-5"
        >
          إضافة
        </Button>
      </form>
    </SurfaceCard>
  );
}

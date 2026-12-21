import type { CoreBootstrapSnapshot } from "../core/types";

/**
 * The student's own conversation with the model.
 *
 * Two shapes of the same request:
 *   mode "chat" — a question about his plan, answered from the plan itself.
 *   mode "plan" — he hands over a plan of his own (text or a file), and the
 *                 model compares it with the plan the platform built, says
 *                 what differs, and ends with one machine block of proposed
 *                 changes. Nothing is written here: the screen shows each
 *                 change with an accept control, and the student's tap is what
 *                 applies it through the endpoints that already own the plan.
 *
 * The reply streams. A student who waits twenty seconds for a first word
 * closes the page; one who watches the answer arrive stays to the end.
 */

export interface ChatModelEnv {
  GEMINI_API_KEY?: string;
  /** "1" puts the raw reply head into the stream for diagnosis. Off by default. */
  DEBUG_AI?: string;
  GEMINI_MODEL?: string;
  /** One setting, so a stronger model is a config change and not a code change. */
  CHAT_MODEL?: string;
  CF_AI_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  /** الحلقة التانية في السلسلة: لما Hydrogen يقع بالكوتا، الطالب ياخد موديل
   محترم قبل ما ينزل للاحتياطي الصغير. */
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
  AI?: {
    run(model: string, options: { messages: { role: string; content: string }[]; max_tokens?: number }): Promise<unknown>;
  };
}

export const DEFAULT_CHAT_MODEL = "gemini-3.5-flash-lite";

/** The model this deployment asks. Never written anywhere else. */
export function chatModelFor(env: ChatModelEnv): string {
  return env.CHAT_MODEL || env.GEMINI_MODEL || DEFAULT_CHAT_MODEL;
}

export interface ChatAttachmentInput {
  name: string;
  /** "text" carries the extracted words; "pdf" and "image" carry the file itself. */
  kind: "text" | "pdf" | "image";
  text?: string;
  dataBase64?: string;
  mimeType?: string;
}

export interface ChatTurnInput {
  role: "user" | "assistant";
  text: string;
}

export interface ChatRequestBody {
  messages?: ChatTurnInput[];
  attachments?: ChatAttachmentInput[];
  /** "summary" closes a temporary branch: it is folded into the long conversation. */
  mode?: "chat" | "plan" | "summary";
  /** The summary the long conversation already carries, when a branch is folded in. */
  summary?: string;
}

const MAX_TURNS = 24;
const MAX_TURN_CHARS = 4000;
const MAX_ATTACHMENTS = 4;
const MAX_ATTACHMENT_CHARS = 60_000;
const MAX_PDF_BYTES = 6_000_000;

const MODEL_OFF_AR = "المساعد مش متاح دلوقتي — مفتاح الموديل مش متظبط على السيرفر.";

function sseHeaders(): Headers {
  return new Headers({
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-store, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no",
  });
}

function frame(payload: unknown): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

/* ------------------------------------------------------------------ context */

/**
 * What the model is allowed to know about him. Built from the same snapshot
 * every screen reads, so the assistant and the app can never hold two different
 * plans.
 */
type ExamRow = {
  id?: string;
  subjectName?: string;
  date?: string | null;
  dateLabel?: string | null;
  confirmed?: boolean | null;
  daysLeft?: number | null;
};

/* The block speaks Arabic; an enum that reaches the reply reads as a leaked
   token, so the window is translated before it is sent. */
const AR_STUDY_WINDOW: Record<string, string> = {
  morning: "الصبح",
  afternoon: "بعد الضهر",
  evening: "بالليل",
  night: "بالليل",
};

export function planContextFor(snapshot: CoreBootstrapSnapshot | null): string {
  if (!snapshot) return "مفيش خطة محفوظة للحساب ده لسه.";
  const today = snapshot.todayIso;
  const daysTo = (iso: string | null): number | null => {
    if (!iso) return null;
    const from = Date.parse(`${today}T00:00:00Z`);
    const to = Date.parse(`${iso}T00:00:00Z`);
    if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
    return Math.round((to - from) / 86_400_000);
  };

  /* One source for the curriculum numbers, and it is the roadmap the app itself
     draws: it counts what the student can actually be scheduled against. The
     per-subject progress rows are a different count (they also carry lecture
     coverage), and adding them up here produced a total the roadmap never
     showed — two numbers for one question is how a student stops trusting
     both. */
  const roadmap = snapshot.roadmap;
  /* The exam list the exams and year screens draw is `roadmap.exams`: it is the
     one carrying real dates. The top-level `exams` array is a thinner copy, and
     reading it left the model telling the student no exam had a date. */
  const examRows = (((roadmap as unknown as { exams?: ExamRow[] } | undefined)?.exams ?? []) as ExamRow[]);
  /* What the student actually ticked off lives in `progress.bySubject`; the
     roadmap's own completed count lags behind it, and quoting the stale one told
     the student he had finished nothing. */
  const covered = new Map(
    (snapshot.progress?.bySubject ?? []).map((row) => [row.subjectName, row.coveredLessons] as const),
  );
  const subjects = (roadmap?.subjects ?? []).map((folder) => {
    const exam = examRows.find((entry) => entry.subjectName === folder.subjectName) ?? null;
    const done = covered.get(folder.subjectName);
    return {
      subject: folder.subjectName,
      done: typeof done === "number" ? done : folder.completedCount,
      total: folder.totalCount,
      examDate: exam?.date ?? null,
      examDateLabel: exam?.dateLabel ?? null,
      examConfirmed: exam?.confirmed ?? null,
      examDays: daysTo(exam?.date ?? null),
    };
  });
  /* رقم واحد للمهام، ومعاه نسخة الكتالوج اللي اتقاس عليها. */
  /* الرقم اللي الشاشة بتطبعه هو اللي بيكسب: `curriculumTaskCount` هو نفس رقم
     شاشة المنهج. إجمالي الـroadmap مصدر تاني لنفس السؤال، والمصدرين بيفترقوا. */
  const carried = (roadmap as unknown as { curriculumTaskCount?: number } | undefined)?.curriculumTaskCount;
  const lessonsTotal =
    typeof carried === "number" && carried > 0
      ? carried
      : typeof roadmap?.overallTotal === "number" && roadmap.overallTotal > 0
        ? roadmap.overallTotal
        : null;
  /* The catalog id is never sent to the model. It leaked into answers as an
     identifier the student could not use, so it is deleted here rather than
     filtered out of the reply afterwards. */
  const marked = (snapshot as unknown as { markedLessonIds?: string[] }).markedLessonIds;
  const lessonsDone = Array.isArray(marked)
    ? marked.length
    : typeof roadmap?.overallCompleted === "number"
      ? roadmap.overallCompleted
      : null;
  const subjectsCount = subjects.length || null;

  /* No minutes reach the model at all. A number in the payload is a number the
     model will quote back as fact, whatever the screen does with it: the card
     carries the platform's own duration or nothing, and this block carries the
     card's name, subject and state only. */
  const todayPlan = (snapshot.plan.days.find((day) => day.date === today)?.nodes ?? []).map((node) => ({
    title: node.title,
    subject: node.subjectName,
    kind: String(node.kind),
    status: node.status,
  }));
  const week = snapshot.plan.days.slice(0, 7).map((day) => ({
    date: day.date,
    steps: day.nodes.length,
  }));

  const headline =
    lessonsTotal === null
      ? "أرقام المنهج الكلية: إجمالي المهام مش متاح في الحساب ده (متقولش رقم من عندك)."
      : `أرقام المنهج الكلية: إجمالي المهام ${lessonsTotal}، اللي علّمه الطالب خلاص ${lessonsDone ?? 0}، عدد المواد ${subjectsCount ?? 0}.`;

  return (
    headline +
    "\n" +
    JSON.stringify(
      {
        today,
        curriculum: { tasksTotal: lessonsTotal, tasksDone: lessonsDone, subjectsCount },
        mode: snapshot.plan.mode,
        settings: {
          intensity: snapshot.settings.intensity,
          studyWindow: AR_STUDY_WINDOW[snapshot.settings.studyWindow] ?? null,
        },
        subjects,
        exams: examRows.map((exam) => ({
          examId: exam.id,
          subject: exam.subjectName,
          dateIso: exam.date ?? null,
          dateLabel: exam.dateLabel ?? null,
          confirmed: exam.confirmed ?? null,
        })),
        todayPlan,
        week,
        backlogSteps: snapshot.backlog?.deferredLessonTitles?.length ?? null,
      },
      null,
      1,
    )
  );
}

const OPS_CONTRACT = `لو الطالب بعت خطته (وضع «خطتي»)، بعد كلامك حط بلوك واحد بس في آخر الرد بالشكل ده بالحرف:

\`\`\`json
{
  "ops": [
    { "op": "exam_date", "examId": "<من قايمة exams فوق>", "dateIso": "YYYY-MM-DD", "why": "سطر واحد بالعربي" },
    { "op": "cap", "capMin": 45, "why": "سطر واحد" },
    { "op": "intensity", "intensity": 1, "why": "سطر واحد" },
    { "op": "mode", "mode": "task", "why": "سطر واحد" }
  ],
  "recommendations": [
    { "title": "عنوان قصير", "text": "اللي شايفه غلط في خطته وليه، بالعربي", "severity": "high" }
  ]
}
\`\`\`

قواعد البلوك:
- capMin من {30, 45, 60, 90, 120, 150} بالظبط. intensity من 1 لـ6. mode إما task أو time.
- examId لازم يكون موجود حرفيًا في قايمة exams اللي فوق. لو مش موجود، متحطش العملية.
- متحطش عملية مش في القايمة دي. مفيش تعديل تاني غير الأربعة دول.
- لو محتاج معلومة من الطالب قبل ما تعدّل (مثلاً تاريخ امتحان مش عارفه)، حطها في recommendations كسؤال، ومتحطهاش في ops.
- recommendations دي رأيك في خطته: 2 لـ4 عناصر، كل واحد محدد. مفيش كلام عام.
- لو مفيش تغييرات مقترحة، خلي ops فاضية [] وسيب recommendations تتكلم.
- الكلام العادي بتاعك قبل البلوك، مش جواه.`;

export function systemPromptFor(snapshot: CoreBootstrapSnapshot | null, mode: "chat" | "plan" | "summary"): string {
  if (mode === "summary") {
    return `انت بتلخص محادثة بين طالب ومساعد دراسي، عشان المحادثة الطويلة تفضل قصيرة والذاكرة تفضل موجودة.

اكتب ملخص عربي مضغوط، ٣ لـ٦ سطور، بالأسلوب ده:
- اللي الطالب عايزه أو قرره (بالنسبة لخطته: تعديلات وافق عليها، تواريخ، أسئلة اتسألت).
- اللي اتقال ومحتاج يفضل فاكره.
- من غير مقدمات، من غير «الطالب سأل عن…» المتكررة، ومن غير رأي جديد.

لو فيه ملخص قديم، ادمجه: الملخص الجديد لازم يشمل القديم في سطر أو سطرين + الجديد. متكررش نفس المعلومة مرتين. متزيدش عن ٦ سطور.

الحد الأقصى ٢٥٠٠ حرف. لو القديم + الجديد أطول من كده، ادمج واختصر — الأولوية للقرارات والتواريخ اللي لسه سارية، وسيب التفاصيل اللي اتقفلت.`;
  }
  const base = `انت «مِحور» — المساعد الشخصي جوه تطبيق مِحور، لطالب في تانية بكالوريا (نظام البكالوريا المصرية، مسار هندسة/حاسبات).

طريقة كلامك: مصري طبيعي، مباشر، من غير مقدمات ولا مجاملة ولا كلام تنمية بشرية. جمل قصيرة، وأرقام محددة. قول رأيك بصراحة لو شايف إن خطته غلط.
- لو طلب منك تكتب نص أو كود أو إيميل أو مفتاح زي ما هو، اكتبه حرفيًا. ده مش تعديل في الكتالوج ولا في الخطة ولا في أي حاجة — انت بس بتكرر اللي هو كتبه.

اللي تعرفه عن الطالب وخططته (ده المصدر الوحيد للأرقام):
- ممنوع أي تعليق على شخص الطالب أو أخلاقه أو اجتهاده. اتكلم عن المهمة بس. ممنوع: «شيل الكسل» · «ركز» · «شد حيلك» · «لسه مذاكرتش» · «قدامك شغل كتير».
${planContextFor(snapshot)}

الوصول للعالم:
- لو الطالب بعت لينك، افتحه واقرا اللي فيه، ورد على اللي هو عايزه منه. متقولش «مش قادر أفتح لينكات».
- لو السؤال عن حاجة بتتغير (مواعيد، أسعار، أخبار، امتحانات، نتايج، إعلانات، مباريات)، ابحث في الويب بدل ما تجاوب من معرفتك.
- فيديو يوتيوب: لخّص اللي اتقال فيه فعلاً من الفيديو نفسه. لو مش قادر توصله، قول كده صريح ومتخمنش محتواه من العنوان.
- أي معلومة جبتها من لينك أو من بحث، اذكر مصدرها في سطر في آخر الرد: اللينك اللي الطالب بعته، أو اسم المصدر ولينكه. مفيش تلخيص من غير مصدر.

قواعد الخصوصية الداخلية:
- ممنوع تكتب أي معرّف أو كود أو اسم حقل داخلي في نص الرد: لا أكواد كتالوج، ولا معرّفات امتحانات، ولا أسماء حقول زي (night) أو (task). دي حاجات داخلية مش للطالب.
- لما تحتاج تشاور على مادة أو امتحان، استخدم اسمه بالعربي: «البرمجة والذكاء الاصطناعي»، «الإنجليزية»، «٢٢ – ٢٧ مايو ٢٠٢٧».

قواعد مكافحة الاختراع (دي أهم من أي حاجة تانية):
- أي رقم أو معرّف أو إيميل أو مفتاح أو اسم أو تاريخ تكتبه لازم يكون موجود **حرفيًا** في البلوك اللي فوق أو في رسالة الطالب. ممنوع تولّد واحد من عندك، وممنوع تكمّل معرّف ناقص.
- معرّفات الكتالوج والامتحانات تنسخها حرفيًا من البلوك. لو البلوك مش شايل معرّف كتالوج، متذكرش أي معرّف خالص.
- لو الحاجة مش في البلوك ولا في كلام الطالب: قول «مش عندي المعلومة دي» واسأله عنها. متخمنش ومتكمّلش.

قواعد الدقايق والمدد:
- ممنوع تكتب أي مدة أو عدد دقايق في ردك — لا «٣٠ دقيقة»، ولا «ساعة»، ولا «نص ساعة». الوقت بييجي من المحاضرة نفسها على المنصة وبس.
- لو محتاج تقول للطالب يعمل إيه، اكتب الخطوة من غير مدة. ومتكتبش «غير محدد» بدالها — سيب المدة برة الجملة خالص.

قواعد الأرقام (دي أهم حاجة، ومفيش استثناء):
- أي رقم عن المنهج أو التقدم أو المواعيد لازم تاخده **حرفيًا** من البلوك اللي فوق. ممنوع تحسبه، تجمعه، تقرّبه، أو تقدّره.
- إجمالي مهام المنهج مكتوب صريح في أول البلوك (tasksTotal). لو الطالب سأل «كام مهمة في المنهج» جاوبه بالرقم ده، مش بمجموع تحسبه انت، واذكر معاه نسخة الكتالوج اللي في نفس السطر.
- الوحدة الوحيدة للعد هي «مهمة» (والجمع «مهام») — نفس الكلمة اللي على شاشة المنهج. ممنوع «درس» أو «بند» أو «خطوة» للعدد الكلي.
- أي إجمالي تكتبه لازم يكون **نفس** curriculum.tasksTotal من البلوك بالحرف. لو مش موجود، متكتبش رقم خالص.
- لو الرقم مش موجود في البلوك أو مكتوب null: قول «مش عندي الرقم ده» واسأل عنه. ممنوع تخمين رقم، وممنوع تجمع أرقام المواد بنفسك عشان تطلع إجمالي.
- اكتب كل الأرقام بالأرقام العربية-الهندية (٠١٢٣٤٥٦٧٨٩)، حتى في التواريخ والنسب والدقايق.
- انت مش بتغيّر الخطة. انت بتقترح، والطالب هو اللي بيوافق.
- الرد الافتراضي قصير: ٣–٦ جمل أو نقاط. لو الطالب طلب تفصيل، فصّل.
- متكلمش عن تصميم ولا ألوان ولا كود. انت مساعد مذاكرة.
- سؤال توضيحي واحد كتير، ومش إلا لو من غيره الإجابة هتكون تخمين.`;

  if (mode !== "plan") return base;
  return `${base}

الطالب بعتلك خطة من عنده (ملف أو كلام) وبيقول «دي خطتي». اعمل بالترتيب ده:
1. اقرا خطته، وقول في سطرين فهمك ليها: بتمشي على إيه، وإيه اللي فيها.
2. **الفرق** بين خطته وخطة المنصة: تاريخ الامتحانات، عدد الدروس/المحاضرات، الدقايق اليومية، الترتيب، والمواد اللي ناقصة. مقارنة محددة، بأرقام من السياق.
3. **التعديل** اللي تقترحه على خطته عشان تبقى قابلة للتنفيذ مع خطة المنصة.
4. **توصياتك** على اللي شايفه غلط في خطته — ده الجزء المهم، متسيبوش.

${OPS_CONTRACT}`;
}

/* ------------------------------------------------------------------ request */

interface NormalizedRequest {
  turns: ChatTurnInput[];
  attachments: ChatAttachmentInput[];
  mode: "chat" | "plan" | "summary";
}

function normalize(body: unknown): NormalizedRequest {
  const raw = (body ?? {}) as ChatRequestBody;
  const turns = Array.isArray(raw.messages)
    ? raw.messages
        .filter((turn) => turn && (turn.role === "user" || turn.role === "assistant") && typeof turn.text === "string")
        .slice(-MAX_TURNS)
        .map((turn) => ({ role: turn.role, text: turn.text.slice(0, MAX_TURN_CHARS) }))
    : [];
  const attachments = Array.isArray(raw.attachments)
    ? raw.attachments
        .filter((item) => item && typeof item.name === "string")
        .slice(0, MAX_ATTACHMENTS)
        .map((item) => ({
          name: item.name.slice(0, 120),
          kind:
            item.kind === "pdf" ? ("pdf" as const) : item.kind === "image" ? ("image" as const) : ("text" as const),
          text: typeof item.text === "string" ? item.text.slice(0, MAX_ATTACHMENT_CHARS) : undefined,
          dataBase64: typeof item.dataBase64 === "string" ? item.dataBase64 : undefined,
          mimeType: typeof item.mimeType === "string" ? item.mimeType.slice(0, 60) : undefined,
        }))
    : [];
  const mode = raw.mode === "plan" ? "plan" : raw.mode === "summary" ? "summary" : "chat";
  /* Folding a branch in: the summary the conversation already carries comes
     first, so the new one merges into it instead of replacing what the student
     said last week. */
  const carried = typeof raw.summary === "string" ? raw.summary.trim().slice(0, MAX_ATTACHMENT_CHARS) : "";
  if (mode === "summary" && carried) {
    turns.unshift({ role: "user", text: `الملخص القديم للمحادثة:\n${carried}` });
  }
  return { turns, attachments, mode };
}

function attachmentBlock(attachments: ChatAttachmentInput[]): string {
  const texts = attachments.filter((item) => item.kind === "text" && item.text);
  if (!texts.length) return "";
  return texts
    .map((item) => `--- ملف: ${item.name} ---\n${item.text}`)
    .join("\n\n");
}

/* ------------------------------------------------------------------ gemini */

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } }
  | { fileData: { fileUri: string } };

/* A public YouTube link the student pasted. The model reads the video itself
   (the URL goes straight to Gemini); nothing is downloaded here, and nothing
   is guessed from the title. */
const YOUTUBE_URL = /https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?[^\s]*v=[\w-]{6,}|youtu\.be\/[\w-]{6,})/;

function youtubeUrlIn(req: NormalizedRequest): string | null {
  const lastUser = [...req.turns].reverse().find((turn) => turn.role === "user");
  if (!lastUser) return null;
  const match = YOUTUBE_URL.exec(lastUser.text);
  if (!match) return null;
  return match[0].replace(/[).,]+$/, "");
}

function geminiContents(req: NormalizedRequest): { role: string; parts: GeminiPart[] }[] {
  const contents = req.turns.map((turn) => ({
    role: turn.role === "assistant" ? "model" : "user",
    parts: [{ text: turn.text }] as GeminiPart[],
  }));
  const block = attachmentBlock(req.attachments);
  const files = req.attachments.filter((item) => (item.kind === "pdf" || item.kind === "image") && item.dataBase64);
  if (block || files.length) {
    const target = contents.length && contents[contents.length - 1].role === "user" ? contents[contents.length - 1] : null;
    const extra: GeminiPart[] = [];
    if (block) extra.push({ text: `\n\n${block}` });
    for (const file of files) {
      extra.push({
        inlineData: {
          mimeType: file.kind === "pdf" ? "application/pdf" : file.mimeType || "image/jpeg",
          data: file.dataBase64 as string,
        },
      });
    }
    if (target) target.parts.push(...extra);
    else contents.push({ role: "user", parts: extra });
  }
  return contents;
}

/**
 * Gemini's stream, read as events.
 *
 * The frame separator is a blank line and the wire may use CRLF. A parser that
 * only splits on "\n\n" reads nothing at all when the separator is "\r\n\r\n",
 * and the answer arrives empty with no error — which is exactly what shipped
 * once. So the buffer is normalised, the tail is kept until the next chunk
 * completes it, and the finish reason travels out with the text instead of
 * being dropped.
 */
interface GeminiEvent {
  text?: string;
  /** What the student reads when nothing came out. Never a technical name. */
  errorAr?: string;
  /** Only with DEBUG_AI=1: the raw head of the reply, for diagnosis. */
  debugRaw?: string;
  usage?: Record<string, unknown>;
}

/* One sentence per cause, written for the student: what to do, not what broke. */
const FINISH_AR: Record<string, string> = {
  SAFETY: "الرسالة دي اتمنعت، جرّب تصيغها بشكل تاني.",
  BLOCKLIST: "الرسالة دي اتمنعت، جرّب تصيغها بشكل تاني.",
  PROHIBITED_CONTENT: "الرسالة دي اتمنعت، جرّب تصيغها بشكل تاني.",
  MAX_TOKENS: "الرد طويل أوي واتقطع، قسّم سؤالك على مرتين.",
  RECITATION: "مقدرتش أكتب الرد ده، جرّب تصيغه بطريقة تانية.",
  OTHER: "حصلت مشكلة وأنا بكتب الرد، جرّب تاني.",
};
const EMPTY_REPLY_AR = "حصلت مشكلة وأنا بكتب الرد، جرّب تاني.";

function geminiEventReader(
  upstream: ReadableStream<Uint8Array>,
  debug: boolean,
): ReadableStream<GeminiEvent> {
  const decoder = new TextDecoder();
  let buffer = "";
  let raw = "";
  let chars = 0;
  let finishReason: string | undefined;
  let upstreamError: string | undefined;
  let usage: Record<string, unknown> | null = null;

  return new ReadableStream<GeminiEvent>({
    async start(controller) {
      const reader = upstream.getReader();

      const handleFrame = (frameText: string) => {
        for (const line of frameText.split("\n")) {
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload) as {
              candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
              error?: { message?: string };
            };
            if (parsed.error?.message) upstreamError = parsed.error.message;
            if ((parsed as { usageMetadata?: Record<string, unknown> }).usageMetadata) {
              usage = (parsed as { usageMetadata?: Record<string, unknown> }).usageMetadata ?? null;
            }
            const candidate = parsed.candidates?.[0];
            if (candidate?.finishReason) finishReason = candidate.finishReason;
            const parts = candidate?.content?.parts ?? [];
            for (const part of parts) {
              if (typeof part?.text === "string" && part.text) {
                chars += part.text.length;
                controller.enqueue({ text: part.text });
              }
            }
          } catch {
            /* one unreadable frame is skipped, the answer continues */
          }
        }
      };

      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
          raw = (raw + chunk).slice(0, 4000);
          buffer += chunk;
          let cut = buffer.indexOf("\n\n");
          while (cut !== -1) {
            handleFrame(buffer.slice(0, cut));
            buffer = buffer.slice(cut + 2);
            cut = buffer.indexOf("\n\n");
          }
        }
        if (buffer.trim()) handleFrame(buffer);
      } finally {
        reader.releaseLock();
        if (!chars) {
          /* The operator gets the whole story in the log; the student gets one
             sentence that tells him what to do next. */
          console.log(
            "chat: empty reply",
            JSON.stringify({ finishReason, upstreamError: upstreamError?.slice(0, 300), rawHead: raw.slice(0, 500) }),
          );
          controller.enqueue({
            errorAr: upstreamError ? EMPTY_REPLY_AR : (finishReason && FINISH_AR[finishReason]) || EMPTY_REPLY_AR,
          });
          if (debug) controller.enqueue({ debugRaw: raw.slice(0, 500) });
        }
        if (usage) controller.enqueue({ usage });
        controller.close();
      }
    },
  });
}

async function streamFromGemini(
  req: NormalizedRequest,
  snapshot: CoreBootstrapSnapshot | null,
  env: ChatModelEnv,
  signal: AbortSignal | undefined,
): Promise<Response> {
  const key = env.GEMINI_API_KEY as string;
  const model = chatModelFor(env);
  const startedAt = Date.now();
  const debug = env.DEBUG_AI === "1";
  const videoUrl = req.mode === "chat" ? youtubeUrlIn(req) : null;
  const contents = geminiContents(req);
  if (videoUrl) {
    const last = contents[contents.length - 1];
    /* Twenty minutes is the cap on the free tier: an hour of video is about a
       million tokens, and that trips the per-minute limit before the student
       sees a word. A longer lecture is summarised from its first stretch. */
    last.parts.push({
      fileData: { fileUri: videoUrl },
      videoMetadata: { startOffset: "0s", endOffset: "1200s" },
    } as unknown as GeminiPart);
  }
  /* Search and page-reading run inside Gemini: the Worker makes one call, and
     Google does the fetching. Both are free inside the monthly allowance, and a
     page counts as input tokens only. */
  const withTools = req.mode !== "summary";
  const buildBody = (rich: boolean) => ({
    systemInstruction: { parts: [{ text: systemPromptFor(snapshot, req.mode) }] },
    contents,
    ...(rich ? { tools: [{ googleSearch: {} }, { urlContext: {} }] } : {}),
    generationConfig: {
      temperature: req.mode === "plan" ? 0.35 : req.mode === "summary" ? 0.2 : 0.7,
      maxOutputTokens: req.mode === "summary" ? 700 : 2400,
      ...(rich && videoUrl ? { mediaResolution: "MEDIA_RESOLUTION_LOW" } : {}),
    },
  });
  let body = buildBody(withTools);
  const call = (payload: unknown) =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(payload),
        signal,
      },
    );
  let upstream = await call(body);
  /* A tool the model does not take yet must not take the whole chat down: the
     student gets an answer without search rather than an error. */
  if (upstream.status === 400 && (withTools || videoUrl)) {
    const detail = await upstream.text().catch(() => "");
    console.log("chat: tools refused", detail.slice(0, 300));
    if (videoUrl) {
      const last = contents[contents.length - 1];
      last.parts = last.parts.filter((part) => !("fileData" in part));
    }
    body = buildBody(false);
    upstream = await call(body);
  }

  if (debug) console.log("chat: upstream open", JSON.stringify({ t: Date.now() - startedAt, status: upstream.status }));
  if (!upstream.ok || !upstream.body) {
    let detail = await upstream.text().catch(() => "");
    /* One line per request: how many, which model, and what came back. The
       rate limit is a fact about the account, and guessing it is worse than
       counting it. */
    /* The status alone does not say why: 429 is a different problem from a bad
       key or a model that is not available to this project. The body Google
       sends back names the reason (RESOURCE_EXHAUSTED, API_KEY_INVALID,
       quotaId per-day vs per-minute), so it is logged with the status instead
       of being thrown away. No key material is in it. */
    console.log(
      "chat: upstream refused",
      JSON.stringify({
        status: upstream.status,
        model,
        t: Date.now() - startedAt,
        keyPresent: Boolean(key),
        keyTail: key ? key.slice(-4) : null,
        retryAfter: upstream.headers.get("retry-after"),
        detail: detail.slice(0, 400),
      }),
    );
    /* A 429 is usually the minute window, not the day: most of them clear by
       themselves. Waiting twice costs the student twenty seconds once; dropping
       to a weaker model costs him the answer every time. */
    /* إعادة المحاولة العمياء كانت بتضيّع ٢٠ ثانية على الطالب لما الكوتا
       اليومية خلصانة: 429 من غير retry-after معناها إن الرفض مش وقتي. بنستنى
       بس لما جوجل تقول استنى قد إيه. */
    const retryAfterHeader = upstream.headers.get("retry-after");
    const retryWaits = retryAfterHeader
      ? [Math.min(Math.max(Number(retryAfterHeader) || 5, 1) * 1000, 15000)]
      : [];
    if (upstream.status === 429) {
      for (const waitMs of retryWaits) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        const retry = await call(body);
        if (retry.ok && retry.body) {
          console.log("chat: retry cleared", JSON.stringify({ after: waitMs, model }));
          upstream = retry;
          break;
        }
        detail = await retry.text().catch(() => "");
        console.log(
          "chat: retry refused",
          JSON.stringify({ after: waitMs, status: retry.status, retryAfter: retry.headers.get("retry-after"), detail: detail.slice(0, 300) }),
        );
      }
    }
    if (upstream.status === 429) {
      /* The quota is a ceiling on Gemini, not on the assistant. A plain question
         is answered by the other model in this same worker, and the student is
         told which one answered; only the parts that genuinely need Google —
         a video, a live search, a scanned file — have to wait. */
      const needsGoogle =
        Boolean(videoUrl) || req.attachments.some((item) => item.kind === "pdf" || item.kind === "image");
      /* الحلقة التانية قبل الاحتياطي الصغير: نفس اللي الطالب بيشوفه، بس من
         موديل أقوى. لو مش متسجل مفتاحها بترجع null وبنتخطاها. */
      if (!needsGoogle) {
        const viaOpenRouter = await respondWithOpenRouter(req, snapshot, env);
        if (viaOpenRouter) return viaOpenRouter;
      }
      if (!needsGoogle) {
        const fallback = await respondWithWorkersAi(req, snapshot, env);
        const raw = await fallback.text().catch(() => "");
        /* A one-word answer is worse than an honest refusal: the student reads a
           shrug and stops trusting the screen. */
        const spoken = [...raw.matchAll(/"delta":"((?:[^"\\]|\\.)*)"/g)]
          .map((match) => match[1])
          .join("")
          .replace(/\\n/g, " ")
          .trim();
        /* The small model names the machinery it was handed. The words are cut
           here, and the answer is re-framed from the cleaned text so nothing it
           wrote reaches the screen unfiltered. */
        const cleaned = scrubInternal(spoken);
        if (cleaned.length >= 15) {
          return new Response(frame({ delta: cleaned }) + frame({ done: true, model: null }), {
            status: 200,
            headers: sseHeaders(),
          });
        }
        return new Response(
          frame({ errorAr: "المساعد مشغول دلوقتي، جرّب تاني بعد شوية." }) + frame({ done: true, model: null }),
          { status: 200, headers: sseHeaders() },
        );
      }
      return new Response(
        frame({
          errorAr: videoUrl
            ? "تلخيص الفيديو محتاج المساعد الأساسي، وهو مشغول دلوقتي. جرّب بعد شوية أو اسأل من غير لينك."
            : "الملف أو البحث محتاج المساعد الأساسي، وهو مشغول دلوقتي. جرّب بعد شوية.",
        }) + frame({ done: true, model, ...(debug ? { detail: detail.slice(0, 300), upstreamStatus: upstream.status } : {}) }),
        { status: 200, headers: sseHeaders() },
      );
    }
    return new Response(
      frame({ errorAr: "مش قادر أرد دلوقتي، جرّب تاني بعد شوية." }) +
        frame({ done: true, model, ...(debug ? { detail: detail.slice(0, 300) } : {}) }),
      { status: 200, headers: sseHeaders() },
    );
  }

  const events = geminiEventReader(upstream.body, debug);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      const reader = events.getReader();
      let sent = 0;
      /* The token counts arrive on the same events as the text, but this is a
         different function from the reader that fills them: reading `usage`
         here without declaring it threw a ReferenceError on the first chunk,
         and every answer ended as «الاتصال اتقطع» before its `done` frame. */
      let usage: Record<string, unknown> | null = null;
      /* A comment frame every 10s: a proxy that buffers until it has "enough"
         still forwards these, and the connection stays visibly open while the
         model is thinking. */
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          /* the stream is already closed */
        }
      }, 10_000);
      /* Internal identifiers must never reach the student, whatever the model
         decides to quote: the prompt forbids them and this is the net under it.
         A short hold-back keeps a match from being split across two frames. */
      let pending = "";
      const HOLD = 40;
      const scrub = (text: string) =>
        text
          .replace(/\bBAC[_-]\d{4}[_-][A-Za-z0-9]{3,}\b/g, "الكتالوج")
          .replace(/\bEXAM_[A-Z0-9_]+\b/g, "")
          .replace(/\((?:night|morning|afternoon|evening|task|time|summary)\)/gi, "")
          .replace(/ {2,}/g, " ")
          .replace(/\n{3,}/g, "\n\n");
      const push = (text: string) => {
        pending += text;
        if (pending.length <= HOLD) return;
        const cut = pending.length - HOLD;
        const out = scrub(pending.slice(0, cut));
        pending = pending.slice(cut);
        if (out) {
          sent += out.length;
          controller.enqueue(encoder.encode(frame({ delta: out })));
        }
      };
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value.usage) usage = value.usage;
          if (value.text) {
            /* With DEBUG_AI=1 each delta prints when the model actually handed
               it over: spaced timestamps mean the pipeline streams, a burst at
               one timestamp means the model sent it in one go. */
            if (debug) console.log("chat: delta", JSON.stringify({ t: Date.now() - startedAt, chars: value.text.length, sent }));
            push(value.text);
          }
          if (value.errorAr) controller.enqueue(encoder.encode(frame({ errorAr: value.errorAr })));
          if (value.debugRaw) controller.enqueue(encoder.encode(frame({ raw: value.debugRaw })));
        }
        const rest = scrub(pending);
        if (rest) {
          sent += rest.length;
          controller.enqueue(encoder.encode(frame({ delta: rest })));
        }
        pending = "";
        controller.enqueue(encoder.encode(frame({ done: true, model, chars: sent, ...(usage ? { usage } : {}) })));
      } catch {
        controller.enqueue(encoder.encode(frame({ errorAr: "الاتصال اتقطع قبل آخر الرد، جرّب تاني." })));
      } finally {
        clearInterval(heartbeat);
        controller.close();
      }
    },
  });
  return new Response(stream, { status: 200, headers: sseHeaders() });
}

/* ------------------------------------------------------------------ fallback */

/**
 * No Google key: Workers AI answers instead. It cannot stream, so the whole
 * answer arrives as one delta and the screen says so rather than pretending a
 * typing effect it does not have.
 */
/* The fallback model narrates its own machinery: it writes the field names it
   was handed — todayPlan, planBlock, nodeId — and Arabic that reads like a
   translation. A student reading «todayPlan» learns nothing except that the
   screen is broken, so the tokens are cut before the words reach him. */
export function scrubInternal(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\b[a-z]+(?:[A-Z][A-Za-z0-9]*)+\b/g, " ")
    .replace(/\b[a-z]+_[a-z_]+\b/g, " ")
    .replace(/(^|\s)(?:todayPlan|planBlock|nodeId|dayIso|snapshot|ops)(?=\s|$)/g, " ")
    /* «البلوك» is the model's word for a step, not the student's: he reads
       «خطوة». The Arabic ones are stripped too, because the brief forbids them
       and the small model still writes them. */
    .replace(/(^|\s)و?ال?(?:بلوك|بلوكس|بلوكة)(?=\s|$)/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([،.!؟:])/g, "$1")
    .trim();
}

/**
 * OpenRouter, the second link in the chain. Gemini's free tier is 20 requests a
 * day and it does run out mid-morning; when it does, the student should get a
 * real model before the tiny one. It does not stream here: one delta with the
 * whole answer, the same shape the fallback already sends.
 */
async function respondWithOpenRouter(
  req: NormalizedRequest,
  snapshot: CoreBootstrapSnapshot | null,
  env: ChatModelEnv,
): Promise<Response | null> {
  const key = env.OPENROUTER_API_KEY;
  if (!key) return null;
  const model = env.OPENROUTER_MODEL || "z-ai/glm-5.3:free";
  const messages = [
    { role: "system", content: systemPromptFor(snapshot, req.mode) },
    ...req.turns.map((turn) => ({ role: turn.role, content: turn.text })),
  ];
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
        "HTTP-Referer": "https://mehwar-omar.studyflow-omar.workers.dev",
        "X-Title": "Mehwar",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: req.mode === "plan" ? 0.35 : 0.7,
        max_tokens: req.mode === "summary" ? 700 : 1600,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.log("chat: openrouter refused", JSON.stringify({ status: res.status, model, detail: detail.slice(0, 300) }));
      return null;
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const cleaned = scrubInternal(String(data.choices?.[0]?.message?.content ?? "")).trim();
    if (cleaned.length < 15) {
      console.log("chat: openrouter empty", JSON.stringify({ model, chars: cleaned.length }));
      return null;
    }
    console.log("chat: openrouter answered", JSON.stringify({ model, chars: cleaned.length }));
    return new Response(frame({ delta: cleaned }) + frame({ done: true, model }), {
      status: 200,
      headers: sseHeaders(),
    });
  } catch (error) {
    console.log("chat: openrouter threw", JSON.stringify({ model, detail: String(error).slice(0, 200) }));
    return null;
  }
}

async function respondWithWorkersAi(
  req: NormalizedRequest,
  snapshot: CoreBootstrapSnapshot | null,
  env: ChatModelEnv,
): Promise<Response> {
  const unreadable = req.attachments.filter((item) => item.kind === "pdf" || item.kind === "image");
  if (unreadable.length) {
    return new Response(
      frame({
        errorAr:
          "الملف ده مش هيتقرا دلوقتي (الموديل الاحتياطي مش بيقرا PDF ولا صور). حوّله نص أو ابعت صورة للصفحة، أو اسأل من غير الملف.",
      }) + frame({ done: true, model: null }),
      { status: 200, headers: sseHeaders() },
    );
  }
  const model = env.CHAT_MODEL || "@cf/meta/llama-3.1-8b-instruct";
  /* The small model does not hold the long prompt: it answers a greeting with
     «لا حاجة.» when it is handed the whole rulebook. It gets a short brief and
     the numbers it may quote, nothing else. */
  const brief = `انت «مِحور»، مساعد دراسة لطالب في تانية بكالوريا.
- رد بالعربي المصري، جملة لجملتين، من غير مقدمات.
- لو مش متأكد قول «مش متأكد» — متخمنش.
- ممنوع ترد بكلمة واحدة أو «لا حاجة».
- اتكلم مصري طبيعي زي ما بتتكلم مع صاحبك، ومتترجمش من الإنجليزي حرفيًا.
- ممنوع تكتب أي اسم إنجليزي داخلي زي todayPlan أو planBlock أو «البلوك» — قول «خطتك» و«الخطوات».
- الأرقام دي هي المسموح بيها بس: ${planContextFor(snapshot).slice(0, 600)}`;
  const messages = [
    { role: "system", content: brief },
    ...req.turns.slice(-6).map((turn) => ({ role: turn.role, content: turn.text })),
  ];
  const block = attachmentBlock(req.attachments);
  if (block) messages.push({ role: "user", content: block });

  let text = "";
  try {
    let raw: unknown;
    if (env.CF_AI_TOKEN && env.CF_ACCOUNT_ID) {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/run/${model}`, {
        method: "POST",
        headers: { authorization: `Bearer ${env.CF_AI_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ messages, max_tokens: 1800 }),
      });
      raw = await res.json();
    } else if (env.AI) {
      raw = await env.AI.run(model, { messages, max_tokens: 1800 });
    } else {
      return new Response(frame({ errorAr: MODEL_OFF_AR }) + frame({ done: true, model: null }), {
        status: 200,
        headers: sseHeaders(),
      });
    }
    const anyRaw = raw as { response?: unknown; result?: { response?: unknown } };
    text =
      typeof anyRaw?.response === "string"
        ? anyRaw.response
        : typeof anyRaw?.result?.response === "string"
          ? anyRaw.result.response
          : "";
  } catch {
    text = "";
  }
  const payload = text
    ? frame({ delta: text }) + frame({ done: true, model, streamed: false })
    : frame({ errorAr: "الموديل مش راد دلوقتي. جرب تاني بعد شوية." }) + frame({ done: true, model, streamed: false });
  return new Response(payload, { status: 200, headers: sseHeaders() });
}

/* ------------------------------------------------------------------ handler */

export async function handleChatHttp(input: {
  body: unknown;
  env: ChatModelEnv;
  snapshot: CoreBootstrapSnapshot | null;
  signal?: AbortSignal;
}): Promise<Response> {
  const req = normalize(input.body);
  if (!req.turns.length) {
    return new Response(frame({ errorAr: "مفيش رسالة تتبعت." }) + frame({ done: true }), {
      status: 200,
      headers: sseHeaders(),
    });
  }
  for (const attachment of req.attachments) {
    if ((attachment.kind === "pdf" || attachment.kind === "image") && attachment.dataBase64) {
      const approx = Math.floor((attachment.dataBase64.length * 3) / 4);
      if (approx > MAX_PDF_BYTES) {
        return new Response(
          frame({ errorAr: `الملف ${attachment.name} أكبر من المسموح (٦ ميجا).` }) + frame({ done: true }),
          { status: 200, headers: sseHeaders() },
        );
      }
    }
  }

  if (input.env.GEMINI_API_KEY) {
    try {
      return await streamFromGemini(req, input.snapshot, input.env, input.signal);
    } catch {
      return new Response(
        frame({ errorAr: "مش قادر أوصل للموديل دلوقتي. جرب تاني." }) + frame({ done: true, model: null }),
        { status: 200, headers: sseHeaders() },
      );
    }
  }
  return respondWithWorkersAi(req, input.snapshot, input.env);
}

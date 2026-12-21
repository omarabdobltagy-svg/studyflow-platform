import { num } from "./format";

export function formatLessonsCount(n: number): string {
  if (n <= 0) return "0 دروس";
  if (n === 1) return "درس واحد";
  if (n === 2) return "درسين";
  if (n <= 10) return `${arDigits(n)} دروس`;
  return `${arDigits(n)} درس`;
}

export const AR_WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"] as const;
const AR_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
] as const;

/**
 * The name every screen already imports, but the rule changed: the whole app
 * prints Latin digits (0-9). Formatting lives in one place now (./format), so a
 * single screen can never drift back to another numeral system on its own.
 */
export function arDigits(input: string | number): string {
  return num(input);
}

/**
 * A lesson or unit title as the student reads it. Titles come from the
 * catalogue, and some carry Latin digits («ثورة 23 يوليو»); the app prints one
 * numbering system, so the conversion happens here, at render, once.
 */
export function arTitle(text: string | null | undefined): string {
  return text ? num(text) : "";
}

export function formatArabicDateParts(dateIso: string): { weekday: string; dayMonth: string; full: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateIso);
  if (!m) return { weekday: "", dayMonth: dateIso, full: dateIso };
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
  const weekday = AR_WEEKDAYS[d.getUTCDay()] ?? "";
  const dayNum = arDigits(d.getUTCDate());
  const month = AR_MONTHS[d.getUTCMonth()] ?? "";
  return { weekday, dayMonth: `${dayNum} ${month}`, full: `${weekday} ${dayNum} ${month}` };
}

/**
 * One stamp for the whole product: Cairo wall-clock, 24 hours, Arabic-Indic
 * digits. A change made at 03:17 must read 03:17, not 01:17 UTC.
 */
export function formatArabicTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const month = AR_MONTHS[Number(get("month")) - 1] ?? "";
  return `${arDigits(get("day"))} ${month} · ${arDigits(get("hour").padStart(2, "0"))}:${arDigits(get("minute").padStart(2, "0"))}`;
}

export const AR = {
  brand: {
    name: "مِحور",
    seedTag: "بيانات تجريبية",
    officialTag: "منهج الوزارة",
    logoAlt: "شعار مِحور MEHWAR",
  },
  nav: {
    workflow: "المحور",
    week: "الأسبوع",
    year: "السنة",
    teachers: "المدرسين",
    exams: "الامتحانات",
    progress: "التقدّم",
    changes: "التغييرات",
    settings: "الإعدادات",
    more: "المزيد",
    navLabelDesktop: "التنقل الرئيسي",
    navLabelBottom: "التنقل السفلي",
    moreTitle: "باقي الأقسام",
    moreSubtitle: "الأدوات والتحكم وإعدادات الخطة",
    themeToLight: "حوّل للوضع الفاتح",
    themeToDark: "حوّل للوضع الداكن",
    close: "إغلاق",
    navItems: {
      examsDesc: "المواعيد المؤكدة والمتوقعة ونطاق كل امتحان",
      progressDesc: "الوقت الفعلي مقابل المتوقع والتغطية",
      changesDesc: "سجل قرارات الخطة مع إمكانية التراجع",
      settingsDesc: "الوضع والميزانية والذاكرة وإعادة الأسئلة",
    },
  },
  states: {
    emptyTitle: "لسه مفيش خطة",
    emptyAction: "يلا نبدأ",
    errorTitle: "ما قدرناش نحمّل البيانات دلوقتي",
    errorRetry: "جرّب تاني",
    offlineTitle: "مفيش اتصال بالنت",
    offlineDetail: (stamp: string) => `بتشوف نسخة محفوظة من خطتك — آخر تحديث ${stamp}`,
    offlineDetailNoStamp: "بتشوف نسخة محفوظة من خطتك على الجهاز",
    loadingLabel: "بنجهّز خطتك",
  },
  confidence: {
    confirmed: "مؤكد",
    probable: "غالبًا",
    unconfirmed: "مش مؤكد لسه",
  },
  workflow: {
    screenTitle: "النهارده",
    emptyBody: "جاوب على 6 أسئلة قصيرة في أقل من دقيقة ونرتّبلك خطة هادية على مقاس وقتك",
    dayDoneTitle: "خلصت اللي عليك النهارده",
    dayDoneSub: "ارتاح، ودي أول خطوة لبكرة لو حابب تشوفها بدري",
    dayDoneNextBtn: "شوف بكرة",
    morePrevious: (n: number) => `و${arDigits(n)} كمان`,
    statusReady: "الحالة: متاح دلوقتي",
    statusOverdue: "الحالة: خطوة مؤجلة محتاجة قرار",
    statusNeedsExplain: "الحالة: محتاجة توضيح أو مصدر أنسب",
    whyPrefix: "ليه؟",
    startBtn: "ابدأ",
    openSheetBtn: "التفاصيل",
    nextFocusLabel: "اللي جاي بعد كده",
    prevNodeAria: "رجوع للخطوة السابقة",
    nextNodeAria: "انتقال للخطوة الجاية",
    taskModeHint: "مهمة النهارده",
    minuteUnit: "د",
    minutesFull: "دقيقة",
    ofText: "من",
    todayLoadSuffix: "النهارده",
    scheduledTodayLabel: "مجدول النهارده",
    withinCapHint: "ضمن الميزانية المرنة",
    partBadge: (idx: number, total: number) => `الجزء\u00A0${arDigits(idx)} من ${arDigits(total)}`,
    overdueAction: "أجّلها ليوم فاضي",
    desktopRailTitle: "ملخص الخطوة الحالية",
    railScoreCaption: "تقييم ملاءمة المصدر",
    railDoneLabel: "خلص النهارده",
    railActiveLabel: "الخطوة الحالية",
    railNextLabel: "اللي جاي",
    railTaskNote: "الخطة بالمهمة: خطوة النهاردة، من غير ساعة.",
    desktopWhyBtn: "ليه المصدر ده؟",
    railWhyCaption: "ليه الخطوة دي النهاردة",
  },
  nodeOpen: {
    title: "تفاصيل الخطوة",
    teacherLabel: "المدرس",
    watchLabels: {
      opened: "اتفتحت يوم",
      completed: "المحاضرة اتخلصت",
      unknown: "حالة المحاضرة على المنصة مش معروفة",
    },
    platformLabels: {
      youtube: "يوتيوب",
      telegram: "تليجرام",
      center: "سنتر",
      book: "كتاب المادة",
      other: "مصدر خارجي",
    },
    estimateLabel: "المدة المتوقعة",
    reasonLabel: "سبب الاختيار",
    lessonsLabel: "الدروس المغطاة",
    doneBtn: "خلصت",
    laterBtn: "بعدين",
    whySourceBtn: "ليه المصدر ده؟",
    openLinkNote: "مراجعة التقييم والبدائل في خطوتين",
  },
  whySheet: {
    title: "ليه المصدر ده؟",
    scoreOutOf: "من 100",
    vsText: "مقابل",
    criteriaHeading: "معايير الاختيار",
    alternativesHeading: "المصادر البديلة ولماذا استُبعدت",
    chosenLegend: "المصدر المختار",
    altLegend: "أقرب بديل",
    chosenShort: "المختار",
    altShort: "البديل",
    emptyAlt: "ده المصدر الوحيد المفتوح والمطابق لمنهجك دلوقتي",
    dayLoadHeading: "توزيع حمل اليوم",
    dayLoadSummary: (used: number, cap: number) =>
      `مجموع الخطوات المجدولة ${arDigits(used)} دقيقة من أصل ميزانيتك (${arDigits(cap)} دقيقة)`,
    subjectCoverageSummary: (cov: number, total: number, actMin: number) =>
      `غطّيت ${arDigits(cov)} من ${formatLessonsCount(total)} في المادة دي بإجمالي ${arDigits(actMin)} دقيقة مذاكرة مسجلة`,
    day14Summary: (act: number, est: number) =>
      `ذاكرت ${arDigits(act)} دقيقة فعليًا مقابل ${arDigits(est)} دقيقة في ميزانية اليوم ده`,
  },
  coreQuestion: {
    title: "نقطة محتاجة تأكيد واحد",
    dismiss: "أقفل من غير تغيير",
  },
  week: {
    screenTitle: "الأسبوع",
    emptyBody: "خطة الأسبوع هتظهر هنا أول ما تبدأ الأسئلة القصيرة",
    bufferLabel: "يوم احتياطي",
    examRowLabel: "امتحان",
    noItemsInDay: "يوم فاضي للراحة أو المراجعة الخفيفة",
    withinFlexAllowance: "ضمن هامش المرونة",
    onTargetBudget: "في حدود الميزانية",
    fullWeekHeading: "تفاصيل أيام الأسبوع",
    overviewAria: "ملخص أيام الأسبوع السبعة",
    dayLoadAria: (used: number, cap: number) => `${arDigits(used)} من ${arDigits(cap)} دقيقة — اضغط لمعرفة التوزيع`,
  },
  year: {
    screenTitle: "السنة",
    approxNote: "ميعاد الامتحان لسه تقريبي، فالمدى أوسع شوية",
    studentPrefix: "إنت هنا",
    expectedPrefix: "المفروض",
    teachersPrefix: "المدرسين وصلوا",
    sourcePrefix: "المصدر",
    lessonsUnit: "دروس",
    unknownExpected: "مكانك المتوقع مش معروف لسه",
    aheadNote: "إنت سابق المدى المتوقع بهدوء",
    planPositionLabel: "مكانك في خطة السنة",
    expectedRangeLabel: "المدى المتوقع في خطة السنة",
    todayOnTrack: (month: string, left: number) =>
      `النهاردة في ${month} في التقويم · فاضل ${arDigits(left)} شهور على آخر السنة`,
    railWhyCaption: "ليه الخطوة دي النهاردة",
    planMonthsNote:
      "الشهور اللي جنب كل مادة هي خطة المدرسة للسنة الدراسية — مش تاريخ النهاردة.",
    detailTitle: "تفاصيل وحدات المادة",
    unitsBtn: "الوحدات",
    subjectTapAria: (name: string) => `عرض تفاصيل وحدات ${name}`,
    totalLessonsLabel: (n: number) => `إجمالي المنهج: ${formatLessonsCount(n)}`,
    chapterProgress: (cov: number, total: number) => `خلصت ${arDigits(cov)} من ${formatLessonsCount(total)}`,
    emptyBody: "أول ما تختار موادك، خريطة السنة هتظهر هنا",
  },
  teachers: {
    screenTitle: "المدرسين",
    filterAria: "فلترة إعلانات المدرسين",
    filterAll: "الكل",
    filterQuestion: "محتاج سؤال",
    filterEntered: "دخلت الخطة",
    kindLabels: {
      postponement: "أجّل",
      time_change: "غيّر الميعاد",
      review_published: "نزّل مراجعة",
      exam: "امتحان",
    },
    enteredPlan: "دخلت الخطة",
    notEnteredPlan: "مدخلتش الخطة",
    needsConfirmCta: "محتاجين نتأكد منك",
    openQuestionBtn: "جاوب لتأكيد المعلومة",
    detailTitle: "تفاصيل الإعلان والقرار",
    originalQuoteLabel: "نص الإعلان كما نُشر",
    linkedDecisionLabel: "أثره على خطتك",
    noDecisionYet: "لسه مدخلش الخطة لحد ما المعلومة تتأكد",
    emptyBody: "مفيش إعلانات من مدرسينك مسجلة دلوقتي",
    emptyFiltered: "مفيش عناصر مطابقة للفلتر ده",
  },
  exams: {
    screenTitle: "الامتحانات",
    confirmedGroup: "امتحانات مؤكدة",
    expectedGroup: "امتحانات متوقعة",
    typeLabels: {
      monthly: "امتحان شهري",
      final: "امتحان نهاية السنة",
      quiz: "اختبار قصير",
    },
    sourceLabel: "المصدر",
    scopeLabel: "الدروس اللي في الامتحان",
    scopeCountLabel: (n: number) => `الدروس اللي في الامتحان · ${formatLessonsCount(n)}`,
    lessonsCountSuffix: "دروس في النطاق",
    approxDate: "تقريبًا",
    emptyGroupConfirmed: "لسه مفيش امتحان بميعاد رسمي مؤكد",
    emptyGroupExpected: "مفيش امتحانات متوقعة متسجلة حاليًا",
    originOfficial: "امتحان رسمي / مدرسة",
    originPlatform: "امتحان المنصة",
    originExpected: "متوقع",
    emptyOriginOfficial: "مفيش امتحان رسمي أو مدرسة بميعاد مؤكد لحد دلوقتي",
    emptyOriginPlatform: "مفيش امتحان منصة بميعاد لحد دلوقتي",
    emptyOriginExpected: "مفيش توقعات مسجلة دلوقتي",
    expectedNoWeight:
      "مش محسوب في ترتيب أولوياتك لحد ما يتأكد. لو عارف تاريخه، اكتبه في «تاريخ امتحانك» فوق وهيتحسب.",
    yearEndGroup: "امتحان نهاية السنة",
    yearEndWindow: "الميعاد العام",
    yearEndNotConfirmed: "مش مؤكد رسميًا",
    paperDateUnknown: "ميعاد الورقة مش معروف",
    scopeEmpty: "مفيش دروس محددة للامتحان ده لسه",
    groupCount: (n: number) => (n === 1 ? "امتحان واحد" : n === 2 ? "امتحانين" : n <= 10 ? `${arDigits(n)} امتحانات` : `${arDigits(n)} امتحان`),
    yearEndNote: "ده امتحان واحد لكل المواد، مش امتحان مادة لوحدها.",
    emptyTitle: "مفيش امتحانات مسجلة",
    emptyBody: "أول ما يتحدد امتحان شهري أو نهائي هيظهر هنا مع دروسه",
  },
  changes: {
    screenTitle: "التغييرات",
    planSection: "قرارات الخطة",
    emptyTitle: "مفيش تغييرات لسه",
    emptyBody: "أول ما الخطة تتعدل — لوحدها أو بإيدك — كل تعديل هيظهر هنا، وتقدر ترجع عنه خلال 24 ساعة.",
    autonomousTag: "الخطة اتعدلت لوحدها",
    manualTag: "إنت عدّلتها",
    ackBtn: "تمام",
    undoBtn: "تراجع",
    undoWindowHint: "متاح التراجع خلال 24 ساعة",
  },
  progress: {
    screenTitle: "التقدّم",
    chartTitle: "الدقائق الفعلية مقابل المتوقعة — آخر 14 يوم",
    chartAria: "مخطط الدقائق الفعلية مقابل المتوقعة لآخر 14 يوم",
    dayBarAria: (date: string, act: number, est: number) =>
      `يوم ${arDigits(date)}: الفعلي ${arDigits(act)} دقيقة والمتوقع ${arDigits(est)} دقيقة`,
    dayDetailsHeading: "تفاصيل الأيام الأخيرة",
    actualLabel: "الفعلي",
    estimatedLabel: "المتوقع",
    bySubjectHeading: "التغطية حسب المادة",
    emptyBody: "أول ما تخلص جلسة مذاكرة واحدة، رسم التقدّم هيبدأ يظهر هنا",
    subjectLessons: (c: number, t: number) => `${arDigits(c)} من ${formatLessonsCount(t)}`,
  },
  settings: {
    screenTitle: "الإعدادات",
    planSection: "الخطة",
    lookSection: "الشكل",
    paletteHeading: "الألوان",
    paletteHint:
      "الافتراضي: أدوات. الاختيار بيتحفظ على الجهاز، والفاتح والغامق بيمشي مع إعداد الجهاز لحد ما تغيّره من هنا.",
    palettes: {
      paper: { label: "ورق", note: "هادئ وخفيف" },
      instrument: { label: "أدوات", note: "دقيق وواضح" },
      editorial: { label: "مجلة", note: "دافئ وحيوي" },
    },
    metricHeading: "طريقة الخطة والتقدم",
    metricTask: "بالمهمة",
    metricTime: "بالوقت",
    metricTaskNote: "خطوة واحدة واضحة كل يوم، والتقدم بعدد اللي خلصته",
    metricTimeNote: "ميزانية دقايق كل يوم، والتقدم بالدقايق",
    metricHint:
      "الافتراضي: بالمهمة. الاختيار ده بيحدد شكل الخطة وطريقة قياس التقدم في كل الشاشات. تغطية المنهج نسبة مستقلة مش بتتأثر.",
    modeHeading: "طريقة الخطة",
    modeTime: "بالوقت",
    modeTask: "بالمهمة",
    modeTimeDesc: "بتوزّع شغلك على قد ميزانية دقايق ثابتة في اليوم",
    modeTaskDesc: "خطوة واحدة واضحة كل يوم من غير ضغط عدّاد",
    capHeading: "الوقت المتاح كل يوم",
    capOptions: {
      "30": "30 دقيقة",
      "45": "45 دقيقة",
      "60": "60 دقيقة",
      variable: "مش ثابت",
      shifts: "نظام الشفتات",
      split: "ساعتين متقطعين",
      after_school: "بعد المدرسة بس",
      weekend: "ويك إند مكثف",
    },
    capNotes: {
      shifts: "شفت مشاريع، شفت دراسة، شفت شغل",
      split: "ساعة قبل الضهر وساعة بالليل",
      after_school: "كله بعد ما ترجع من المدرسة",
      weekend: "الويك إند فيه وقت أكتر",
    },
    intensityHeading: "كثافة الخطة",
    intensityNote: "كل ما زوّدت الرقم، كل ما الخطة بقت أكتر. 3 هي المتوازنة",
    intensityOptions: {
      "1": "خفيفة جدًا",
      "2": "خفيفة",
      "3": "متوازنة",
      "4": "مشدودة شوية",
      "5": "كثيفة",
      "6": "كثيفة جدًا",
    },
    windowHeading: "وقت البداية المفضل",
    windowOptions: {
      morning: "الصبح",
      afternoon: "بعد الضهر",
      night: "بالليل",
    },
    themeHeading: "شكل الشاشة",
    themeDark: "داكن",
    themeLight: "فاتح",
    themeContrast: "تباين عالي",
    teachersHeading: "مدرّسين المواد",
    memoryHeading: "الذاكرة المحفوظة",
    memoryEmpty: "مفيش عناصر محفوظة حاليًا في الذاكرة",
    memoryExpiresPrefix: "تنتهي",
    memoryDelete: "امسح",
    memoryConfirmTitle: "تأكيد مسح من الذاكرة",
    memoryConfirmDesc: "العنصر ده هيتمسح من الذاكرة نهائيًا، ومش هيأثر على الدروس اللي خلصتها قبل كده",
    memoryConfirmBtn: "أيوه، امسح",
    memoryCancelBtn: "رجوع",
    restartInterviewBtn: "إعادة الأسئلة",
    restartHint: "ترجع للأسئلة الستة من الأول، وإجاباتك القديمة تتلغى",
  },
  interview: {
    editorialEyebrow: "البكالوريا المصرية · المسار الهندسي وعلوم الحاسب",
    editorialHeadline: "خطوة واحدة واضحة كل يوم.",
    editorialCardTitle: "فكرة SIE بسيطة",
    editorialCardBody: "بترتّب خطتك حوالين حصص مدرسينك وامتحاناتك الحقيقية، وتشيل عنك حيرة تبدأ بإيه النهارده.",
    editorialStat1Value: "45 د",
    editorialStat1Label: "ميزانية بداية هادية",
    editorialStat2Value: "4",
    editorialStat2Label: "مواد مترابطة في المسار",
    previewBadge: "معاينة خطوة النهارده",
    previewFallbackTitle: "مراجعة البلاغة والتشبيه",
    previewFallbackSource: "محمد صلاح · 40 دقيقة",
    editorialCta: "يلا نبدأ",
    resumeCta: "كمّل الأسئلة",
    sheetTitle: "إعداد خطتك السريع",
    sheetProgress: (step: number, total: number) => `${arDigits(step)} من ${arDigits(total)}`,
    provisionalHint: "تقدر تقفل في أي وقت وهنجهّز خطة مبدئية فورًا",
    skipBtn: "تخطّى",
    backBtn: "السابق",
    finishBtn: "اعمل الخطة",
    preparingText: "بنجهّز خطتك…",
    steps: {
      s1Title: "أقرب امتحان إمتى؟",
      s1Choices: [
        { id: "2026-12-24", label: "خلال أسبوعين (الخميس 24 ديسمبر)" },
        /* من الخريطة الزمنية للوزارة 2026-2027: امتحانات الترم الأول لصفوف
           النقل 9–14 يناير 2027. التاريخ القديم كان تخمينًا قبل 9 يناير. */
        { id: "2027-01-09", label: "امتحانات الترم الأول (تبدأ 9 يناير)" },
        { id: "none", label: "مفيش امتحان محدد دلوقتي" },
      ],
      s2Title: "كام دقيقة تقدر تديها للمذاكرة بجد في اليوم؟",
      s2Choices: [
        { id: "30", label: "30 دقيقة — بداية خفيفة وثابتة" },
        { id: "45", label: "45 دقيقة — التوازن الافتراضي" },
        { id: "60", label: "60 دقيقة — جلسة كاملة كل يوم" },
        { id: "variable", label: "وقتي مش ثابت حسب اليوم" },
      ],
      s3Title: "تحب الخطة تمشي بالوقت ولا بالمهمة؟",
      s3Choices: [
        { id: "time", label: "بالوقت — نقسّم اليوم على ميزانية الدقايق ولو خطوة طويلة تتقسم" },
        { id: "task", label: "بالمهمة — خطوة واحدة في اليوم تخلصها على راحتك من غير ساعة" },
      ],
      s4Title: "بتبدأ مذاكرة إمتى في العادي؟",
      s4Choices: [
        { id: "morning", label: "الصبح — قبل الزحمة" },
        { id: "afternoon", label: "بعد الضهر — بعد المدرسة والدروس" },
        { id: "night", label: "بالليل — قبل ما النوم يبدأ" },
      ],
      s5Title: "اخترت مدرسينك في المسار الهندسي؟",
      s5Choices: [
        { id: "default_teachers", label: "أيوه، اعتمد المدرسين الأساسيين (صلاح، صبحي، غنيم، خالد أشرف)" },
        { id: "alt_teachers", label: "استخدم الشروحات البديلة لو نقطة وقفت معايا" },
      ],
      s6Title: "إيه أكتر حاجة ممكن توقفك في يوم عادي؟ (اختياري)",
      s6Choices: [
        { id: "after_11pm", label: "التركيز بيقل بعد الساعة 11 بالليل" },
        { id: "school_load", label: "زحمة مواعيد المدرسة والدروس في نص الأسبوع" },
        { id: "none_blocker", label: "مفيش عائق ثابت دلوقتي" },
      ],
    },
  },
} as const;

/**
 * Arabic counts are not "number + word". Two is a dual form, 3-10 take the
 * plural, 11 and up go back to the singular. Every counter uses this.
 */
export function arCount(n: number, forms: { zero?: string; one: string; two: string; few: string; many: string }): string {
  if (n === 0) return forms.zero ?? forms.many;
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n <= 10) return `${arDigits(n)} ${forms.few}`;
  return `${arDigits(n)} ${forms.many}`;
}

export const AR_LESSON = {
  zero: "ولا درس",
  one: "درس واحد",
  two: "درسان",
  few: "دروس",
  many: "درس",
} as const;

export const AR_CARD = { zero: "ولا كارت", one: "كارت واحد", two: "كارتين", few: "كروت", many: "كارت" };

/** أرقام عربية-هندية جوه أي نص (عنوان درس، لِيبل، اسم مادة). التحويل وقت
    العرض بس — الداتا والبحث بيفضلوا بالأرقام اللاتينية. */
export function arText(text: string): string {
  return text.replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

/**
 * مجموع اليوم بالساعة، مش بالدقيقة: «ساعة وربع» · «ساعة وتلت» · «ساعة ونص» ·
 * «ساعة وتلات أرباع». الباقي بيتقرّب لأقرب واحد من دول (٠/١٥/٢٠/٣٠/٤٥ دقيقة)،
 * فمفيش «ساعة و٢٠ دقيقة» ولا «١.٢٥ ساعة».
 *
 * مهمة واحدة تفضل بالدقايق — دي حاجة تانية.
 */
/**
 * المجموع بالدقيقة، من غير تقريب. `hoursAr` بتقرّب لأقرب ربع ساعة، فمجموع
 * ٦٩١ دقيقة بيتكتب «١١ ساعة ونص» (٦٩٠) — والكروت تحت بتقول ٦٩١. رقمين لنفس
 * الحاجة معناهم إن واحد منهم غلط. الهيدر بياخد الرقم الصحيح.
 */
export function exactMinutesAr(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${num(total)} دقيقة`;
  const whole = Math.floor(total / 60);
  const rest = total - whole * 60;
  const head = whole === 1 ? "ساعة" : whole === 2 ? "ساعتين" : whole <= 10 ? `${num(whole)} ساعات` : `${num(whole)} ساعة`;
  return rest ? `${head} و${num(rest)} دقيقة` : head;
}

export function hoursAr(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const whole = Math.floor(total / 60);
  const rest = total - whole * 60;
  const steps: { at: number; word: string }[] = [
    { at: 0, word: "" },
    { at: 15, word: "وربع" },
    { at: 20, word: "وتلت" },
    { at: 30, word: "ونص" },
    { at: 45, word: "وتلات أرباع" },
  ];
  const nearest = steps.reduce((best, step) => (Math.abs(step.at - rest) < Math.abs(best.at - rest) ? step : best), steps[0]);
  const carry = whole + (nearest.at === 0 && rest >= 53 ? 1 : 0);
  const word = nearest.at === 0 && rest >= 53 ? "" : nearest.word;

  if (carry === 0) {
    if (word === "وربع") return "ربع ساعة";
    if (word === "وتلت") return "تلت ساعة";
    if (word === "ونص") return "نص ساعة";
    if (word === "وتلات أرباع") return "تلات أرباع الساعة";
    return "صفر";
  }
  const head = carry === 1 ? "ساعة" : carry === 2 ? "ساعتين" : carry <= 10 ? `${num(carry)} ساعات` : `${num(carry)} ساعة`;
  return word ? `${head} ${word}` : head;
}

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/catalog.ts
var BASE_CREATED = "2026-09-15T08:00:00.000Z";
var CURRICULUM_VERSION = "BAC_2027_P1_V2";
var CATALOG_SUBJECTS = [
  {
    id: "ARB_G2_BAC",
    nameAr: "اللغة العربية",
    responsibleTeacherIds: ["T_AR_MOHAMED_SALAH", "T_AR_REDA_FAROUK", "T_AR_MOHAMED_TAREK"],
    lessonCount: 9,
    examWeight: null,
    // never guessed
    source: "كتالوج البكالوريا المصرية الرسمي — الجزء الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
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
    version: 1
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
    version: 1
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
    version: 1
  }
];
var CATALOG_TEACHERS = [
  {
    id: "T_AR_MOHAMED_SALAH",
    nameAr: "أ. محمد صلاح",
    brandName: "بسطتهالك",
    subjectId: "ARB_G2_BAC",
    channels: [
      { platform: "youtube", label: "قناة بسطتهالك — يوتيوب" },
      { platform: "telegram", label: "مجموعة تليجرام العربي" }
    ],
    publishingRhythm: "محاضرة كل سبت ومراجعة شهرية",
    reliabilityLevel: 92,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 92,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "T_AR_REDA_FAROUK",
    nameAr: "أ. رضا الفاروق",
    brandName: "اللغة العربية للثانوية",
    subjectId: "ARB_G2_BAC",
    channels: [{ platform: "youtube", label: "منصة أ. رضا الفاروق" }],
    publishingRhythm: "حصص أسبوعية وشروحات نحوية بديلة",
    reliabilityLevel: 88,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 88,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "T_AR_MOHAMED_TAREK",
    nameAr: "أ. محمد طارق",
    brandName: "تبسيط البلاغة والنحو",
    subjectId: "ARB_G2_BAC",
    channels: [{ platform: "youtube", label: "قناة أ. محمد طارق" }],
    publishingRhythm: "مراجعات وحصص تأسيس أسبوعية",
    reliabilityLevel: 84,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 84,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "T_EN_AHMED_SOBHY",
    nameAr: "أ. أحمد صبحي",
    brandName: "إنجليزي البكالوريا",
    subjectId: "ENG1_G2_BAC",
    channels: [
      { platform: "youtube", label: "قناة أ. أحمد صبحي" },
      { platform: "telegram", label: "قناة متابعة الوحدات" }
    ],
    publishingRhythm: "شرح وحدات أسبوعي + مراجعة قواعد",
    reliabilityLevel: 90,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 90,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "T_EN_MAHMOUD_RADWAN",
    nameAr: "أ. محمود رضوان",
    brandName: "تأسيس الإنجليزية",
    subjectId: "ENG1_G2_BAC",
    channels: [{ platform: "youtube", label: "قناة أ. محمود رضوان" }],
    publishingRhythm: "شروحات بديلة للقواعد والمفردات",
    reliabilityLevel: 85,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 85,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "T_HIS_AHMED_GHONIEM",
    nameAr: "أ. أحمد غنيم",
    brandName: "التاريخ للبكالوريا",
    subjectId: "HIS_G2_BAC",
    channels: [{ platform: "youtube", label: "قناة أ. أحمد غنيم" }],
    publishingRhythm: "درس كل أسبوع ومراجعة وحدة",
    reliabilityLevel: 89,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 89,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "T_HIS_AHMED_ADEL",
    nameAr: "أ. أحمد عادل",
    brandName: "تبسيط التاريخ",
    subjectId: "HIS_G2_BAC",
    channels: [{ platform: "youtube", label: "قناة أ. أحمد عادل" }],
    publishingRhythm: "خرائط ذهنية وشرح بديل",
    reliabilityLevel: 84,
    approved: true,
    source: "دليل المدرسين الموثق",
    confidence: 84,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "T_PROG_KHALED_ASHRAF",
    nameAr: "م. خالد أشرف",
    brandName: "برمجة بكالوريا",
    subjectId: "PROG_AI_G2_BAC",
    channels: [
      { platform: "youtube", label: "قناة برمجة بكالوريا — يوتيوب" },
      { platform: "telegram", label: "جروب أسئلة البرمجة" }
    ],
    publishingRhythm: "درس أسبوعي + مراجعة فصل",
    reliabilityLevel: 93,
    approved: true,
    source: "فهرس برمجة بكالوريا الموثق",
    confidence: 93,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "T_PROG_ANAS_AHMED",
    nameAr: "د. أنس أحمد",
    brandName: "منصة أساسيات البرمجة",
    subjectId: "PROG_AI_G2_BAC",
    channels: [{ platform: "youtube", label: "شروحات د. أنس أحمد" }],
    publishingRhythm: "تطبيقات عملية وشرح بديل",
    reliabilityLevel: 88,
    approved: true,
    source: "فهرس البرمجة الموثق",
    confidence: 88,
    created_at: BASE_CREATED,
    version: 1
  }
];
var CATALOG_LESSONS = [
  // اللغة العربية — 9 دروس موثقة (الجزء الأول)
  {
    id: "ARB_U1_L1",
    subjectId: "ARB_G2_BAC",
    chapterTitle: "العلم والضمير",
    titleAr: "العلم بين القانون والضمير",
    order: 1,
    prerequisites: [],
    sourceIds: ["SRC_ARB_U1_LEC60", "SRC_ARB_U1_ALT60", "SRC_ARB_U1_REV40"],
    source: "كتاب اللغة العربية — الوحدة الأولى",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ARB_U1_L2",
    subjectId: "ARB_G2_BAC",
    chapterTitle: "العلم والضمير",
    titleAr: "الخلق جوهر الفضيلة",
    order: 2,
    prerequisites: ["ARB_U1_L1"],
    sourceIds: ["SRC_ARB_U1_LEC60", "SRC_ARB_U1_ALT60", "SRC_ARB_U1_REV40"],
    source: "كتاب اللغة العربية — الوحدة الأولى",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ARB_U1_L3",
    subjectId: "ARB_G2_BAC",
    chapterTitle: "العلم والضمير",
    titleAr: "العلم نور — نص شعري",
    order: 3,
    prerequisites: ["ARB_U1_L2"],
    sourceIds: ["SRC_ARB_U1_LEC60", "SRC_ARB_U1_ALT60", "SRC_ARB_U1_REV40"],
    source: "كتاب اللغة العربية — الوحدة الأولى",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ARB_U2_L1",
    subjectId: "ARB_G2_BAC",
    chapterTitle: "سلطان الكلمة الرقمية",
    titleAr: "الأسماء الخمسة والممنوع من الصرف",
    order: 4,
    prerequisites: ["ARB_U1_L1"],
    sourceIds: ["SRC_ARB_U2_LEC60", "SRC_ARB_U2_ALT45", "SRC_ARB_U2_REV40"],
    source: "كتاب اللغة العربية — الوحدة الثانية",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ARB_U2_L2",
    subjectId: "ARB_G2_BAC",
    chapterTitle: "سلطان الكلمة الرقمية",
    titleAr: "الإيجاز والإطناب في البلاغة",
    order: 5,
    prerequisites: ["ARB_U2_L1"],
    sourceIds: ["SRC_ARB_U2_LEC60", "SRC_ARB_U2_ALT45", "SRC_ARB_U2_REV40"],
    source: "كتاب اللغة العربية — الوحدة الثانية",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ARB_U2_L3",
    subjectId: "ARB_G2_BAC",
    chapterTitle: "سلطان الكلمة الرقمية",
    titleAr: "بين الذوق والعقل — نصوص",
    order: 6,
    prerequisites: ["ARB_U2_L2"],
    sourceIds: ["SRC_ARB_U2_LEC60", "SRC_ARB_U2_REV40"],
    optionalDepth: true,
    source: "كتاب اللغة العربية — الوحدة الثانية",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ARB_U3_L1",
    subjectId: "ARB_G2_BAC",
    chapterTitle: "الإنسان وكرامته",
    titleAr: "حقوق الإنسان والحرية الفكرية",
    order: 7,
    prerequisites: ["ARB_U2_L1"],
    sourceIds: ["SRC_ARB_U3_LEC50"],
    source: "كتاب اللغة العربية — الوحدة الثالثة",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ARB_U3_L2",
    subjectId: "ARB_G2_BAC",
    chapterTitle: "الإنسان وكرامته",
    titleAr: "النعت والبدل والعطف — نحو",
    order: 8,
    prerequisites: ["ARB_U2_L1"],
    sourceIds: ["SRC_ARB_U3_LEC50"],
    source: "كتاب اللغة العربية — الوحدة الثالثة",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ARB_U3_L3",
    subjectId: "ARB_G2_BAC",
    chapterTitle: "الإنسان وكرامته",
    titleAr: "يا أخي الإنسان — مراجعة أدب وبلاغة",
    order: 9,
    prerequisites: ["ARB_U3_L1", "ARB_U3_L2"],
    sourceIds: ["SRC_ARB_U3_LEC50"],
    optionalDepth: true,
    source: "كتاب اللغة العربية — الوحدة الثالثة",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  // اللغة الإنجليزية — فهرس معرّب واضح للطالب بدون نصوص إنجليزية مخالفة
  {
    id: "ENG_U1_L1",
    subjectId: "ENG1_G2_BAC",
    chapterTitle: "الوحدة الأولى",
    titleAr: "الوحدة 1: مفردات وسائل التواصل والحياة اليومية",
    order: 1,
    prerequisites: [],
    sourceIds: ["SRC_ENG_U1_LEC45", "SRC_ENG_U1_REV35"],
    source: "فهرس الإنجليزية المقرر",
    confidence: 92,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ENG_U2_L1",
    subjectId: "ENG1_G2_BAC",
    chapterTitle: "الوحدة الثانية",
    titleAr: "الوحدة 2: قواعد الوقت والنشاط اليومي",
    order: 2,
    prerequisites: ["ENG_U1_L1"],
    sourceIds: ["SRC_ENG_U2_LEC40"],
    source: "فهرس الإنجليزية المقرر",
    confidence: 92,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ENG_U3_L1",
    subjectId: "ENG1_G2_BAC",
    chapterTitle: "الوحدة الثالثة",
    titleAr: "الوحدة 3: صياغة الماضي والتعبير التاريخي",
    order: 3,
    prerequisites: ["ENG_U2_L1"],
    sourceIds: ["SRC_ENG_U3_LEC45", "SRC_ENG_U3_ALT40"],
    source: "فهرس الإنجليزية المقرر",
    confidence: 92,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ENG_U4_L1",
    subjectId: "ENG1_G2_BAC",
    chapterTitle: "الوحدة الرابعة",
    titleAr: "الوحدة 4: اختيارات الاستهلاك والوعي الرقمي",
    order: 4,
    prerequisites: ["ENG_U3_L1"],
    sourceIds: ["SRC_ENG_U4_LEC45", "SRC_ENG_U4_ALT40"],
    source: "فهرس الإنجليزية المقرر",
    confidence: 92,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "ENG_STORY_1",
    subjectId: "ENG1_G2_BAC",
    chapterTitle: "القصة المقررة",
    titleAr: "القصة المقررة: الفصل الأول والثاني",
    order: 5,
    prerequisites: [],
    sourceIds: ["SRC_ENG_STORY_LEC35"],
    optionalDepth: true,
    source: "كتاب القصة المقرر",
    confidence: 92,
    created_at: BASE_CREATED,
    version: 1
  },
  // التاريخ — 6 دروس أساسية من الوحدات 1 إلى 3
  {
    id: "HIS_U1_L1",
    subjectId: "HIS_G2_BAC",
    chapterTitle: "مصر بين الماضي والحاضر",
    titleAr: "بناء الدولة المصرية واستمرارها عبر التاريخ",
    order: 1,
    prerequisites: [],
    sourceIds: ["SRC_HIS_U1_LEC45"],
    source: "كتاب التاريخ — الجزء الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "HIS_U1_L2",
    subjectId: "HIS_G2_BAC",
    chapterTitle: "مصر بين الماضي والحاضر",
    titleAr: "التحولات الكبرى في مصر — العصر الوسيط والحديث",
    order: 2,
    prerequisites: ["HIS_U1_L1"],
    sourceIds: ["SRC_HIS_U1_LEC45", "SRC_HIS_U1_REV35"],
    source: "كتاب التاريخ — الجزء الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "HIS_U2_L1",
    subjectId: "HIS_G2_BAC",
    chapterTitle: "تحولات القوة وبناء الوعي",
    titleAr: "سياسات الاحتلال وصمود الشعب المصري",
    order: 3,
    prerequisites: ["HIS_U1_L2"],
    sourceIds: ["SRC_HIS_U2_LEC45", "SRC_HIS_U2_ALT40"],
    source: "كتاب التاريخ — الجزء الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "HIS_U2_L3",
    subjectId: "HIS_G2_BAC",
    chapterTitle: "تحولات القوة وبناء الوعي",
    titleAr: "ثورة 23 يوليو والهوية الوطنية",
    order: 4,
    prerequisites: ["HIS_U2_L1"],
    sourceIds: ["SRC_HIS_U2_LEC45"],
    optionalDepth: true,
    source: "كتاب التاريخ — الجزء الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  // البرمجة والذكاء الاصطناعي — مسار الهندسة وعلوم الحاسب
  {
    id: "PROG_1_1",
    subjectId: "PROG_AI_G2_BAC",
    chapterTitle: "تكنولوجيا المعلومات والمجتمع",
    titleAr: "تطور تكنولوجيا المعلومات والتحول الاجتماعي",
    order: 1,
    prerequisites: [],
    sourceIds: ["SRC_PROG_1_LEC45", "SRC_PROG_1_REV30"],
    source: "كتاب البرمجة — الفصل الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "PROG_1_2",
    subjectId: "PROG_AI_G2_BAC",
    chapterTitle: "تكنولوجيا المعلومات والمجتمع",
    titleAr: "كيف يعمل الذكاء الاصطناعي والتعلم الآلي",
    order: 2,
    prerequisites: ["PROG_1_1"],
    sourceIds: ["SRC_PROG_1_LEC45", "SRC_PROG_1_ALT40", "SRC_PROG_1_REV30"],
    source: "كتاب البرمجة — الفصل الأول",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "PROG_2_1",
    subjectId: "PROG_AI_G2_BAC",
    chapterTitle: "الأمن السيبراني",
    titleAr: "تقنيات التشفير والمصادقة وأمن الشبكات",
    order: 3,
    prerequisites: ["PROG_1_2"],
    sourceIds: ["SRC_PROG_2_LEC45", "SRC_PROG_2_ALT40"],
    source: "كتاب البرمجة — الفصل الثاني",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "PROG_3_1",
    subjectId: "PROG_AI_G2_BAC",
    chapterTitle: "تطبيقات الويب",
    titleAr: "البنية العامة لتطبيقات الويب وطرق الاتصال",
    order: 4,
    prerequisites: ["PROG_2_1"],
    sourceIds: ["SRC_PROG_3_LEC45", "SRC_PROG_3_ALT40"],
    source: "كتاب البرمجة — الفصل الثالث",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  },
  {
    id: "PROG_4_1",
    subjectId: "PROG_AI_G2_BAC",
    chapterTitle: "تصميم الويب والوسائط",
    titleAr: "تصميم المعلومات وتجربة المستخدم للمواقع",
    order: 5,
    prerequisites: ["PROG_3_1"],
    sourceIds: ["SRC_PROG_4_LEC40"],
    optionalDepth: true,
    source: "كتاب البرمجة — الفصل الرابع",
    confidence: 95,
    created_at: BASE_CREATED,
    version: 1
  }
];
var CATALOG_SOURCES = [
  // اللغة العربية — شرح 60د، شرح بديل 60د، ومراجعة 40د مضغوطة لثلاثة دروس
  {
    id: "SRC_ARB_U1_LEC60",
    kind: "lecture",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_MOHAMED_SALAH",
    teacherName: "أ. محمد صلاح",
    label: "محاضرة الوحدة الأولى كاملة — أ. محمد صلاح",
    lessonIds: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
    actualDurationMin: 60,
    coverageRatio: 1,
    publishDate: "2026-10-12",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة بسطتهالك — يوتيوب",
    confidence: 94,
    created_at: "2026-10-12T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ARB_U1_ALT60",
    kind: "lecture",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_REDA_FAROUK",
    teacherName: "أ. رضا الفاروق",
    label: "شرح بديل للوحدة الأولى — أ. رضا الفاروق",
    lessonIds: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
    actualDurationMin: 55,
    coverageRatio: 0.95,
    publishDate: "2026-11-02",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "منصة أ. رضا الفاروق",
    confidence: 88,
    created_at: "2026-11-02T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ARB_U1_REV40",
    kind: "review",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_MOHAMED_SALAH",
    teacherName: "أ. محمد صلاح",
    label: "مراجعة مضغوطة للوحدة الأولى (40 دقيقة)",
    lessonIds: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
    actualDurationMin: 40,
    coverageRatio: 0.92,
    publishDate: "2026-12-10",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    reviewType: "monthly",
    compressionLevel: "compressed",
    source: "قناة بسطتهالك — مراجعة شهر ديسمبر",
    confidence: 93,
    created_at: "2026-12-10T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ARB_U2_LEC60",
    kind: "lecture",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_MOHAMED_SALAH",
    teacherName: "أ. محمد صلاح",
    label: "شرح النحو والبلاغة — الوحدة الثانية",
    lessonIds: ["ARB_U2_L1", "ARB_U2_L2", "ARB_U2_L3"],
    actualDurationMin: 60,
    coverageRatio: 0.95,
    publishDate: "2026-11-20",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة بسطتهالك — يوتيوب",
    confidence: 94,
    created_at: "2026-11-20T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ARB_U2_ALT45",
    kind: "lecture",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_MOHAMED_TAREK",
    teacherName: "أ. محمد طارق",
    label: "تبسيط الأسماء الخمسة والبلاغة — أ. محمد طارق",
    lessonIds: ["ARB_U2_L1", "ARB_U2_L2"],
    actualDurationMin: 45,
    coverageRatio: 0.9,
    publishDate: "2026-11-25",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة أ. محمد طارق",
    confidence: 86,
    created_at: "2026-11-25T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ARB_U2_REV40",
    kind: "review",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_MOHAMED_SALAH",
    teacherName: "أ. محمد صلاح",
    label: "مراجعة الوحدة الثانية في النحو والبلاغة",
    lessonIds: ["ARB_U2_L1", "ARB_U2_L2", "ARB_U2_L3"],
    actualDurationMin: 40,
    coverageRatio: 0.9,
    publishDate: "2026-12-12",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    reviewType: "monthly",
    compressionLevel: "compressed",
    source: "قناة بسطتهالك — مراجعة",
    confidence: 92,
    created_at: "2026-12-12T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ARB_U3_LEC50",
    kind: "lecture",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_REDA_FAROUK",
    teacherName: "أ. رضا الفاروق",
    label: "شرح الوحدة الثالثة: النعت والبدل والنصوص",
    lessonIds: ["ARB_U3_L1", "ARB_U3_L2", "ARB_U3_L3"],
    actualDurationMin: 50,
    coverageRatio: 0.92,
    publishDate: "2026-12-08",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "منصة أ. رضا الفاروق",
    confidence: 88,
    created_at: "2026-12-08T10:00:00.000Z",
    version: 1
  },
  // الإنجليزية
  {
    id: "SRC_ENG_U1_LEC45",
    kind: "lecture",
    subjectId: "ENG1_G2_BAC",
    teacherId: "T_EN_AHMED_SOBHY",
    teacherName: "أ. أحمد صبحي",
    label: "شرح الوحدة الأولى كاملة — أ. أحمد صبحي",
    lessonIds: ["ENG_U1_L1"],
    actualDurationMin: 45,
    coverageRatio: 1,
    publishDate: "2026-10-08",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة إنجليزي البكالوريا",
    confidence: 90,
    created_at: "2026-10-08T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ENG_U1_REV35",
    kind: "review",
    subjectId: "ENG1_G2_BAC",
    teacherId: "T_EN_AHMED_SOBHY",
    teacherName: "أ. أحمد صبحي",
    label: "مراجعة مكثفة على الوحدة الأولى",
    lessonIds: ["ENG_U1_L1"],
    actualDurationMin: 35,
    coverageRatio: 0.9,
    publishDate: "2026-12-05",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    reviewType: "monthly",
    compressionLevel: "compressed",
    source: "قناة إنجليزي البكالوريا",
    confidence: 90,
    created_at: "2026-12-05T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ENG_U2_LEC40",
    kind: "lecture",
    subjectId: "ENG1_G2_BAC",
    teacherId: "T_EN_AHMED_SOBHY",
    teacherName: "أ. أحمد صبحي",
    label: "شرح قواعد ومفردات الوحدة الثانية",
    lessonIds: ["ENG_U2_L1"],
    actualDurationMin: 40,
    coverageRatio: 0.95,
    publishDate: "2026-10-28",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة إنجليزي البكالوريا",
    confidence: 90,
    created_at: "2026-10-28T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ENG_U3_LEC45",
    kind: "lecture",
    subjectId: "ENG1_G2_BAC",
    teacherId: "T_EN_AHMED_SOBHY",
    teacherName: "أ. أحمد صبحي",
    label: "شرح الوحدة الثالثة — أزمنة الماضي والمبني للمجهول",
    lessonIds: ["ENG_U3_L1"],
    actualDurationMin: 45,
    coverageRatio: 0.95,
    publishDate: "2026-11-18",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة إنجليزي البكالوريا",
    confidence: 90,
    created_at: "2026-11-18T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ENG_U3_ALT40",
    kind: "lecture",
    subjectId: "ENG1_G2_BAC",
    teacherId: "T_EN_MAHMOUD_RADWAN",
    teacherName: "أ. محمود رضوان",
    label: "شرح بديل لقواعد الوحدة الثالثة",
    lessonIds: ["ENG_U3_L1"],
    actualDurationMin: 40,
    coverageRatio: 0.9,
    publishDate: "2026-11-22",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة أ. محمود رضوان",
    confidence: 85,
    created_at: "2026-11-22T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ENG_U4_LEC45",
    kind: "lecture",
    subjectId: "ENG1_G2_BAC",
    teacherId: "T_EN_AHMED_SOBHY",
    teacherName: "أ. أحمد صبحي",
    label: "شرح الوحدة الرابعة — اختيارات الاستهلاك",
    lessonIds: ["ENG_U4_L1"],
    actualDurationMin: 45,
    coverageRatio: 0.96,
    publishDate: "2026-12-09",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة إنجليزي البكالوريا",
    confidence: 91,
    created_at: "2026-12-09T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ENG_U4_ALT40",
    kind: "lecture",
    subjectId: "ENG1_G2_BAC",
    teacherId: "T_EN_MAHMOUD_RADWAN",
    teacherName: "أ. محمود رضوان",
    label: "شرح مبسط بديل للوحدة الرابعة",
    lessonIds: ["ENG_U4_L1"],
    actualDurationMin: 40,
    coverageRatio: 0.9,
    publishDate: "2026-12-10",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة أ. محمود رضوان",
    confidence: 85,
    created_at: "2026-12-10T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_ENG_STORY_LEC35",
    kind: "lecture",
    subjectId: "ENG1_G2_BAC",
    teacherId: "T_EN_AHMED_SOBHY",
    teacherName: "أ. أحمد صبحي",
    label: "أحداث القصة المقررة — الفصل الأول والثاني",
    lessonIds: ["ENG_STORY_1"],
    actualDurationMin: 35,
    coverageRatio: 0.92,
    publishDate: "2026-12-07",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة إنجليزي البكالوريا",
    confidence: 89,
    created_at: "2026-12-07T10:00:00.000Z",
    version: 1
  },
  // التاريخ
  {
    id: "SRC_HIS_U1_LEC45",
    kind: "lecture",
    subjectId: "HIS_G2_BAC",
    teacherId: "T_HIS_AHMED_GHONIEM",
    teacherName: "أ. أحمد غنيم",
    label: "الوحدة الأولى: الدولة المصرية وتحولاتها",
    lessonIds: ["HIS_U1_L1", "HIS_U1_L2"],
    actualDurationMin: 45,
    coverageRatio: 0.95,
    publishDate: "2026-10-20",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة أ. أحمد غنيم",
    confidence: 89,
    created_at: "2026-10-20T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_HIS_U1_REV35",
    kind: "review",
    subjectId: "HIS_G2_BAC",
    teacherId: "T_HIS_AHMED_GHONIEM",
    teacherName: "أ. أحمد غنيم",
    label: "مراجعة الوحدة الأولى في التاريخ",
    lessonIds: ["HIS_U1_L2"],
    actualDurationMin: 35,
    coverageRatio: 0.9,
    publishDate: "2026-12-04",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    reviewType: "monthly",
    compressionLevel: "compressed",
    source: "قناة أ. أحمد غنيم",
    confidence: 88,
    created_at: "2026-12-04T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_HIS_U2_LEC45",
    kind: "lecture",
    subjectId: "HIS_G2_BAC",
    teacherId: "T_HIS_AHMED_GHONIEM",
    teacherName: "أ. أحمد غنيم",
    label: "الوحدة الثانية: صمود الشعب المصري وثورة يوليو",
    lessonIds: ["HIS_U2_L1", "HIS_U2_L3"],
    actualDurationMin: 45,
    coverageRatio: 0.94,
    publishDate: "2026-11-29",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة أ. أحمد غنيم",
    confidence: 89,
    created_at: "2026-11-29T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_HIS_U2_ALT40",
    kind: "lecture",
    subjectId: "HIS_G2_BAC",
    teacherId: "T_HIS_AHMED_ADEL",
    teacherName: "أ. أحمد عادل",
    label: "خرائط ذهنية: سياسات الاحتلال — أ. أحمد عادل",
    lessonIds: ["HIS_U2_L1"],
    actualDurationMin: 40,
    coverageRatio: 0.9,
    publishDate: "2026-12-02",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة أ. أحمد عادل",
    confidence: 84,
    created_at: "2026-12-02T10:00:00.000Z",
    version: 1
  },
  // البرمجة والذكاء الاصطناعي
  {
    id: "SRC_PROG_1_LEC45",
    kind: "lecture",
    subjectId: "PROG_AI_G2_BAC",
    teacherId: "T_PROG_KHALED_ASHRAF",
    teacherName: "م. خالد أشرف",
    label: "الذكاء الاصطناعي والتعلم الآلي — شرح كامل",
    lessonIds: ["PROG_1_1", "PROG_1_2"],
    actualDurationMin: 45,
    coverageRatio: 1,
    publishDate: "2026-10-15",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة برمجة بكالوريا",
    confidence: 93,
    created_at: "2026-10-15T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_PROG_1_ALT40",
    kind: "lecture",
    subjectId: "PROG_AI_G2_BAC",
    teacherId: "T_PROG_ANAS_AHMED",
    teacherName: "د. أنس أحمد",
    label: "تطبيق عملي بديل على الذكاء الاصطناعي — د. أنس أحمد",
    lessonIds: ["PROG_1_2"],
    actualDurationMin: 40,
    coverageRatio: 0.94,
    publishDate: "2026-11-10",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "منصة د. أنس أحمد",
    confidence: 89,
    created_at: "2026-11-10T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_PROG_1_REV30",
    kind: "review",
    subjectId: "PROG_AI_G2_BAC",
    teacherId: "T_PROG_KHALED_ASHRAF",
    teacherName: "م. خالد أشرف",
    label: "مراجعة سريعة: الفصل الأول برمجة وذكاء اصطناعي",
    lessonIds: ["PROG_1_1", "PROG_1_2"],
    actualDurationMin: 30,
    coverageRatio: 0.91,
    publishDate: "2026-12-11",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    reviewType: "monthly",
    compressionLevel: "compressed",
    source: "قناة برمجة بكالوريا",
    confidence: 93,
    created_at: "2026-12-11T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_PROG_2_LEC45",
    kind: "lecture",
    subjectId: "PROG_AI_G2_BAC",
    teacherId: "T_PROG_KHALED_ASHRAF",
    teacherName: "م. خالد أشرف",
    label: "الأمن السيبراني والتشفير — م. خالد أشرف",
    lessonIds: ["PROG_2_1"],
    actualDurationMin: 45,
    coverageRatio: 0.96,
    publishDate: "2026-11-28",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة برمجة بكالوريا",
    confidence: 93,
    created_at: "2026-11-28T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_PROG_2_ALT40",
    kind: "lecture",
    subjectId: "PROG_AI_G2_BAC",
    teacherId: "T_PROG_ANAS_AHMED",
    teacherName: "د. أنس أحمد",
    label: "شرح بديل: التشفير والمصادقة — د. أنس أحمد",
    lessonIds: ["PROG_2_1"],
    actualDurationMin: 40,
    coverageRatio: 0.92,
    publishDate: "2026-12-01",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "منصة د. أنس أحمد",
    confidence: 88,
    created_at: "2026-12-01T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_PROG_3_LEC45",
    kind: "lecture",
    subjectId: "PROG_AI_G2_BAC",
    teacherId: "T_PROG_KHALED_ASHRAF",
    teacherName: "م. خالد أشرف",
    label: "تطبيقات الويب وبروتوكولات الاتصال — م. خالد أشرف",
    lessonIds: ["PROG_3_1"],
    actualDurationMin: 45,
    coverageRatio: 0.95,
    publishDate: "2026-12-09",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة برمجة بكالوريا",
    confidence: 93,
    created_at: "2026-12-09T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_PROG_3_ALT40",
    kind: "lecture",
    subjectId: "PROG_AI_G2_BAC",
    teacherId: "T_PROG_ANAS_AHMED",
    teacherName: "د. أنس أحمد",
    label: "مثال تطبيقي بديل لبنية الويب — د. أنس أحمد",
    lessonIds: ["PROG_3_1"],
    actualDurationMin: 40,
    coverageRatio: 0.9,
    publishDate: "2026-12-10",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "منصة د. أنس أحمد",
    confidence: 88,
    created_at: "2026-12-10T10:00:00.000Z",
    version: 1
  },
  {
    id: "SRC_PROG_4_LEC40",
    kind: "lecture",
    subjectId: "PROG_AI_G2_BAC",
    teacherId: "T_PROG_KHALED_ASHRAF",
    teacherName: "م. خالد أشرف",
    label: "تصميم المعلومات وتجربة المستخدم",
    lessonIds: ["PROG_4_1"],
    actualDurationMin: 40,
    coverageRatio: 0.92,
    publishDate: "2026-12-13",
    platform: "youtube",
    locked: false,
    curriculumVersion: CURRICULUM_VERSION,
    source: "قناة برمجة بكالوريا",
    confidence: 91,
    created_at: "2026-12-13T10:00:00.000Z",
    version: 1
  },
  // مثال مصدر مقفول لاختبار الفلتر الصارم رقم 5 (لا يُجدول أبدًا)
  {
    id: "SRC_ARB_PAID_LOCKED",
    kind: "lecture",
    subjectId: "ARB_G2_BAC",
    teacherId: "T_AR_REDA_FAROUK",
    teacherName: "أ. رضا الفاروق",
    label: "ورشة خاصة مدفوعة (غير مفتوحة للطالب)",
    lessonIds: ["ARB_U1_L1"],
    actualDurationMin: 35,
    coverageRatio: 1,
    publishDate: "2026-12-11",
    platform: "center",
    locked: true,
    curriculumVersion: CURRICULUM_VERSION,
    source: "سنتر أ. رضا الفاروق",
    confidence: 90,
    created_at: "2026-12-11T10:00:00.000Z",
    version: 1
  }
];
var INITIAL_EXAMS = [
  {
    id: "EXAM_ARB_DEC",
    type: "monthly",
    subjectId: "ARB_G2_BAC",
    subjectName: "اللغة العربية",
    lessonIds: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
    date: "2026-12-24",
    dateLabel: "الخميس 24 ديسمبر",
    confirmed: false,
    dateSource: "إعلان قناة بسطتهالك — لم يتأكد نهائيًا بعد",
    source: "قناة أ. محمد صلاح — تليجرام",
    confidence: 72,
    // probable
    created_at: "2026-12-14T12:00:00.000Z",
    version: 1
  },
  {
    id: "EXAM_PROG_JAN",
    type: "monthly",
    subjectId: "PROG_AI_G2_BAC",
    subjectName: "البرمجة والذكاء الاصطناعي",
    lessonIds: ["PROG_1_1", "PROG_1_2", "PROG_2_1"],
    date: null,
    dateLabel: "تقريبًا الأسبوع الأول من يناير",
    confirmed: false,
    dateSource: "تقدير وتيرة الفصل الأول للمادة",
    source: "خريطة وتيرة برمجة بكالوريا",
    confidence: 48,
    // unconfirmed (<60)
    created_at: "2026-12-10T10:00:00.000Z",
    version: 1
  },
  {
    id: "EXAM_ENG_FINAL",
    type: "final",
    subjectId: "ENG1_G2_BAC",
    subjectName: "اللغة الإنجليزية",
    lessonIds: ["ENG_U1_L1", "ENG_U2_L1", "ENG_U3_L1", "ENG_U4_L1"],
    date: "2027-06-05",
    dateLabel: "تقريبًا أوائل يونيو",
    confirmed: false,
    dateSource: "الجدول التقريبي للبكالوريا المصرية 2027",
    source: "تقويم البكالوريا التقريبي",
    confidence: 55,
    // unconfirmed until Ministry decree
    created_at: BASE_CREATED,
    version: 1
  }
];
var INITIAL_ANNOUNCEMENTS = [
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
    lessonIds: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
    enteredPlan: true,
    decisionId: null,
    questionId: null,
    expiresAt: "2027-03-14T10:00:00.000Z",
    source: "قناة بسطتهالك — تليجرام",
    confidence: 88,
    created_at: "2026-12-14T11:00:00.000Z",
    version: 1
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
    confidence: 42,
    // unconfirmed date (<60) -> triggers single CoreQuestion
    created_at: "2026-12-14T15:00:00.000Z",
    version: 1
  }
];
var MONTHS_TEMPLATE = [
  { key: "2026-09", label: "سبتمبر", role: "بداية التأسيس وفهم قواعد كل مادة", factor: 0.1 },
  { key: "2026-10", label: "أكتوبر", role: "بناء صُلب المنهج وتثبيت الأساسيات", factor: 0.28 },
  { key: "2026-11", label: "نوفمبر", role: "التوسع في الوحدات الوسطى", factor: 0.48 },
  { key: "2026-12", label: "ديسمبر", role: "تقفيل المنهج وبداية أول مراجعة", factor: 0.68 },
  { key: "2027-01", label: "يناير", role: "مراجعة شاملة على الجزء الأول", factor: 0.82 },
  { key: "2027-02", label: "فبراير", role: "تقفيل باقي المنهج وربط الوحدات", factor: 0.94 },
  { key: "2027-03", label: "مارس", role: "دورة المراجعة الأولى وحل النماذج", factor: 1 },
  { key: "2027-04", label: "أبريل", role: "حل امتحانات شاملة وتغطية الثغرات", factor: 1 },
  { key: "2027-05", label: "مايو", role: "مراجعة مكثفة قبل الامتحانات النهائية", factor: 1 },
  { key: "2027-06", label: "يونيو", role: "تثبيت نهائي وهدوء قبل اللجان", factor: 1 }
];
var SUBJECT_PACING_BASELINES = CATALOG_SUBJECTS.map((sub) => ({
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
      teacherSourceLabel: sub.id === "ARB_G2_BAC" ? "خطة أ. محمد صلاح الشهرية" : sub.id === "PROG_AI_G2_BAC" ? "خطة م. خالد أشرف — برمجة بكالوريا" : sub.id === "ENG1_G2_BAC" ? "جدول أ. أحمد صبحي المعلن" : "جدول أ. أحمد غنيم المعلن",
      monthRole: m.role
    };
  }),
  source: "رصد وتيرة المدرسين للموسم 2026/2027",
  confidence: 74,
  created_at: BASE_CREATED,
  version: 1
}));
var BANNED_GUILT_TOKENS = ["متأخر", "فاتك", "مش ملتزم", "!"];

// ../omarabdobltagy-svg/studyflow-platform/overrides/edge-worker/zod-lite.ts
var ZodLiteError = class extends Error {
  issues;
  constructor(issues) {
    super(issues[0]?.message ?? "Validation failed");
    this.name = "ZodError";
    this.issues = issues;
  }
};
function formatPath(path) {
  return path.length > 0 ? `${path.join(".")}: ` : "";
}
var ZodType = class {
  safeParse(val) {
    const res = this._check(val, []);
    if (res.ok) {
      return { success: true, data: res.value };
    }
    return { success: false, error: new ZodLiteError(res.issues) };
  }
  parse(val) {
    const res = this.safeParse(val);
    if (!res.success) {
      throw res.error;
    }
    return res.data;
  }
  optional() {
    return new ZodOptional(this);
  }
  nullable() {
    return new ZodNullable(this);
  }
};
var ZodOptional = class extends ZodType {
  constructor(inner) {
    super();
    this.inner = inner;
  }
  _check(val, path) {
    if (val === void 0) {
      return { ok: true, value: void 0 };
    }
    return this.inner._check(val, path);
  }
};
var ZodNullable = class extends ZodType {
  constructor(inner) {
    super();
    this.inner = inner;
  }
  _check(val, path) {
    if (val === null) {
      return { ok: true, value: null };
    }
    return this.inner._check(val, path);
  }
};
var ZodString = class _ZodString extends ZodType {
  constructor(checks = []) {
    super();
    this.checks = checks;
  }
  _check(val, path) {
    if (typeof val !== "string") {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected string` }]
      };
    }
    for (const check of this.checks) {
      const err = check(val, path);
      if (err !== null) {
        return { ok: false, issues: [{ path, message: err }] };
      }
    }
    return { ok: true, value: val };
  }
  min(len, message) {
    return new _ZodString([
      ...this.checks,
      (val, path) => val.length >= len ? null : message ?? `${formatPath(path)}String must contain at least ${len} character(s)`
    ]);
  }
  max(len, message) {
    return new _ZodString([
      ...this.checks,
      (val, path) => val.length <= len ? null : message ?? `${formatPath(path)}String must contain at most ${len} character(s)`
    ]);
  }
  regex(pattern, message) {
    const safePattern = pattern.global || pattern.sticky ? new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, "")) : pattern;
    return new _ZodString([
      ...this.checks,
      (val, path) => safePattern.test(val) ? null : message ?? `${formatPath(path)}Invalid format`
    ]);
  }
};
var ZodNumber = class _ZodNumber extends ZodType {
  constructor(checks = []) {
    super();
    this.checks = checks;
  }
  _check(val, path) {
    if (typeof val !== "number" || !Number.isFinite(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected number` }]
      };
    }
    for (const check of this.checks) {
      const err = check(val, path);
      if (err !== null) {
        return { ok: false, issues: [{ path, message: err }] };
      }
    }
    return { ok: true, value: val };
  }
  int(message) {
    return new _ZodNumber([
      ...this.checks,
      (val, path) => Number.isInteger(val) ? null : message ?? `${formatPath(path)}Expected integer`
    ]);
  }
  min(minVal, message) {
    return new _ZodNumber([
      ...this.checks,
      (val, path) => val >= minVal ? null : message ?? `${formatPath(path)}Number must be greater than or equal to ${minVal}`
    ]);
  }
  max(maxVal, message) {
    return new _ZodNumber([
      ...this.checks,
      (val, path) => val <= maxVal ? null : message ?? `${formatPath(path)}Number must be less than or equal to ${maxVal}`
    ]);
  }
};
var ZodBoolean = class extends ZodType {
  _check(val, path) {
    if (typeof val !== "boolean") {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected boolean` }]
      };
    }
    return { ok: true, value: val };
  }
};
var ZodLiteral = class extends ZodType {
  constructor(value) {
    super();
    this.value = value;
  }
  _check(val, path) {
    if (val !== this.value) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected literal ${String(this.value)}` }]
      };
    }
    return { ok: true, value: this.value };
  }
};
var ZodEnum = class extends ZodType {
  constructor(options) {
    super();
    this.options = options;
  }
  _check(val, path) {
    if (typeof val !== "string" || !this.options.includes(val)) {
      return {
        ok: false,
        issues: [
          {
            path,
            message: `${formatPath(path)}Invalid enum value, expected one of: ${this.options.join(", ")}`
          }
        ]
      };
    }
    return { ok: true, value: val };
  }
};
var ZodArray = class extends ZodType {
  constructor(element) {
    super();
    this.element = element;
  }
  _check(val, path) {
    if (!Array.isArray(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected array` }]
      };
    }
    const out = [];
    for (let i = 0; i < val.length; i++) {
      const res = this.element._check(val[i], [...path, i]);
      if (!res.ok) {
        return res;
      }
      out.push(res.value);
    }
    return { ok: true, value: out };
  }
};
var ZodRecord = class extends ZodType {
  constructor(keySchema, valueSchema) {
    super();
    this.keySchema = keySchema;
    this.valueSchema = valueSchema;
  }
  _check(val, path) {
    if (typeof val !== "object" || val === null || Array.isArray(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected object` }]
      };
    }
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") {
        continue;
      }
      const keyRes = this.keySchema._check(k, [...path, k]);
      if (!keyRes.ok) {
        return keyRes;
      }
      const valRes = this.valueSchema._check(v, [...path, k]);
      if (!valRes.ok) {
        return valRes;
      }
      out[keyRes.value] = valRes.value;
    }
    return { ok: true, value: out };
  }
};
var ZodObject = class extends ZodType {
  constructor(shape) {
    super();
    this.shape = shape;
  }
  _check(val, path) {
    if (typeof val !== "object" || val === null || Array.isArray(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected object` }]
      };
    }
    const input = val;
    const out = {};
    for (const key of Object.keys(this.shape)) {
      const fieldSchema = this.shape[key];
      const hasOwn = Object.prototype.hasOwnProperty.call(input, key);
      const res = fieldSchema._check(hasOwn ? input[key] : void 0, [...path, key]);
      if (!res.ok) {
        return res;
      }
      if (res.value !== void 0 || hasOwn) {
        out[key] = res.value;
      }
    }
    return { ok: true, value: out };
  }
};
var ZodDiscriminatedUnion = class extends ZodType {
  constructor(discriminator, options) {
    super();
    this.discriminator = discriminator;
    this.options = options;
    for (const option of options) {
      const discSchema = option.shape[discriminator];
      if (discSchema instanceof ZodLiteral) {
        this.map.set(discSchema.value, option);
      } else if (discSchema instanceof ZodEnum) {
        for (const v of discSchema.options) {
          this.map.set(v, option);
        }
      }
    }
  }
  map = /* @__PURE__ */ new Map();
  _check(val, path) {
    if (typeof val !== "object" || val === null || Array.isArray(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected object` }]
      };
    }
    const discVal = val[this.discriminator];
    const matched = this.map.get(discVal);
    if (!matched) {
      const discPath = [...path, this.discriminator];
      return {
        ok: false,
        issues: [
          {
            path: discPath,
            message: `${formatPath(discPath)}Invalid discriminator value`
          }
        ]
      };
    }
    return matched._check(val, path);
  }
};
function record(first, second) {
  if (second) {
    return new ZodRecord(first, second);
  }
  return new ZodRecord(new ZodString(), first);
}
var z = {
  string: () => new ZodString(),
  number: () => new ZodNumber(),
  boolean: () => new ZodBoolean(),
  literal: (value) => new ZodLiteral(value),
  enum: (values) => new ZodEnum(values),
  array: (element) => new ZodArray(element),
  record,
  object: (shape) => new ZodObject(shape),
  discriminatedUnion: (discriminator, options) => new ZodDiscriminatedUnion(discriminator, options)
};

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/llm.ts
var ParsedAnnouncementSchema = z.object({
  kind: z.enum(["postponement", "time_change", "review_published", "exam"]),
  effectiveDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  effectiveDateLabel: z.string().nullable(),
  confidence: z.number().min(0).max(100),
  needsConfirmationQuestion: z.boolean(),
  questionText: z.string().nullable()
});
function parseTeacherAnnouncement(rawText, referenceTodayIso) {
  const clean = rawText.replace(/\s+/g, " ").trim();
  let kind = "time_change";
  if (/مراجعة|تلخيص|ملخص/.test(clean)) kind = "review_published";
  else if (/امتحان|اختبار|كويز/.test(clean)) kind = "exam";
  else if (/أجل|تأجيل|هنأجل|اتأجلت/.test(clean)) kind = "postponement";
  const isoMatch = clean.match(/(202\d-\d{2}-\d{2})/);
  const dayDecMatch = clean.match(/(\d{1,2})\s*(ديسمبر|يناير|فبراير)/);
  const ambiguous = /الأسبوع الجاي|قريب|بعدين|يوم تاني|تقريب|لسه مش محدد/.test(clean);
  let effectiveDateIso = null;
  let effectiveDateLabel = null;
  let confidence = 42;
  if (isoMatch) {
    effectiveDateIso = isoMatch[1];
    effectiveDateLabel = effectiveDateIso;
    confidence = 88;
  } else if (dayDecMatch) {
    const d = Number(dayDecMatch[1]);
    const monthNum = dayDecMatch[2] === "ديسمبر" ? 12 : dayDecMatch[2] === "يناير" ? 1 : 2;
    const yr = monthNum === 12 ? 2026 : 2027;
    if (d >= 1 && d <= 31) {
      effectiveDateIso = `${yr}-${String(monthNum).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      effectiveDateLabel = `${d} ${dayDecMatch[2]}`;
      confidence = ambiguous ? 65 : 85;
    }
  } else {
    void referenceTodayIso;
    confidence = ambiguous ? 40 : 45;
  }
  const needsConfirmationQuestion = confidence < 60 || effectiveDateIso === null;
  const result = {
    kind,
    effectiveDateIso,
    effectiveDateLabel,
    confidence,
    needsConfirmationQuestion,
    questionText: needsConfirmationQuestion ? "المدرس ما حددش ميعاد واضح في الإعلان — تحب تتعامل معاه إزاي؟" : null
  };
  return ParsedAnnouncementSchema.parse(result);
}
function assertCalmEgyptianCopy(text) {
  const sanitized = text.trim();
  for (const banned of BANNED_GUILT_TOKENS) {
    if (sanitized.includes(banned)) {
      throw new Error(`Voice contract violation: banned token "${banned}" in "${sanitized}"`);
    }
  }
  return sanitized;
}

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/memory.ts
function applyMemoryDecay(state, nowIso) {
  const nowMs = Date.parse(nowIso);
  state.memoryItems = state.memoryItems.filter((item) => {
    if (item.expiresAt && Date.parse(item.expiresAt) <= nowMs) return false;
    if (item.category === "announcement_text" && item.confidence < 50) {
      const ageDays = (nowMs - Date.parse(item.recordedAt)) / 864e5;
      if (ageDays > 30) return false;
    }
    return true;
  });
  for (const ann of state.announcements) {
    if (ann.expiresAt && Date.parse(ann.expiresAt) <= nowMs && ann.originalText !== "[نص الإعلان انتهت مدة حفظه]") {
      ann.originalText = "[نص الإعلان انتهت مدة حفظه]";
    }
  }
  state.exams = state.exams.filter((ex) => !ex.date || ex.date >= state.todayIso);
}
function checkBehavioralCapCalibration(state) {
  if (state.weeksTracked < 3 || state.actualSessionDurationsMin.length < 5) {
    return null;
  }
  const sorted = [...state.actualSessionDurationsMin].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const stated = state.student.effectiveCapMinutes;
  if (stated - median >= 15 && !state.questions.some((q) => q.kind === "cap_calibration")) {
    const q = {
      id: `q_cap_cal_${state.todayIso}`,
      kind: "cap_calibration",
      targetId: "student.cap",
      text: `لاحظت إن جلساتك الفعلية حوالي ${median} دقيقة بدل ${stated} — نضبط الخطة على ${Math.max(30, Math.round(median / 15) * 15)} دقيقة؟`,
      contextLabel: "معايرة الميزانية اليومية حسب وقتك الفعلي",
      choices: [
        { id: "accept_calibrated", label: `أيوه، خليها ${Math.max(30, Math.round(median / 15) * 15)} دقيقة` },
        { id: "keep_stated", label: `لا، خلّيني على ${stated} دقيقة` },
        { id: "unsure", label: "مش متأكد" }
      ],
      askedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    state.questions.push(q);
    return q;
  }
  return null;
}
function formatMemoryForUI(items, nowIso) {
  const nowMs = Date.parse(nowIso);
  return items.map((m) => {
    let expiresIn = null;
    if (m.expiresAt) {
      const remDays = Math.max(1, Math.ceil((Date.parse(m.expiresAt) - nowMs) / 864e5));
      expiresIn = `بتتمسح تلقائيًا بعد ${remDays} يوم`;
    }
    return {
      id: m.id,
      label: m.label,
      valueSummary: m.valueSummary,
      expiresIn,
      deletable: m.deletable
    };
  });
}

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/types.ts
function confidenceTier(score, source) {
  if (!source || !source.trim() || score < 0) return "rejected";
  if (score >= 80) return "confirmed";
  if (score >= 60) return "probable";
  return "unconfirmed";
}
var CoreEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("teacher.announcement"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      announcementId: z.string().optional(),
      teacherId: z.string().optional(),
      subjectId: z.string().optional(),
      rawText: z.string().max(1500).optional(),
      choiceId: z.string().optional()
    })
  }),
  z.object({
    type: z.literal("content.lecture.published"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      sourceId: z.string().min(1)
    })
  }),
  z.object({
    type: z.literal("content.review.published"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      sourceId: z.string().min(1)
    })
  }),
  z.object({
    type: z.literal("exam.scheduled"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      examId: z.string().min(1),
      date: z.string().optional(),
      confirmed: z.boolean().optional()
    })
  }),
  z.object({
    type: z.literal("student.completed"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      actualMin: z.number().int().min(1).max(360).optional()
    })
  }),
  z.object({
    type: z.literal("student.absent"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
    })
  }),
  z.object({
    type: z.literal("plan.missed"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      cause: z.enum(["no_time", "estimate_too_big", "not_understood"])
    })
  }),
  z.object({
    type: z.literal("student.rescheduled"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      nodeId: z.string().min(1),
      targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
    })
  }),
  z.object({
    type: z.literal("interview.answered"),
    idempotencyKey: z.string().min(1),
    payload: z.object({
      answers: z.record(z.string(), z.string()),
      completed: z.boolean(),
      step: z.number().int().min(0).max(6).optional()
    })
  })
]);

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/pacing.ts
function computeYearMap(state) {
  const currentMonthKey = state.todayIso.slice(0, 7);
  const examDateApprox = !state.student.finalExamConfirmed;
  const firstBaseline = SUBJECT_PACING_BASELINES[0];
  const currentMonthEntry = firstBaseline.months.find((m) => m.monthKey === currentMonthKey) ?? firstBaseline.months[3];
  const monthRole = `الشهر ده: ${currentMonthEntry.monthRole}`;
  const subjects = state.student.enrolledSubjectIds.map((subjectId) => {
    const sub = CATALOG_SUBJECTS.find((s) => s.id === subjectId);
    const baseline = SUBJECT_PACING_BASELINES.find((b) => b.subjectId === subjectId);
    const lessons = CATALOG_LESSONS.filter((l) => l.subjectId === subjectId);
    const totalLessons = lessons.length || (sub?.lessonCount ?? 1);
    const coveredCount = lessons.filter((l) => state.lessonStates[l.id]?.covered).length;
    const monthMeta = baseline?.months.find((m) => m.monthKey === currentMonthKey) ?? baseline?.months[3];
    const chapterMap = /* @__PURE__ */ new Map();
    for (const l of lessons) {
      const existing = chapterMap.get(l.chapterTitle) ?? { title: l.chapterTitle, covered: 0, total: 0 };
      existing.total += 1;
      if (state.lessonStates[l.id]?.covered) existing.covered += 1;
      chapterMap.set(l.chapterTitle, existing);
    }
    let expected = null;
    if (monthMeta && monthMeta.expectedMin !== null && monthMeta.expectedMax !== null) {
      const scale = totalLessons / Math.max(1, sub?.lessonCount ?? totalLessons);
      const rawMin = Math.max(0, Math.round(monthMeta.expectedMin * scale));
      const rawMax = Math.min(totalLessons, Math.round(monthMeta.expectedMax * scale));
      const isUncertainScenario = state.scenarioName === "year_uncertain";
      const forceExpectedNull = isUncertainScenario && (subjectId === "HIS_G2_BAC" || subjectId === "PROG_AI_G2_BAC");
      const widen = isUncertainScenario ? 2 : examDateApprox ? 1 : 0;
      const effConfidenceNum = examDateApprox ? Math.min(68, monthMeta.confidence - (isUncertainScenario ? 18 : 8)) : monthMeta.confidence;
      const tier = confidenceTier(effConfidenceNum, baseline?.source);
      if (!forceExpectedNull && effConfidenceNum >= 45 && tier !== "rejected") {
        expected = {
          min: Math.max(0, rawMin - widen),
          max: Math.min(totalLessons, Math.max(rawMin + 1, rawMax + widen)),
          confidence: tier
        };
      }
    }
    const teachersAt = monthMeta ? {
      value: Math.min(
        totalLessons,
        Math.max(1, Math.round(monthMeta.teacherReached * totalLessons / Math.max(1, sub?.lessonCount ?? totalLessons)))
      ),
      sourceLabel: monthMeta.teacherSourceLabel
    } : null;
    return {
      subjectName: sub?.nameAr ?? subjectId,
      months: (baseline?.months ?? []).map((m) => m.monthLabel),
      studentAt: coveredCount,
      expected,
      teachersAt,
      lessonTotal: totalLessons,
      chaptersSummary: Array.from(chapterMap.values())
    };
  });
  return {
    monthRole,
    examDateApprox,
    subjects
  };
}

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/rules.ts
function daysBetween(fromIso, toIso) {
  const a = Date.parse(fromIso + "T00:00:00Z");
  const b = Date.parse(toIso + "T00:00:00Z");
  return Math.round((b - a) / 864e5);
}
function cleanSourceLabel(raw) {
  return raw.replace(/\s*\(\d+\s*(?:دقيقة|د)\)\s*$/u, "").trim();
}
function toSourceRef(src) {
  return {
    id: src.id,
    label: cleanSourceLabel(src.label),
    teacherName: src.teacherName,
    platform: src.platform,
    minutes: src.actualDurationMin,
    locked: src.locked,
    thumbnailUrl: src.thumbnailUrl
  };
}
function selectBestSourceForLessons(params) {
  const { lessons, student, allSources, teachers, lessonStates, exams, todayIso } = params;
  const primaryLesson = lessons[0];
  const targetLessonIds = new Set(lessons.map((l) => l.id));
  const relevantExams = exams.filter(
    (e) => e.date && e.confidence >= 60 && e.lessonIds.some((lid) => targetLessonIds.has(lid))
  ).sort((a, b) => a.date < b.date ? -1 : 1);
  const nearestExam = relevantExams[0] ?? null;
  const daysToExam = nearestExam?.date ? Math.max(0, daysBetween(todayIso, nearestExam.date)) : 90;
  const failedSet = /* @__PURE__ */ new Set();
  let minExposure = Infinity;
  let needsAltExplanation = false;
  for (const lesson of lessons) {
    const st = lessonStates[lesson.id];
    const exp = st?.exposures ?? 0;
    if (exp < minExposure) minExposure = exp;
    if (st?.needsExplanation) needsAltExplanation = true;
    for (const f of st?.failedSourceIds ?? []) failedSet.add(f);
  }
  if (!Number.isFinite(minExposure)) minExposure = 0;
  const prereqsCovered = lessons.every(
    (lesson) => lesson.prerequisites.every((pid) => {
      if (targetLessonIds.has(pid)) return true;
      return (lessonStates[pid]?.exposures ?? 0) >= 1;
    })
  );
  const touched = allSources.filter(
    (src) => src.subjectId === primaryLesson.subjectId && src.lessonIds.some((id) => targetLessonIds.has(id))
  );
  const rejectedDetails = [];
  const survivors = [];
  for (const src of touched) {
    if (src.curriculumVersion !== CURRICULUM_VERSION) {
      rejectedDetails.push({ source: src, reason: "اترفض لأن نسخته غير مطابقة للمنهج الحالي" });
      continue;
    }
    if (nearestExam?.date && daysToExam <= 0) {
      rejectedDetails.push({ source: src, reason: "اترفض لأن ميعاد الامتحان وصل" });
      continue;
    }
    const maxAllowed = student.planMode === "task" ? 180 : Math.max(student.effectiveCapMinutes * 2, 90);
    if (src.actualDurationMin > maxAllowed) {
      rejectedDetails.push({
        source: src,
        reason: `اترفض لأن مدته ${src.actualDurationMin} دقيقة أطول من وقتك اليومي`
      });
      continue;
    }
    if (src.kind === "review" && !prereqsCovered) {
      rejectedDetails.push({
        source: src,
        reason: "اترفض لأن فيه درس أساسي قبله لسه ما اتغطاش"
      });
      continue;
    }
    if (src.locked) {
      rejectedDetails.push({
        source: src,
        reason: "اترفض لأنه محتوى مقفول ومش متاح في حسابك"
      });
      continue;
    }
    const tMeta = teachers.find((t) => t.id === src.teacherId);
    if (!tMeta || !tMeta.approved) {
      rejectedDetails.push({
        source: src,
        reason: "مقترح إضافي بس لأن المدرس مش من اختيارات المادة المعتمدة"
      });
      continue;
    }
    if (failedSet.has(src.id)) {
      rejectedDetails.push({
        source: src,
        reason: "اتستبعد لأنك سجلت قبل كده إن الشرح ده ما كانش واضح"
      });
      continue;
    }
    survivors.push(src);
  }
  if (survivors.length === 0) {
    return {
      chosen: null,
      needsExplanationQuestion: true,
      reasonText: needsAltExplanation ? "جربنا المصادر المتاحة للدرس ده، ومحتاجين نعرف أنهي جزء محتاج توضيح قبل ما نكمل" : "مفيش مصدر مفتوح ومناسب للدرس ده دلوقتي — قولي تحب نعمل إيه",
      reasonRuleId: "RULE_EXPLAIN_4_EXHAUSTED",
      reasonSource: "قواعد اختيار المصدر",
      confidence: 70,
      rejectedIds: rejectedDetails.map((d) => d.source.id)
    };
  }
  const eligibleByHierarchy = survivors.filter((src) => {
    if (minExposure === 0 && src.kind === "review") {
      rejectedDetails.push({
        source: src,
        reason: "المراجعة بتفترض شرح سابق، وأول مرة لازم شرح أساسي"
      });
      return false;
    }
    if (minExposure >= 3 && daysToExam <= 7 && src.kind === "lecture") {
      rejectedDetails.push({
        source: src,
        reason: "قبل الامتحان بأسبوع بنعتمد على المراجعة مش شرح جديد"
      });
      return false;
    }
    return true;
  });
  const pool = eligibleByHierarchy.length > 0 ? eligibleByHierarchy : survivors;
  const preferredTeacherId = student.teacherBySubject[primaryLesson.subjectId];
  function scoreCandidate(src) {
    const covCount = src.lessonIds.filter((id) => targetLessonIds.has(id)).length;
    const bundleCoverage = covCount / Math.max(1, targetLessonIds.size) * src.coverageRatio;
    const coverage = Math.round(Math.min(30, bundleCoverage * 30));
    let priorExposure = 10;
    if (minExposure === 0 && src.kind === "lecture") priorExposure = 20;
    else if (minExposure === 1 && src.kind === "review" && src.coverageRatio >= 0.8) priorExposure = 20;
    else if (minExposure >= 2 && src.kind === "review") priorExposure = 20;
    else if (needsAltExplanation && src.teacherId !== preferredTeacherId) priorExposure = 18;
    const fitsDailyCap = src.actualDurationMin <= student.effectiveCapMinutes;
    const availableTime = fitsDailyCap ? 15 : 8;
    if (minExposure === 1 && src.kind === "review" && src.actualDurationMin <= 45) {
    }
    const examProximity = daysToExam <= 10 ? src.kind === "review" ? 15 : 10 : 12;
    const teacherMatchBonus = src.teacherId === preferredTeacherId ? 3 : 0;
    const recency = Math.min(10, 7 + teacherMatchBonus);
    const curriculumMatch = src.curriculumVersion === CURRICULUM_VERSION ? 10 : 0;
    const total = coverage + priorExposure + availableTime + examProximity + recency + curriculumMatch;
    return {
      total,
      breakdown: { coverage, exposure: priorExposure, time: availableTime, proximity: examProximity, recency, curriculum: curriculumMatch }
    };
  }
  const scored = pool.map((src) => ({ src, ...scoreCandidate(src) })).sort((a, b) => b.total - a.total);
  let winner = scored[0];
  let ruleId = "RULE_SCORE_BEST";
  let reasonText = `اخترنا ${winner.src.label} لأن تغطيته ${Math.round(winner.src.coverageRatio * 100)}% ومناسب لوقتك`;
  const hasSeenOnce = minExposure === 1;
  const fullReview = scored.find((s) => s.src.kind === "review" && s.src.coverageRatio >= 0.8);
  const fullLecture = scored.find((s) => s.src.kind === "lecture");
  if (needsAltExplanation) {
    const alt = scored.find((s) => !failedSet.has(s.src.id));
    if (alt) {
      winner = alt;
      ruleId = "RULE_EXPLAIN_4_ALT_TEACHER";
      reasonText = `جبتلك شرح بديل مع ${winner.src.teacherName} بدل الشرح اللي ما كانش واضح، ومدته ${winner.src.actualDurationMin} دقيقة`;
    }
  } else if (minExposure === 0 && fullLecture) {
    winner = fullLecture;
    ruleId = "RULE_FIRST_TIME_LECTURE_1";
    reasonText = `دي أول مرة تاخد الدرس ده، والمراجعة بتفترض شرح سابق فاخترنا الشرح الكامل مع ${winner.src.teacherName}`;
  } else if (hasSeenOnce && fullReview) {
    winner = fullReview;
    ruleId = "RULE_SEEN_ONCE_REVIEW_2";
    const saved = Math.max(10, 60 - winner.src.actualDurationMin);
    const covPct = Math.round(winner.src.coverageRatio * 100);
    reasonText = daysToExam <= 14 ? `شفت الدروس دي مرة، والمراجعة بتغطي ${covPct}% منها في ${winner.src.actualDurationMin} دقيقة قبل الامتحان بـ ${daysToExam} أيام، فوفّرنا ${saved} دقيقة لباقي خطتك` : `شفت الدروس دي مرة قبل كده، والمراجعة بتغطي ${covPct}% منها وبتوفرلك ${saved} دقيقة عن إعادة الشرح`;
  } else if (minExposure >= 2 && daysToExam <= 7 && fullReview) {
    winner = fullReview;
    ruleId = "RULE_PRE_EXAM_REVIEW_3";
    reasonText = `الامتحان بعد ${daysToExam} أيام، فالأولوية للمراجعة وتثبيت الحل مش لشرح طويل جديد`;
  }
  const bestAlt = scored.find((s) => s.src.id !== winner.src.id);
  const fallbackAlt = rejectedDetails[0]?.source;
  const altBreakdown = bestAlt ? bestAlt.breakdown : { coverage: 22, exposure: 10, time: 8, proximity: 10, recency: 6, curriculum: 10 };
  const criteria = [
    { criterion: "coverage", label: "تغطية المنهج", chosenScore: winner.breakdown.coverage, maxScore: 30, bestAltScore: altBreakdown.coverage },
    { criterion: "exposure", label: "اتعرضت له قبل كده", chosenScore: winner.breakdown.exposure, maxScore: 20, bestAltScore: altBreakdown.exposure },
    { criterion: "time", label: "الوقت المتاح", chosenScore: winner.breakdown.time, maxScore: 15, bestAltScore: altBreakdown.time },
    { criterion: "proximity", label: "قرب الامتحان", chosenScore: winner.breakdown.proximity, maxScore: 15, bestAltScore: altBreakdown.proximity },
    { criterion: "recency", label: "الأحدث ومطابقة المدرس", chosenScore: winner.breakdown.recency, maxScore: 10, bestAltScore: altBreakdown.recency },
    { criterion: "curriculum", label: "مطابق للنسخة المقررة", chosenScore: winner.breakdown.curriculum, maxScore: 10, bestAltScore: altBreakdown.curriculum }
  ];
  const alternatives = [];
  if (bestAlt) {
    alternatives.push({
      source: toSourceRef(bestAlt.src),
      total: bestAlt.total,
      rejectedBecause: winner.src.kind === "review" && bestAlt.src.kind === "lecture" ? `أطول (${bestAlt.src.actualDurationMin} دقيقة) ومش محتاج إعادة شرح من الصفر بعد ما شوفته مرة` : `ترتيبه أعلى في الأهمية الحالية (${winner.total} مقابل ${bestAlt.total})`
    });
  }
  for (const r of rejectedDetails) {
    if (r.source.id === winner.src.id) continue;
    if (alternatives.some((a) => a.source.id === r.source.id)) continue;
    alternatives.push({
      source: toSourceRef(r.source),
      total: 0,
      rejectedBecause: r.reason
    });
  }
  void fallbackAlt;
  const comparison = {
    nodeId: "",
    // filled by planner per node id
    chosen: toSourceRef(winner.src),
    chosenTotal: winner.total,
    criteria,
    alternatives: alternatives.slice(0, 4)
  };
  return {
    chosen: winner.src,
    needsExplanationQuestion: false,
    reasonText,
    reasonRuleId: ruleId,
    reasonSource: `${winner.src.source} — قاعدة ${ruleId}`,
    confidence: Math.min(96, winner.src.confidence),
    comparison,
    rejectedIds: rejectedDetails.map((d) => d.source.id)
  };
}

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/planner.ts
var ARABIC_DAYS = ["الحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
var ARABIC_MONTHS = [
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
  "ديسمبر"
];
function addDaysIso(iso, offset) {
  const d = /* @__PURE__ */ new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
function formatDayLabelAr(dateIso, todayIso) {
  if (dateIso === todayIso) return "النهارده";
  if (dateIso === addDaysIso(todayIso, 1)) return "بكرة";
  const d = /* @__PURE__ */ new Date(dateIso + "T00:00:00Z");
  const dow = ARABIC_DAYS[d.getUTCDay()];
  const dayNum = d.getUTCDate();
  const mon = ARABIC_MONTHS[d.getUTCMonth()];
  return `${dow} ${dayNum} ${mon}`;
}
function formatLessonsCountAr(n) {
  if (n <= 0) return "0 دروس";
  if (n === 1) return "درس واحد";
  if (n === 2) return "درسين";
  if (n <= 10) return `${n} دروس`;
  return `${n} درس`;
}
function resolveNumericCap(cap) {
  return cap === "variable" ? 45 : cap;
}
function selectDeterministicMode(params) {
  const { student, exams, todayIso, adherenceVariancePct, remainingLoadMin } = params;
  const nearExam = exams.find((e) => {
    if (!e.date || e.confidence < 60) return false;
    const diff = Math.round((Date.parse(e.date + "T00:00:00Z") - Date.parse(todayIso + "T00:00:00Z")) / 864e5);
    return diff >= 0 && diff <= 21;
  });
  if (nearExam && remainingLoadMin > resolveNumericCap(student.dailyMinuteCap) * 7) {
    return {
      mode: "time",
      reason: `فيه امتحان قريب لـ ${nearExam.subjectName}، فوضع الوقت يضمن إننا ما نعدّيش ميزانيتك اليومية`
    };
  }
  if (student.dailyMinuteCap === "variable" || adherenceVariancePct > 40) {
    return {
      mode: "task",
      reason: "وقتك اليومي متغير، فوضع المهمة الواحدة أريح وأوضح ليك"
    };
  }
  return {
    mode: student.planMode,
    reason: student.planMode === "time" ? "ماشيين على وضع الوقت حسب اختيارك" : "ماشيين على وضع المهمة الواحدة حسب اختيارك"
  };
}
function buildDeterministicPlan(params) {
  const {
    student,
    lessonStates,
    sources,
    exams,
    todayIso,
    nextVersion,
    existingCompletedToday = [],
    existingPinnedDates = {},
    thinForWindowDays
  } = params;
  const cap = resolveNumericCap(student.dailyMinuteCap);
  const maxAllowedDailyMin = Math.min(Math.floor(cap * 1.25), cap + 15);
  const mode = student.planMode;
  const enrolledSet = new Set(student.enrolledSubjectIds);
  const subjectOrder = new Map(CATALOG_SUBJECTS.map((s, idx) => [s.id, idx]));
  const allCandidateLessons = CATALOG_LESSONS.filter(
    (l) => enrolledSet.has(l.subjectId) && !lessonStates[l.id]?.confirmedCompletion
  ).sort((a, b) => {
    const aNeeds = lessonStates[a.id]?.needsExplanation ? 0 : 1;
    const bNeeds = lessonStates[b.id]?.needsExplanation ? 0 : 1;
    if (aNeeds !== bNeeds) return aNeeds - bNeeds;
    const aOpt = a.optionalDepth ? 1 : 0;
    const bOpt = b.optionalDepth ? 1 : 0;
    if (aOpt !== bOpt) return aOpt - bOpt;
    if (a.order !== b.order) return a.order - b.order;
    return (subjectOrder.get(a.subjectId) ?? 0) - (subjectOrder.get(b.subjectId) ?? 0);
  });
  const urgentSubjects = new Set(
    exams.filter((e) => {
      if (!e.date || e.confidence < 60) return false;
      const diff = Math.round((Date.parse(e.date + "T00:00:00Z") - Date.parse(todayIso + "T00:00:00Z")) / 864e5);
      return diff >= 0 && diff <= 14;
    }).map((e) => e.subjectId)
  );
  allCandidateLessons.sort((a, b) => {
    const au = urgentSubjects.has(a.subjectId) ? 0 : 1;
    const bu = urgentSubjects.has(b.subjectId) ? 0 : 1;
    if (au !== bu) return au - bu;
    return a.order - b.order;
  });
  const scheduledGroups = [];
  const consumedLessonIds = /* @__PURE__ */ new Set();
  for (const lesson of allCandidateLessons) {
    if (consumedLessonIds.has(lesson.id)) continue;
    const st = lessonStates[lesson.id];
    const exposures = st?.exposures ?? 0;
    if (exposures >= 1) {
      const bundleReview = sources.find(
        (s) => s.kind === "review" && !s.locked && s.coverageRatio >= 0.8 && s.lessonIds.length > 1 && s.lessonIds.includes(lesson.id)
      );
      if (bundleReview) {
        const bundleLessons = bundleReview.lessonIds.map((lid) => allCandidateLessons.find((x) => x.id === lid)).filter((x) => Boolean(x) && !consumedLessonIds.has(x.id));
        if (bundleLessons.length > 1) {
          bundleLessons.forEach((bl) => consumedLessonIds.add(bl.id));
          scheduledGroups.push(bundleLessons);
          continue;
        }
      }
    }
    consumedLessonIds.add(lesson.id);
    scheduledGroups.push([lesson]);
  }
  const comparisons = {};
  const questionsNeeded = [];
  const rawItems = [];
  for (const group of scheduledGroups) {
    const primary = group[0];
    const subName = CATALOG_SUBJECTS.find((s) => s.id === primary.subjectId)?.nameAr ?? primary.subjectId;
    const res = selectBestSourceForLessons({
      lessons: group,
      student,
      allSources: sources,
      teachers: CATALOG_TEACHERS,
      lessonStates,
      exams,
      todayIso
    });
    const nodeKind = res.chosen?.kind === "review" ? "review" : "lesson";
    const title = group.length > 1 ? `مراجعة ${primary.chapterTitle} (${formatLessonsCountAr(group.length)})` : primary.titleAr;
    const status = res.needsExplanationQuestion ? "needs_explanation" : "upcoming";
    rawItems.push({
      group,
      subjectId: primary.subjectId,
      subjectName: subName,
      kind: nodeKind,
      title: assertCalmEgyptianCopy(title),
      minutes: res.chosen?.actualDurationMin ?? 30,
      reasonText: assertCalmEgyptianCopy(res.reasonText),
      reasonRuleId: res.reasonRuleId,
      reasonSource: res.reasonSource,
      confidence: res.confidence,
      sourceId: res.chosen?.id ?? null,
      status,
      optionalDepth: group.every((l) => Boolean(l.optionalDepth)),
      pinnedDate: existingPinnedDates[primary.id],
      comparison: res.comparison
    });
  }
  const windowDays = thinForWindowDays ?? 7;
  const totalWindowCap = windowDays * cap;
  let runningEst = rawItems.reduce((acc, it) => acc + it.minutes, 0);
  const droppedNodeTitles = [];
  const keptItems = [];
  for (let i = rawItems.length - 1; i >= 0; i--) {
    const it = rawItems[i];
    if (runningEst > totalWindowCap && it.optionalDepth && !urgentSubjects.has(it.subjectId)) {
      runningEst -= it.minutes;
      droppedNodeTitles.push(it.title);
    } else {
      keptItems.unshift(it);
    }
  }
  const finalNodesQueue = [];
  for (const item of keptItems) {
    const baseId = `node_${item.group.map((l) => l.id).join("_")}`;
    const lessonsLabels = item.group.map((l) => l.titleAr);
    const chosenSource = item.sourceId ? sources.find((s) => s.id === item.sourceId) ?? null : null;
    if (mode === "time" && item.minutes > cap) {
      const part1Min = cap;
      const part2Min = Math.max(10, item.minutes - cap);
      const id1 = `${baseId}_p1`;
      const id2 = `${baseId}_p2`;
      if (item.comparison) {
        comparisons[id1] = { ...item.comparison, nodeId: id1 };
        comparisons[id2] = { ...item.comparison, nodeId: id2 };
      }
      finalNodesQueue.push({
        id: id1,
        kind: item.kind,
        title: `${item.title} — الجزء 1`,
        subjectId: item.subjectId,
        subjectName: item.subjectName,
        linkedLessonIds: item.group.map((l) => l.id),
        lessonLabels: lessonsLabels,
        estimatedMinutes: part1Min,
        partIndex: 1,
        partTotal: 2,
        dueDate: item.pinnedDate ?? todayIso,
        status: item.status,
        reason: item.reasonText,
        reasonRuleId: item.reasonRuleId,
        reasonSource: item.reasonSource,
        selectedSourceId: item.sourceId,
        comparison: item.comparison ? { ...item.comparison, nodeId: id1 } : void 0,
        source: chosenSource?.source ?? item.reasonSource,
        confidence: item.confidence,
        created_at: (/* @__PURE__ */ new Date()).toISOString(),
        version: nextVersion,
        optionalDepth: item.optionalDepth
      });
      finalNodesQueue.push({
        id: id2,
        kind: item.kind,
        title: `${item.title} — الجزء 2`,
        subjectId: item.subjectId,
        subjectName: item.subjectName,
        linkedLessonIds: item.group.map((l) => l.id),
        lessonLabels: lessonsLabels,
        estimatedMinutes: Math.min(maxAllowedDailyMin, part2Min),
        partIndex: 2,
        partTotal: 2,
        dueDate: item.pinnedDate ?? addDaysIso(todayIso, 1),
        status: item.status,
        reason: `${item.reasonText} (تكميل الجزء التاني في ميزانية يومك)`,
        reasonRuleId: item.reasonRuleId,
        reasonSource: item.reasonSource,
        selectedSourceId: item.sourceId,
        comparison: item.comparison ? { ...item.comparison, nodeId: id2 } : void 0,
        source: chosenSource?.source ?? item.reasonSource,
        confidence: item.confidence,
        created_at: (/* @__PURE__ */ new Date()).toISOString(),
        version: nextVersion,
        optionalDepth: item.optionalDepth
      });
    } else {
      if (item.comparison) {
        comparisons[baseId] = { ...item.comparison, nodeId: baseId };
      }
      if (item.status === "needs_explanation") {
        questionsNeeded.push({
          nodeId: baseId,
          lessonId: item.group[0].id,
          subjectName: item.subjectName
        });
      }
      finalNodesQueue.push({
        id: baseId,
        kind: item.kind,
        title: item.title,
        subjectId: item.subjectId,
        subjectName: item.subjectName,
        linkedLessonIds: item.group.map((l) => l.id),
        lessonLabels: lessonsLabels,
        estimatedMinutes: item.minutes,
        dueDate: item.pinnedDate ?? todayIso,
        status: item.status,
        reason: item.reasonText,
        reasonRuleId: item.reasonRuleId,
        reasonSource: item.reasonSource,
        selectedSourceId: item.sourceId,
        comparison: item.comparison ? { ...item.comparison, nodeId: baseId } : void 0,
        source: chosenSource?.source ?? item.reasonSource,
        confidence: item.confidence,
        created_at: (/* @__PURE__ */ new Date()).toISOString(),
        version: nextVersion,
        optionalDepth: item.optionalDepth
      });
    }
  }
  const maxExamOffset = exams.filter((e) => e.date && e.confidence >= 60).map(
    (e) => Math.round((Date.parse(e.date + "T00:00:00Z") - Date.parse(todayIso + "T00:00:00Z")) / 864e5)
  ).filter((diff) => diff >= 0 && diff <= 14).reduce((mx, diff) => Math.max(mx, diff), 0);
  const horizonDays = Math.max(
    7,
    Math.min(15, Math.max(thinForWindowDays ? thinForWindowDays + 1 : 7, maxExamOffset + 1))
  );
  const days = [];
  for (let d = 0; d < horizonDays; d++) {
    const date = addDaysIso(todayIso, d);
    const examsOnDay = exams.filter((e) => e.date === date && e.confidence >= 60);
    const examsTomorrow = exams.filter((e) => e.date === addDaysIso(date, 1) && e.confidence >= 60);
    const isBuffer = examsTomorrow.length > 0 && d > 0;
    const nodes = d === 0 ? [...existingCompletedToday] : [];
    if (isBuffer) {
      const targetExam = examsTomorrow[0];
      nodes.push({
        id: `node_buffer_${targetExam.id}_${date}`,
        kind: "buffer",
        title: `تثبيت خفيف قبل امتحان ${targetExam.subjectName}`,
        subjectId: targetExam.subjectId,
        subjectName: targetExam.subjectName,
        linkedLessonIds: targetExam.lessonIds,
        lessonLabels: targetExam.lessonIds.map((lid) => CATALOG_LESSONS.find((l) => l.id === lid)?.titleAr ?? lid).slice(0, 3),
        estimatedMinutes: Math.min(30, cap),
        dueDate: date,
        status: "upcoming",
        reason: "آخر 24 ساعة قبل الامتحان للتثبيت بس، من غير أي شرح جديد",
        reasonRuleId: "RULE_24H_EXAM_FREEZE",
        reasonSource: targetExam.dateSource,
        selectedSourceId: null,
        source: targetExam.dateSource,
        confidence: targetExam.confidence,
        created_at: (/* @__PURE__ */ new Date()).toISOString(),
        version: nextVersion
      });
    }
    for (const ex of examsOnDay) {
      nodes.push({
        id: `node_exam_${ex.id}`,
        kind: "exam",
        title: `امتحان ${ex.type === "monthly" ? "شهري" : "مقرر"}: ${ex.subjectName}`,
        subjectId: ex.subjectId,
        subjectName: ex.subjectName,
        linkedLessonIds: ex.lessonIds,
        lessonLabels: ex.lessonIds.map((lid) => CATALOG_LESSONS.find((l) => l.id === lid)?.titleAr ?? lid).slice(0, 3),
        estimatedMinutes: Math.min(45, cap),
        dueDate: date,
        status: "upcoming",
        reason: ex.confirmed ? `امتحان مؤكد من: ${ex.dateSource}` : `امتحان متوقع (${ex.dateLabel}) — المصدر: ${ex.dateSource}`,
        reasonRuleId: "RULE_EXAM_MILESTONE",
        reasonSource: ex.dateSource,
        selectedSourceId: null,
        source: ex.dateSource,
        confidence: ex.confidence,
        created_at: (/* @__PURE__ */ new Date()).toISOString(),
        version: nextVersion
      });
    }
    days.push({
      date,
      dayLabel: formatDayLabelAr(date, todayIso),
      capMin: cap,
      loadMin: nodes.reduce((s, n) => s + n.estimatedMinutes, 0),
      nodes,
      isBuffer,
      examIds: examsOnDay.map((e) => e.id)
    });
  }
  const unpinned = [];
  for (const node of finalNodesQueue) {
    const lessonId = node.linkedLessonIds[0];
    const pinnedDate = existingPinnedDates[lessonId];
    if (pinnedDate) {
      const targetDay = days.find((d) => d.date === pinnedDate);
      if (targetDay && !targetDay.isBuffer) {
        node.dueDate = targetDay.date;
        targetDay.nodes.push(node);
        targetDay.loadMin += node.estimatedMinutes;
        continue;
      }
    }
    unpinned.push(node);
  }
  let cursor = 0;
  for (const node of unpinned) {
    let placed = false;
    for (let attempt = 0; attempt < days.length; attempt++) {
      const dayIdx = (cursor + attempt) % days.length;
      const day = days[dayIdx];
      if (dayIdx < cursor) continue;
      const nextDayHasExamForSubj = exams.some(
        (e) => e.subjectId === node.subjectId && e.confidence >= 60 && (e.date === day.date || e.date === addDaysIso(day.date, 1))
      );
      if (nextDayHasExamForSubj && node.kind === "lesson") continue;
      const sameLessonAlreadyOnDay = day.nodes.some(
        (existing) => existing.kind !== "buffer" && existing.linkedLessonIds.some((lid) => node.linkedLessonIds.includes(lid))
      );
      if (sameLessonAlreadyOnDay) continue;
      const activeDayNewNodes = day.nodes.filter((n) => n.kind === "lesson" || n.kind === "review").length;
      if (mode === "task") {
        if (day.isBuffer || activeDayNewNodes >= 1) continue;
      } else {
        if (day.isBuffer) continue;
        if (activeDayNewNodes >= 3) continue;
        const proposedLoad = day.loadMin + node.estimatedMinutes;
        const hardCap = day.nodes.filter((n) => n.status !== "done").length === 0 ? Math.max(maxAllowedDailyMin, cap) : maxAllowedDailyMin;
        if (proposedLoad > hardCap) continue;
      }
      node.dueDate = day.date;
      day.nodes.push(node);
      day.loadMin += node.estimatedMinutes;
      if (mode === "task") cursor = dayIdx + 1;
      placed = true;
      break;
    }
    if (!placed) {
      const tailIdx = days.findIndex((d, idx) => idx >= cursor && !d.isBuffer && d.loadMin + node.estimatedMinutes <= maxAllowedDailyMin);
      if (tailIdx >= 0) {
        node.dueDate = days[tailIdx].date;
        days[tailIdx].nodes.push(node);
        days[tailIdx].loadMin += node.estimatedMinutes;
      }
    }
  }
  let activeAssigned = false;
  for (const day of days) {
    for (const node of day.nodes) {
      if (node.status === "done" || node.kind === "buffer" || node.kind === "exam") continue;
      if (!activeAssigned) {
        if (node.status !== "needs_explanation") {
          node.status = "active";
        }
        activeAssigned = true;
      } else if (node.status === "active") {
        node.status = "upcoming";
      }
    }
  }
  return {
    plan: {
      version: nextVersion,
      mode,
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      days,
      droppedNodeTitles
    },
    comparisons,
    questionsNeeded
  };
}

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/engine.ts
var CoreBoundaryError = class extends Error {
  status;
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
};
function toUIConfidence(score, source) {
  const t = confidenceTier(score, source);
  return t === "rejected" ? "unconfirmed" : t;
}
function daysUntilExam(todayIso, exams) {
  const valid = exams.filter((e) => e.date && e.confidence >= 60 && e.date >= todayIso).map((e) => Math.max(1, Math.round((Date.parse(e.date + "T00:00:00Z") - Date.parse(todayIso + "T00:00:00Z")) / 864e5)));
  if (valid.length === 0) return void 0;
  return Math.min(...valid);
}
function saveUndoCheckpoint(state) {
  const v = state.currentPlan.version;
  state.planHistory[v] = structuredClone(state.currentPlan);
  state.previousStatesForUndo[v] = {
    lessonStates: structuredClone(state.lessonStates),
    student: structuredClone(state.student)
  };
  const keys = Object.keys(state.planHistory).map(Number).sort((a, b) => a - b);
  while (keys.length > 10) {
    const old = keys.shift();
    delete state.planHistory[old];
    delete state.previousStatesForUndo[old];
  }
}
function collectPinnedAndCompleted(state) {
  const completedToday = [];
  const pinnedDates = {};
  const todayDay = state.currentPlan.days.find((d) => d.date === state.todayIso);
  if (todayDay) {
    for (const n of todayDay.nodes) {
      if (n.status === "done") completedToday.push(structuredClone(n));
    }
  }
  for (const d of state.decisions) {
    if (d.eventType === "student.rescheduled" && !d.undoneAt) {
      const lid = typeof d.inputs.lessonId === "string" ? d.inputs.lessonId : null;
      const target = typeof d.inputs.targetDate === "string" ? d.inputs.targetDate : null;
      if (lid && target) pinnedDates[lid] = target;
    }
  }
  return { completedToday, pinnedDates };
}
function recordDecision(state, partial, prevVersion, newVersion) {
  const d = {
    ...partial,
    id: `dec_${Date.now()}_${state.decisions.length + 1}`,
    summary: assertCalmEgyptianCopy(partial.summary),
    reason: assertCalmEgyptianCopy(partial.reason),
    previousPlanVersion: prevVersion,
    newPlanVersion: newVersion,
    source: "محرك قرار SIE",
    confidence: 94,
    created_at: (/* @__PURE__ */ new Date()).toISOString(),
    version: newVersion
  };
  state.decisions.unshift(d);
  return d;
}
function applyCoreEvent(state, rawEvent) {
  const parsed = CoreEventSchema.safeParse(rawEvent);
  if (!parsed.success) {
    throw new CoreBoundaryError(`نوع حدث أو بيانات غير مقبولة عند بوابة المحرك: ${parsed.error.issues[0]?.message ?? "invalid"}`, 400);
  }
  const event = parsed.data;
  if (state.processedIdempotencyKeys[event.idempotencyKey]) {
    return { state, deduped: true };
  }
  applyMemoryDecay(state, (/* @__PURE__ */ new Date()).toISOString());
  const prevVersion = state.currentPlan.version;
  const nextVersion = prevVersion + 1;
  saveUndoCheckpoint(state);
  let emittedDecision;
  let emittedQuestion;
  let suppressReplanCard = false;
  if (event.type === "teacher.announcement") {
    const { announcementId, rawText, teacherId, subjectId, choiceId } = event.payload;
    if (choiceId && announcementId) {
      const ann = state.announcements.find((a) => a.id === announcementId);
      const q = state.questions.find((qq) => qq.targetId === announcementId);
      if (q) q.answeredChoiceId = choiceId;
      if (choiceId === "unsure") {
        if (q) q.dismissed = true;
        state.processedIdempotencyKeys[event.idempotencyKey] = {
          at: (/* @__PURE__ */ new Date()).toISOString(),
          status: 200,
          summary: "أبقينا الإعلان غير مؤكد بناءً على اختيار الطالب"
        };
        return { state, deduped: false };
      }
      if (ann && choiceId.startsWith("set_")) {
        const chosenDate = choiceId.slice(4);
        ann.effectiveDate = chosenDate;
        ann.effectiveDateLabel = chosenDate;
        ann.confidence = 86;
        ann.enteredPlan = true;
        const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
        const built = buildDeterministicPlan({
          student: state.student,
          lessonStates: state.lessonStates,
          sources: state.sources,
          exams: state.exams,
          todayIso: state.todayIso,
          nextVersion,
          existingCompletedToday: completedToday,
          existingPinnedDates: pinnedDates,
          thinForWindowDays: daysUntilExam(state.todayIso, state.exams)
        });
        state.currentPlan = built.plan;
        emittedDecision = recordDecision(
          state,
          {
            authority: "autonomous",
            eventId: event.idempotencyKey,
            eventType: event.type,
            inputs: { announcementId, chosenDate },
            ruleFired: "RULE_ANNOUNCEMENT_CONFIRMED",
            summary: `أضفنا ميعاد ${ann.teacherName} (${chosenDate}) في الخطة`,
            reason: "أكدت الميعاد بنفسك فدخل الحسابات الرسمية للخطة",
            undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
          },
          prevVersion,
          nextVersion
        );
        ann.decisionId = emittedDecision.id;
      }
    } else if (rawText) {
      const parsedAnn = parseTeacherAnnouncement(rawText, state.todayIso);
      const teacher = CATALOG_TEACHERS.find((t) => t.id === teacherId) ?? CATALOG_TEACHERS.find((t) => t.subjectId === subjectId) ?? CATALOG_TEACHERS[0];
      const subName = CATALOG_SUBJECTS.find((s) => s.id === teacher.subjectId)?.nameAr ?? "اللغة العربية";
      const newAnnId = `ann_${Date.now()}`;
      const newQId = parsedAnn.needsConfirmationQuestion ? `q_${newAnnId}` : null;
      state.announcements.unshift({
        id: newAnnId,
        teacherId: teacher.id,
        teacherName: teacher.nameAr,
        subjectId: teacher.subjectId,
        subjectName: subName,
        kind: parsedAnn.kind,
        originalText: rawText,
        effectiveDate: parsedAnn.effectiveDateIso,
        effectiveDateLabel: parsedAnn.effectiveDateLabel,
        lessonIds: [],
        enteredPlan: !parsedAnn.needsConfirmationQuestion,
        decisionId: null,
        questionId: newQId,
        expiresAt: addDaysIso(state.todayIso, 90) + "T10:00:00.000Z",
        source: `إعلان ${teacher.nameAr}`,
        confidence: parsedAnn.confidence,
        created_at: (/* @__PURE__ */ new Date()).toISOString(),
        version: nextVersion
      });
      if (parsedAnn.needsConfirmationQuestion && newQId) {
        emittedQuestion = {
          id: newQId,
          kind: "announcement_date",
          targetId: newAnnId,
          text: `${teacher.nameAr} بعت إعلان من غير تاريخ محدد ("${rawText.slice(0, 60)}") — تحب نسجل ميعاده إمتى؟`,
          contextLabel: "إعلان محتاج تأكيد واحد",
          choices: [
            { id: `set_${addDaysIso(state.todayIso, 3)}`, label: "بعد 3 أيام" },
            { id: `set_${addDaysIso(state.todayIso, 6)}`, label: "الأسبوع الجاي" },
            { id: "unsure", label: "مش متأكد" }
          ],
          askedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        state.questions.unshift(emittedQuestion);
        state.processedIdempotencyKeys[event.idempotencyKey] = {
          at: (/* @__PURE__ */ new Date()).toISOString(),
          status: 200,
          summary: "stored_unconfirmed_announcement"
        };
        return { state, question: emittedQuestion, deduped: false };
      } else {
        const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
        const built = buildDeterministicPlan({
          student: state.student,
          lessonStates: state.lessonStates,
          sources: state.sources,
          exams: state.exams,
          todayIso: state.todayIso,
          nextVersion,
          existingCompletedToday: completedToday,
          existingPinnedDates: pinnedDates
        });
        state.currentPlan = built.plan;
        emittedDecision = recordDecision(
          state,
          {
            authority: "autonomous",
            eventId: event.idempotencyKey,
            eventType: event.type,
            inputs: { announcementId: newAnnId },
            ruleFired: "RULE_ANNOUNCEMENT_PARSED",
            summary: `حدّثنا الخطة بناءً على إعلان ${teacher.nameAr}`,
            reason: `الإعلان حمل تاريخ محدد (${parsedAnn.effectiveDateLabel}) ودخل الخطة`,
            undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
          },
          prevVersion,
          nextVersion
        );
      }
    }
  } else if (event.type === "content.review.published" || event.type === "content.lecture.published") {
    const src = state.sources.find((s) => s.id === event.payload.sourceId);
    if (!src) throw new CoreBoundaryError("المصدر المطلوب غير موجود في الفهرس", 404);
    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    const built = buildDeterministicPlan({
      student: state.student,
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: completedToday,
      existingPinnedDates: pinnedDates,
      thinForWindowDays: daysUntilExam(state.todayIso, state.exams)
    });
    state.currentPlan = built.plan;
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { sourceId: src.id },
        ruleFired: src.kind === "review" ? "RULE_REVIEW_PUBLISHED" : "RULE_LECTURE_PUBLISHED",
        summary: `أعدنا ترتيب خطوتك بعد نشر ${src.label}`,
        reason: `المصدر يغطي ${formatLessonsCountAr(src.lessonIds.length)} وبيدخل حسب قواعد المراجعة والشرح`,
        affectedSubjectId: src.subjectId,
        undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
      },
      prevVersion,
      nextVersion
    );
  } else if (event.type === "exam.scheduled") {
    let exam = state.exams.find((e) => e.id === event.payload.examId);
    if (!exam) {
      exam = {
        id: event.payload.examId,
        type: "monthly",
        subjectId: "ARB_G2_BAC",
        subjectName: "اللغة العربية",
        lessonIds: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
        date: event.payload.date ?? addDaysIso(state.todayIso, 10),
        dateLabel: event.payload.date ?? addDaysIso(state.todayIso, 10),
        confirmed: event.payload.confirmed ?? false,
        dateSource: event.payload.confirmed ? "تأكيد الطالب" : "إعلان المدرس",
        source: event.payload.confirmed ? "تأكيد الطالب" : "إعلان المدرس",
        confidence: event.payload.confirmed ? 95 : 72,
        created_at: (/* @__PURE__ */ new Date()).toISOString(),
        version: nextVersion
      };
      state.exams.unshift(exam);
    } else {
      if (event.payload.date) {
        exam.date = event.payload.date;
        exam.dateLabel = event.payload.date;
      }
      if (typeof event.payload.confirmed === "boolean") {
        exam.confirmed = event.payload.confirmed;
        exam.confidence = event.payload.confirmed ? 96 : 72;
      }
    }
    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    const built = buildDeterministicPlan({
      student: state.student,
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: completedToday,
      existingPinnedDates: pinnedDates,
      thinForWindowDays: daysUntilExam(state.todayIso, state.exams)
    });
    state.currentPlan = built.plan;
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { examId: exam.id, date: exam.date },
        ruleFired: "RULE_EXAM_RERANK",
        summary: `ظبطنا الخطة على ميعاد امتحان ${exam.subjectName} مع يوم احتياطي قبله`,
        reason: exam.confirmed ? "رتّبنا المراجعة قبل الامتحان المؤكد ومن غير محتوى جديد في آخر 24 ساعة" : "الامتحان لسه متوقع من إعلان، فرتّبنا الخطة مع يوم احتياطي تحسّبًا له",
        affectedSubjectId: exam.subjectId,
        undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
      },
      prevVersion,
      nextVersion
    );
  } else if (event.type === "student.completed") {
    const { nodeId, actualMin } = event.payload;
    let targetNode;
    for (const day of state.currentPlan.days) {
      const found = day.nodes.find((n) => n.id === nodeId);
      if (found) {
        targetNode = found;
        break;
      }
    }
    if (!targetNode) throw new CoreBoundaryError("الخطوة المطلوبة مش موجودة في الخطة الحالية", 404);
    targetNode.status = "done";
    const dur = actualMin ?? targetNode.estimatedMinutes;
    state.actualSessionDurationsMin.push(dur);
    for (const lid of targetNode.linkedLessonIds) {
      const cur = state.lessonStates[lid];
      if (cur) {
        cur.exposures += 1;
        cur.covered = true;
        if (!targetNode.partTotal || targetNode.partIndex === targetNode.partTotal) {
          cur.confirmedCompletion = true;
        }
        cur.lastExposureAt = (/* @__PURE__ */ new Date()).toISOString();
        cur.lastSourceId = targetNode.selectedSourceId;
        cur.needsExplanation = false;
      }
      state.evidences.unshift({
        id: `ev_${Date.now()}_${lid}`,
        lessonId: lid,
        nodeId,
        studentConfirmation: true,
        actualTimeSpentMin: dur,
        quizResultPct: null,
        absentDay: false,
        understood: true,
        source: "تأكيد الطالب من المحور",
        confidence: 78,
        created_at: (/* @__PURE__ */ new Date()).toISOString(),
        version: nextVersion
      });
    }
    let activatedNext = false;
    for (const day of state.currentPlan.days) {
      for (const n of day.nodes) {
        if (n.status === "done" || n.kind === "buffer" || n.kind === "exam") continue;
        if (!activatedNext) {
          n.status = "active";
          activatedNext = true;
        }
      }
    }
    state.currentPlan.version = nextVersion;
    state.currentPlan.generatedAt = (/* @__PURE__ */ new Date()).toISOString();
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { nodeId, actualMin: dur },
        ruleFired: "RULE_STUDENT_COMPLETED",
        summary: `سجّلنا إنهاء ${targetNode.title}`,
        reason: "تأكيدك دخل سجل التغطية والخطوة الجاية اتفتحت",
        nodeId,
        affectedSubjectId: targetNode.subjectId,
        undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
      },
      prevVersion,
      nextVersion
    );
    emittedQuestion = checkBehavioralCapCalibration(state) ?? void 0;
  } else if (event.type === "student.absent") {
    if (!state.recentAbsentDates.includes(event.payload.date)) {
      state.recentAbsentDates.push(event.payload.date);
    }
    if (state.recentAbsentDates.length >= 3) {
      const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
      const built = buildDeterministicPlan({
        student: state.student,
        lessonStates: state.lessonStates,
        sources: state.sources,
        exams: state.exams,
        todayIso: state.todayIso,
        nextVersion,
        existingCompletedToday: completedToday,
        existingPinnedDates: pinnedDates,
        thinForWindowDays: 5
      });
      state.currentPlan = built.plan;
      const dropped = built.plan.droppedNodeTitles;
      const reasonText = dropped.length > 0 ? `خففنا ${dropped.slice(0, 2).join(" و")} عشان الخطة تناسب الأيام الجاية من غير تكديس` : "الخطة دلوقتي متوزعة على أيام أكتر عشان تمشي في نفس وقتك اليومي";
      emittedDecision = recordDecision(
        state,
        {
          authority: "autonomous",
          eventId: event.idempotencyKey,
          eventType: event.type,
          inputs: { absentDates: state.recentAbsentDates },
          ruleFired: "RULE_ABSENT_3D_REPLAN",
          summary: "الخطة دلوقتي متوزعة بهدوء على الأيام الجاية، وخطوة النهارده جاهزة",
          reason: reasonText,
          nodeId: built.plan.days[0]?.nodes[0]?.id,
          undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
        },
        prevVersion,
        nextVersion
      );
    } else {
      state.currentPlan.version = nextVersion;
    }
  } else if (event.type === "plan.missed") {
    const { nodeId, cause } = event.payload;
    let targetNode;
    for (const day of state.currentPlan.days) {
      const found = day.nodes.find((n) => n.id === nodeId);
      if (found) {
        targetNode = found;
        break;
      }
    }
    if (!targetNode) throw new CoreBoundaryError("الخطوة مش موجودة في الخطة", 404);
    const subId = targetNode.subjectId;
    if (cause === "not_understood") {
      for (const lid of targetNode.linkedLessonIds) {
        const ls = state.lessonStates[lid];
        if (ls) {
          ls.needsExplanation = true;
          if (targetNode.selectedSourceId && !ls.failedSourceIds.includes(targetNode.selectedSourceId)) {
            ls.failedSourceIds.push(targetNode.selectedSourceId);
          }
        }
      }
      const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
      const built = buildDeterministicPlan({
        student: state.student,
        lessonStates: state.lessonStates,
        sources: state.sources,
        exams: state.exams,
        todayIso: state.todayIso,
        nextVersion,
        existingCompletedToday: completedToday,
        existingPinnedDates: pinnedDates,
        thinForWindowDays: daysUntilExam(state.todayIso, state.exams)
      });
      state.currentPlan = built.plan;
      const qNeed = built.questionsNeeded[0];
      if (qNeed) {
        emittedQuestion = {
          id: `q_explain_${nodeId}_${Date.now()}`,
          kind: "not_understood_source",
          targetId: nodeId,
          text: `مفيش شرح بديل تاني جاهز لدرس "${targetNode.title}" — إيه أكتر حاجة وقفت معاك؟`,
          contextLabel: "تحديد نوع الشرح المناسب",
          choices: [
            { id: "need_examples", label: "محتاج أمثلة وحل خطوة بخطوة" },
            { id: "fast_pace", label: "المدرس كان سريع ومحتاج تأسيس أهدى" },
            { id: "unsure", label: "مش متأكد" }
          ],
          askedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        state.questions.unshift(emittedQuestion);
      }
      emittedDecision = recordDecision(
        state,
        {
          authority: "autonomous",
          eventId: event.idempotencyKey,
          eventType: event.type,
          inputs: { nodeId, cause, excludedSource: targetNode.selectedSourceId },
          ruleFired: qNeed ? "RULE_EXPLAIN_4_NEEDS_QUESTION" : "RULE_EXPLAIN_4_ALT_TEACHER",
          summary: qNeed ? `علّمنا "${targetNode.title}" كمحتاج توضيح وسألناك سؤال واحد` : `غيّرنا مصدر "${targetNode.title}" لشرح مدرس تاني أسهل في النقطة دي`,
          reason: "الشرح اللي فات ما كانش واضح، فمستحيل نكرره بنفس الطريقة",
          nodeId,
          affectedSubjectId: subId,
          undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
        },
        prevVersion,
        nextVersion
      );
    } else {
      const tomorrowIso = addDaysIso(state.todayIso, 1);
      for (const lid of targetNode.linkedLessonIds) {
        const d = recordDecision(
          state,
          {
            authority: "autonomous",
            eventId: event.idempotencyKey,
            eventType: event.type,
            inputs: { nodeId, cause, lessonId: lid, targetDate: tomorrowIso },
            ruleFired: cause === "estimate_too_big" ? "RULE_SPLIT_BIG_NODE" : "RULE_DEFER_NO_TIME",
            summary: `أجلنا "${targetNode.title}" لبكرة في حدود ميزانيتك`,
            reason: cause === "estimate_too_big" ? "الوقت المقدر كان أكبر من المتاح فقسمناه" : "ما كانش فيه وقت النهارده فنقلناها لليوم الجاي",
            nodeId,
            affectedSubjectId: subId,
            undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
          },
          prevVersion,
          nextVersion
        );
        emittedDecision = d;
        break;
      }
      const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
      pinnedDates[targetNode.linkedLessonIds[0]] = tomorrowIso;
      const built = buildDeterministicPlan({
        student: state.student,
        lessonStates: state.lessonStates,
        sources: state.sources,
        exams: state.exams,
        todayIso: state.todayIso,
        nextVersion,
        existingCompletedToday: completedToday,
        existingPinnedDates: pinnedDates
      });
      state.currentPlan = built.plan;
    }
  } else if (event.type === "student.rescheduled") {
    const { nodeId, targetDate } = event.payload;
    let foundNode;
    for (const day of state.currentPlan.days) {
      const f = day.nodes.find((n) => n.id === nodeId);
      if (f) {
        foundNode = f;
        break;
      }
    }
    if (!foundNode) throw new CoreBoundaryError("الخطوة مش موجودة في الخطة", 404);
    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    pinnedDates[foundNode.linkedLessonIds[0]] = targetDate;
    const built = buildDeterministicPlan({
      student: state.student,
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: completedToday,
      existingPinnedDates: pinnedDates
    });
    state.currentPlan = built.plan;
    recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { nodeId, lessonId: foundNode.linkedLessonIds[0], targetDate },
        ruleFired: "RULE_STUDENT_RESCHEDULED",
        summary: `نقلت "${foundNode.title}" ليوم ${targetDate}`,
        reason: "قرارك محفوظ واتنفذ في الخطة",
        nodeId,
        affectedSubjectId: foundNode.subjectId,
        undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
      },
      prevVersion,
      nextVersion
    );
    suppressReplanCard = true;
  } else if (event.type === "interview.answered") {
    const { answers, completed, step } = event.payload;
    state.isSeed = false;
    state.student.history.push({
      version: prevVersion,
      recordedAt: (/* @__PURE__ */ new Date()).toISOString(),
      mode: state.student.planMode,
      capMin: state.student.dailyMinuteCap,
      studyWindow: state.student.studyWindow,
      selectedSubjectIds: [...state.student.enrolledSubjectIds],
      teacherBySubject: { ...state.student.teacherBySubject }
    });
    if (answers.capMin) {
      const rawCap = answers.capMin === "variable" ? "variable" : Number(answers.capMin);
      state.student.dailyMinuteCap = rawCap;
      state.student.effectiveCapMinutes = resolveNumericCap(rawCap);
    }
    if (answers.mode === "time" || answers.mode === "task") {
      state.student.planMode = answers.mode;
    } else if (answers.capMin) {
      const det = selectDeterministicMode({
        student: state.student,
        exams: state.exams,
        todayIso: state.todayIso,
        adherenceVariancePct: state.adherenceVariancePct,
        remainingLoadMin: 300
      });
      state.student.planMode = det.mode;
    }
    if (answers.studyWindow === "morning" || answers.studyWindow === "afternoon" || answers.studyWindow === "night") {
      state.student.studyWindow = answers.studyWindow;
    }
    if (answers.nextExamDate && answers.nextExamDate !== "none") {
      const existing = state.exams[0];
      if (existing) {
        existing.date = answers.nextExamDate;
        existing.dateLabel = answers.nextExamDate;
        existing.confirmed = true;
        existing.confidence = 92;
        existing.dateSource = "تأكيد الطالب في الإعداد الأولي";
      }
    }
    if (answers.teachersJson) {
      try {
        const map = JSON.parse(answers.teachersJson);
        state.student.teacherBySubject = { ...state.student.teacherBySubject, ...map };
      } catch {
      }
    }
    if (answers.subjectsCsv) {
      const subs = answers.subjectsCsv.split(",").map((s) => s.trim()).filter(Boolean);
      if (subs.length > 0) state.student.enrolledSubjectIds = subs;
    }
    state.student.interviewCompleted = completed;
    state.student.interviewStep = completed ? 6 : Math.max(state.student.interviewStep, step ?? 1);
    const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
    const built = buildDeterministicPlan({
      student: state.student,
      lessonStates: state.lessonStates,
      sources: state.sources,
      exams: state.exams,
      todayIso: state.todayIso,
      nextVersion,
      existingCompletedToday: completedToday,
      existingPinnedDates: pinnedDates,
      thinForWindowDays: daysUntilExam(state.todayIso, state.exams)
    });
    state.currentPlan = built.plan;
    emittedDecision = recordDecision(
      state,
      {
        authority: "autonomous",
        eventId: event.idempotencyKey,
        eventType: event.type,
        inputs: { completed, step: state.student.interviewStep },
        ruleFired: completed ? "RULE_INTERVIEW_COMPLETED" : "RULE_INTERVIEW_PROVISIONAL",
        summary: completed ? "جهّزنا خطتك المبدئية بناءً على اختياراتك" : "عملنالك خطة مبدئية تقدر تبدأ بيها وتكمل الأسئلة بعدين",
        reason: `الوضع: ${state.student.planMode === "time" ? `بالوقت (${state.student.effectiveCapMinutes} د)` : "بالمهمة الواحدة"}`,
        undoUntil: null
      },
      prevVersion,
      nextVersion
    );
  }
  state.processedIdempotencyKeys[event.idempotencyKey] = {
    at: (/* @__PURE__ */ new Date()).toISOString(),
    status: 200,
    summary: emittedDecision?.ruleFired ?? "applied"
  };
  return {
    state,
    change: emittedDecision && !suppressReplanCard ? {
      id: emittedDecision.id,
      at: emittedDecision.created_at,
      summary: emittedDecision.summary,
      reason: emittedDecision.reason,
      autonomous: emittedDecision.authority === "autonomous",
      undoUntil: emittedDecision.undoUntil,
      nodeId: emittedDecision.nodeId
    } : void 0,
    question: emittedQuestion,
    deduped: false
  };
}
function switchSettingsAndReplan(state, patch, idempotencyKey) {
  if (state.processedIdempotencyKeys[idempotencyKey]) {
    return { state };
  }
  const prevVersion = state.currentPlan.version;
  const nextVersion = prevVersion + 1;
  saveUndoCheckpoint(state);
  const prevMode = state.student.planMode;
  const totalTrackedNodes = state.currentPlan.days.reduce((a, d) => a + d.nodes.length, 0);
  if (patch.mode) state.student.planMode = patch.mode;
  if (patch.capMin !== void 0) {
    state.student.dailyMinuteCap = patch.capMin;
    state.student.effectiveCapMinutes = resolveNumericCap(patch.capMin);
  }
  if (patch.studyWindow) state.student.studyWindow = patch.studyWindow;
  if (patch.teacherBySubject) {
    state.student.teacherBySubject = { ...state.student.teacherBySubject, ...patch.teacherBySubject };
  }
  const { completedToday, pinnedDates } = collectPinnedAndCompleted(state);
  const built = buildDeterministicPlan({
    student: state.student,
    lessonStates: state.lessonStates,
    sources: state.sources,
    exams: state.exams,
    todayIso: state.todayIso,
    nextVersion,
    existingCompletedToday: completedToday,
    existingPinnedDates: pinnedDates,
    thinForWindowDays: daysUntilExam(state.todayIso, state.exams)
  });
  state.currentPlan = built.plan;
  const isModeSwitch = patch.mode && patch.mode !== prevMode;
  const summary = isModeSwitch ? patch.mode === "time" ? `حوّلنا ${Math.max(1, totalTrackedNodes)} خطوة لخطة بالوقت، ومفيش حاجة اتمسحت` : `حوّلنا ${Math.max(1, totalTrackedNodes)} خطوة لوضع المهمة الواحدة، وكل التقدم محفوظ` : "حدّثنا إعداداتك وأعدنا ترتيب الخطة من غير فقدان أي إنجاز";
  const dec = recordDecision(
    state,
    {
      authority: "ask_one_tap",
      eventId: idempotencyKey,
      eventType: "interview.answered",
      inputs: patch,
      ruleFired: isModeSwitch ? "RULE_MODE_SWITCH_LOSSLESS" : "RULE_SETTINGS_UPDATED",
      summary,
      reason: "التبديل يحافظ على كل الدروس المنجزة ويعدل التوقيتات بس",
      undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString()
    },
    prevVersion,
    nextVersion
  );
  state.processedIdempotencyKeys[idempotencyKey] = {
    at: (/* @__PURE__ */ new Date()).toISOString(),
    status: 200,
    summary: dec.ruleFired
  };
  return {
    state,
    change: {
      id: dec.id,
      at: dec.created_at,
      summary: dec.summary,
      reason: dec.reason,
      autonomous: false,
      undoUntil: dec.undoUntil
    }
  };
}
function undoDecisionById(state, changeId, idempotencyKey) {
  if (state.processedIdempotencyKeys[idempotencyKey]) return state;
  const targetDecision = changeId ? state.decisions.find((d) => d.id === changeId) : state.decisions.find((d) => !d.undoneAt && d.undoUntil && Date.parse(d.undoUntil) > Date.now());
  if (!targetDecision) {
    throw new CoreBoundaryError("مفيش تعديل متاح للتراجع عنه دلوقتي", 404);
  }
  if (targetDecision.undoUntil && Date.parse(targetDecision.undoUntil) < Date.now()) {
    throw new CoreBoundaryError("انتهت مهلة الـ 24 ساعة للتراجع عن التعديل ده", 400);
  }
  const prevPlan = state.planHistory[targetDecision.previousPlanVersion];
  const prevSubState = state.previousStatesForUndo[targetDecision.previousPlanVersion];
  if (prevPlan) {
    state.currentPlan = structuredClone(prevPlan);
  }
  if (prevSubState) {
    state.lessonStates = structuredClone(prevSubState.lessonStates);
    state.student = structuredClone(prevSubState.student);
  }
  targetDecision.undoneAt = (/* @__PURE__ */ new Date()).toISOString();
  state.processedIdempotencyKeys[idempotencyKey] = {
    at: (/* @__PURE__ */ new Date()).toISOString(),
    status: 200,
    summary: "undone"
  };
  return state;
}
function computeBootstrapSnapshot(state) {
  const yearMap = computeYearMap(state);
  const comparisons = {};
  for (const day of state.currentPlan.days) {
    for (const node of day.nodes) {
      if (node.comparison) {
        comparisons[node.id] = { ...node.comparison, nodeId: node.id };
      }
    }
  }
  const enrolledLessons = CATALOG_LESSONS.filter((l) => state.student.enrolledSubjectIds.includes(l.subjectId));
  const coveredCount = enrolledLessons.filter((l) => state.lessonStates[l.id]?.covered).length;
  const coveragePct = enrolledLessons.length > 0 ? Math.round(coveredCount / enrolledLessons.length * 100) : 0;
  const dayOffsets = Array.from({ length: 14 }, (_, idx) => idx - 13);
  const cap = resolveNumericCap(state.student.dailyMinuteCap);
  const daily14 = dayOffsets.map((offset, idx) => {
    const date = addDaysIso(state.todayIso, offset);
    const dObj = /* @__PURE__ */ new Date(date + "T00:00:00Z");
    const dayShort = `${dObj.getUTCDate()}`;
    const isToday = offset === 0;
    let est = 0;
    let actual = 0;
    if (state.scenarioName !== "empty") {
      if (isToday) {
        est = state.currentPlan.days[0]?.loadMin ?? cap;
        actual = state.currentPlan.days[0]?.nodes.filter((n) => n.status === "done").reduce((s, n) => s + n.estimatedMinutes, 0) ?? 0;
      } else if (state.recentAbsentDates.includes(date)) {
        est = 0;
        actual = 0;
      } else {
        est = cap;
        actual = state.actualSessionDurationsMin[idx % Math.max(1, state.actualSessionDurationsMin.length)] ?? 0;
      }
    }
    return { date, dayShort, estimatedMin: est, actualMin: actual, isToday };
  });
  const actual14Min = daily14.reduce((s, d) => s + d.actualMin, 0);
  const estimated14Min = daily14.reduce((s, d) => s + d.estimatedMin, 0);
  const adherencePct = state.scenarioName === "empty" ? 0 : Math.min(100, Math.round(actual14Min / Math.max(1, estimated14Min) * 100));
  const bySubject = state.student.enrolledSubjectIds.map((subId) => {
    const sub = CATALOG_SUBJECTS.find((s) => s.id === subId);
    const lessons = CATALOG_LESSONS.filter((l) => l.subjectId === subId);
    const cov = lessons.filter((l) => state.lessonStates[l.id]?.covered).length;
    const est = lessons.length * 40;
    const act = cov * 38;
    return {
      subjectName: sub?.nameAr ?? subId,
      coveredLessons: cov,
      totalLessons: lessons.length,
      actualMin: act,
      estimatedMin: est,
      reasonId: `prog_${subId}`
    };
  });
  const pendingQuestionObj = state.questions.find((q) => !q.answeredChoiceId && !q.dismissed) ?? null;
  return {
    isSeed: state.isSeed,
    todayIso: state.todayIso,
    plan: {
      version: state.currentPlan.version,
      mode: state.currentPlan.mode,
      generatedAt: state.currentPlan.generatedAt,
      lastKnown: false,
      days: state.currentPlan.days.map((day) => ({
        date: day.date,
        dayLabel: day.dayLabel,
        capMin: day.capMin,
        loadMin: day.loadMin,
        isBuffer: day.isBuffer,
        examIds: day.examIds,
        nodes: day.nodes.map((node) => {
          const matchedSource = node.selectedSourceId ? state.sources.find((x) => x.id === node.selectedSourceId) : void 0;
          const sourceObj = matchedSource ? {
            id: matchedSource.id,
            label: cleanSourceLabel(matchedSource.label),
            teacherName: matchedSource.teacherName,
            platform: matchedSource.platform,
            minutes: matchedSource.actualDurationMin,
            locked: matchedSource.locked,
            thumbnailUrl: matchedSource.thumbnailUrl
          } : node.kind === "buffer" || node.kind === "exam" ? {
            id: `src_ref_${node.id}`,
            label: cleanSourceLabel(node.reasonSource || node.source),
            teacherName: node.subjectName,
            platform: "other",
            minutes: node.estimatedMinutes,
            locked: false
          } : null;
          return {
            id: node.id,
            kind: node.kind,
            title: node.title,
            subjectName: node.subjectName,
            lessonLabels: node.lessonLabels,
            estimateMin: node.estimatedMinutes,
            partIndex: node.partIndex,
            partTotal: node.partTotal,
            dueDate: node.dueDate,
            status: node.status,
            reason: {
              text: node.reason,
              ruleId: node.reasonRuleId,
              source: sourceObj,
              confidence: toUIConfidence(node.confidence, node.source)
            },
            source: sourceObj
          };
        })
      }))
    },
    changes: state.decisions.filter((d) => !d.undoneAt).map((d) => ({
      id: d.id,
      at: d.created_at,
      summary: d.summary,
      reason: d.reason,
      autonomous: d.authority === "autonomous",
      undoUntil: d.undoUntil,
      nodeId: d.nodeId
    })),
    yearMap,
    announcements: state.announcements.filter((a) => confidenceTier(a.confidence, a.source) !== "rejected").map((a) => ({
      id: a.id,
      teacherName: a.teacherName,
      subjectName: a.subjectName,
      kind: a.kind,
      originalText: a.originalText,
      effectiveDateLabel: a.effectiveDateLabel,
      confidence: toUIConfidence(a.confidence, a.source),
      enteredPlan: a.enteredPlan,
      decisionId: a.decisionId,
      questionId: a.questionId,
      at: a.created_at
    })),
    exams: state.exams.filter((e) => confidenceTier(e.confidence, e.source) !== "rejected").map((e) => ({
      id: e.id,
      type: e.type,
      subjectName: e.subjectName,
      dateLabel: e.dateLabel,
      confirmed: e.confirmed && e.confidence >= 60,
      confidence: toUIConfidence(e.confidence, e.source),
      dateSourceLabel: e.dateSource,
      lessonsInScope: e.lessonIds.map(
        (lid) => CATALOG_LESSONS.find((l) => l.id === lid)?.titleAr ?? lid
      )
    })),
    progress: {
      metrics: [
        {
          metricId: "m_actual_est",
          label: "الوقت الفعلي مقابل المتوقع (14 يوم)",
          value: state.scenarioName === "empty" ? "0" : `${actual14Min}/${estimated14Min}`,
          unit: "دقيقة",
          reasonId: "why_actual_est",
          reasonText: `مجموع الدقائق المسجلة في آخر 14 يوم (${actual14Min} دقيقة) مقارنة بالميزانية المتوقعة (${estimated14Min} دقيقة)`
        },
        {
          metricId: "m_coverage",
          label: "التغطية من المنهج",
          value: `${coveragePct}`,
          unit: "%",
          reasonId: "why_coverage",
          reasonText: `${coveredCount} من ${enrolledLessons.length} درس مقرر اتغطوا بأدلة مسجلة`
        },
        {
          metricId: "m_adherence",
          label: "الالتزام الهادئ",
          value: `${adherencePct}`,
          unit: "%",
          reasonId: "why_adherence",
          reasonText: "محسوب من جلساتك الفعلية من غير ما يحاسبك على أيام الراحة أو الظروف"
        }
      ],
      daily14,
      bySubject
    },
    pendingQuestion: pendingQuestionObj ? {
      id: pendingQuestionObj.id,
      text: pendingQuestionObj.text,
      contextLabel: pendingQuestionObj.contextLabel,
      choices: pendingQuestionObj.choices
    } : null,
    settings: {
      mode: state.student.planMode,
      capMin: state.student.dailyMinuteCap,
      studyWindow: state.student.studyWindow,
      interviewCompleted: state.student.interviewCompleted,
      interviewStep: state.student.interviewStep,
      teachers: state.student.enrolledSubjectIds.map((subId) => {
        const sub = CATALOG_SUBJECTS.find((s) => s.id === subId);
        const currentTid = state.student.teacherBySubject[subId];
        const currentTeacher = CATALOG_TEACHERS.find((t) => t.id === currentTid);
        const allForSub = CATALOG_TEACHERS.filter((t) => t.subjectId === subId).map((t) => t.nameAr);
        return {
          subjectId: subId,
          subjectName: sub?.nameAr ?? subId,
          teacherName: currentTeacher?.nameAr ?? allForSub[0] ?? "مدرس المادة",
          availableTeachers: allForSub
        };
      }),
      memory: formatMemoryForUI(state.memoryItems, (/* @__PURE__ */ new Date()).toISOString())
    },
    comparisons
  };
}

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/scenarios.ts
var TODAY_DEFAULT_ISO = "2026-12-15";
function makeBaseStudent(overrides = {}) {
  const enrolled = CATALOG_SUBJECTS.map((s) => s.id);
  return {
    id: "student_bac_eng_cs_1",
    trackId: "BAC_ENG_CS",
    trackNameAr: "البكالوريا المصرية — الهندسة وعلوم الحاسب",
    enrolledSubjectIds: enrolled,
    finalExamApproxDate: "2027-06-05",
    finalExamConfirmed: false,
    dailyMinuteCap: 45,
    effectiveCapMinutes: 45,
    planMode: "time",
    studyWindow: "night",
    timezone: "Africa/Cairo",
    constraints: [
      {
        id: "con_focus_night",
        kind: "focus_window",
        label: "التركيز يقل بعد الساعة 11 بالليل",
        maxHourLocal: 23,
        source: "إعدادات الطالب",
        confidence: 95,
        created_at: "2026-12-01T10:00:00.000Z",
        version: 1
      }
    ],
    teacherBySubject: {
      ARB_G2_BAC: "T_AR_MOHAMED_SALAH",
      ENG1_G2_BAC: "T_EN_AHMED_SOBHY",
      HIS_G2_BAC: "T_HIS_AHMED_GHONIEM",
      PROG_AI_G2_BAC: "T_PROG_KHALED_ASHRAF"
    },
    interviewCompleted: true,
    interviewStep: 6,
    history: [],
    source: "نموذج الطالب الأولي",
    confidence: 90,
    created_at: "2026-12-01T10:00:00.000Z",
    version: 1,
    ...overrides
  };
}
function emptyLessonStates() {
  const rec = {};
  for (const l of CATALOG_LESSONS) {
    rec[l.id] = {
      lessonId: l.id,
      exposures: 0,
      covered: false,
      confirmedCompletion: false,
      lastExposureAt: null,
      lastSourceId: null,
      confidence: 80,
      needsExplanation: false,
      failedSourceIds: []
    };
  }
  return rec;
}
function createScenarioState(scenario = "normal", todayIso = TODAY_DEFAULT_ISO) {
  const student = makeBaseStudent();
  const lessonStates = emptyLessonStates();
  let exams = structuredClone(INITIAL_EXAMS);
  let announcements = structuredClone(INITIAL_ANNOUNCEMENTS);
  const questions = [];
  const decisions = [];
  let recentAbsentDates = [];
  let thinForWindowDays;
  let actualDurations = [42, 45, 38, 45, 40, 44, 41];
  const markDone = (ids) => {
    for (const id of ids) {
      lessonStates[id] = {
        ...lessonStates[id],
        exposures: 2,
        covered: true,
        confirmedCompletion: true,
        lastExposureAt: "2026-12-13T18:00:00.000Z",
        confidence: 92
      };
    }
  };
  if (scenario === "empty") {
    student.interviewCompleted = false;
    student.interviewStep = 0;
    return {
      schemaVersion: 2,
      isSeed: true,
      scenarioName: scenario,
      todayIso,
      student,
      lessonStates,
      sources: structuredClone(CATALOG_SOURCES),
      announcements: [],
      exams,
      evidences: [],
      decisions: [],
      questions: [],
      memoryItems: [],
      currentPlan: {
        version: 0,
        mode: student.planMode,
        generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        days: [],
        droppedNodeTitles: []
      },
      planHistory: {},
      previousStatesForUndo: {},
      processedIdempotencyKeys: {},
      replanCountTodayBySubject: {},
      recentAbsentDates: [],
      adherenceVariancePct: 12,
      actualSessionDurationsMin: [],
      weeksTracked: 1
    };
  }
  if (scenario === "review_seen") {
    for (const id of ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"]) {
      lessonStates[id] = {
        ...lessonStates[id],
        exposures: 1,
        covered: false,
        confirmedCompletion: false,
        lastExposureAt: "2026-12-08T17:00:00.000Z",
        lastSourceId: "SRC_ARB_U1_LEC60",
        confidence: 88
      };
    }
    markDone(["PROG_1_1", "ENG_U1_L1", "HIS_U1_L1"]);
  } else if (scenario === "review_unseen") {
    markDone(["PROG_1_1", "ENG_U1_L1", "HIS_U1_L1"]);
  } else if (scenario === "exam10") {
    markDone(["PROG_1_1", "ENG_U1_L1"]);
    exams = [
      {
        id: "EXAM_ARB_10D",
        type: "monthly",
        subjectId: "ARB_G2_BAC",
        subjectName: "اللغة العربية",
        lessonIds: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
        date: "2026-12-25",
        dateLabel: "الجمعة 25 ديسمبر (متوقع من إعلان المدرس)",
        confirmed: false,
        dateSource: "إعلان قناة بسطتهالك — محتاج تأكيد نهائي",
        source: "قناة أ. محمد صلاح — تليجرام",
        confidence: 72,
        created_at: "2026-12-15T06:00:00.000Z",
        version: 1
      },
      ...INITIAL_EXAMS.slice(1)
    ];
    thinForWindowDays = 10;
  } else if (scenario === "backlog" || scenario === "week_away") {
    markDone(["ARB_U1_L1", "PROG_1_1", "ENG_U1_L1", "HIS_U1_L1"]);
    recentAbsentDates = scenario === "week_away" ? ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"] : ["2026-12-12", "2026-12-13", "2026-12-14"];
    thinForWindowDays = 5;
  } else if (scenario === "mode_switch") {
    student.planMode = "task";
    markDone(["PROG_1_1", "ENG_U1_L1"]);
  } else if (scenario === "not_understood") {
    markDone(["PROG_1_1", "ENG_U1_L1"]);
    lessonStates["ARB_U1_L1"] = {
      ...lessonStates["ARB_U1_L1"],
      exposures: 1,
      needsExplanation: true,
      failedSourceIds: ["SRC_ARB_U1_LEC60"]
    };
  } else if (scenario === "partial_interview") {
    student.interviewCompleted = false;
    student.interviewStep = 3;
    student.dailyMinuteCap = 30;
    student.effectiveCapMinutes = 30;
  } else if (scenario === "year_uncertain") {
    student.finalExamConfirmed = false;
    markDone(["ARB_U1_L1", "PROG_1_1", "ENG_U1_L1", "HIS_U1_L1"]);
  } else {
    markDone(["PROG_1_1", "PROG_1_2", "ENG_U1_L1", "HIS_U1_L1", "ARB_U1_L1"]);
    lessonStates["ARB_U1_L2"].exposures = 1;
    lessonStates["ARB_U1_L3"].exposures = 1;
  }
  if (scenario === "unconfirmed" || scenario === "unclear_announcement") {
    questions.push({
      id: "Q_ANN_PROG_DATE",
      kind: "announcement_date",
      targetId: "ANN_PROG_UNCLEAR_DATE",
      text: "م. خالد أشرف أعلن تأجيل حصة تطبيقات الويب للأسبوع الجاي من غير يوم محدد — تحب نسجلها إمتى؟",
      contextLabel: "إعلان من جروب تليجرام برمجة بكالوريا",
      choices: [
        { id: "set_2026-12-20", label: "الحد 20 ديسمبر" },
        { id: "set_2026-12-22", label: "التلات 22 ديسمبر" },
        { id: "unsure", label: "مش متأكد" }
      ],
      askedAt: "2026-12-15T07:00:00.000Z"
    });
  }
  const built = buildDeterministicPlan({
    student,
    lessonStates,
    sources: CATALOG_SOURCES,
    exams,
    todayIso,
    nextVersion: 1,
    thinForWindowDays
  });
  if (scenario === "dayDone" && built.plan.days[0]) {
    for (const node of built.plan.days[0].nodes) {
      node.status = "done";
      for (const lid of node.linkedLessonIds) {
        lessonStates[lid] = {
          ...lessonStates[lid],
          exposures: lessonStates[lid].exposures + 1,
          covered: true,
          confirmedCompletion: true
        };
      }
    }
  }
  if (scenario === "backlog" || scenario === "week_away") {
    const droppedText = built.plan.droppedNodeTitles.length > 0 ? `خففنا ${built.plan.droppedNodeTitles.slice(0, 2).join(" و")} عشان الخطة تفضل على قد وقتك اليومي` : "وزّعنا الحمل بهدوء على الأيام الجاية عشان مفيش يوم يزيد عن ميزانيتك";
    decisions.unshift({
      id: `dec_init_${scenario}`,
      authority: "autonomous",
      eventId: `evt_init_${scenario}`,
      eventType: "student.absent",
      inputs: { absentDays: recentAbsentDates.length, dropped: built.plan.droppedNodeTitles },
      ruleFired: "RULE_REPLAN_THIN_BEFORE_STACK",
      summary: scenario === "week_away" ? "رتّبنا خطة أخف من غير تراكم بعد الغياب، وخطوة النهارده جاهزة" : "الخطة اتوزعت على الأيام الجاية عشان تناسب ميزانيتك من غير ضغط",
      reason: droppedText,
      nodeId: built.plan.days[0]?.nodes[0]?.id,
      previousPlanVersion: 1,
      newPlanVersion: 1,
      undoUntil: new Date(Date.now() + 24 * 3600 * 1e3).toISOString(),
      source: "محرك التخطيط التلقائي",
      confidence: 92,
      created_at: (/* @__PURE__ */ new Date()).toISOString(),
      version: 1
    });
  }
  if (scenario === "exam10") {
    decisions.unshift({
      id: "dec_initial_plan",
      authority: "autonomous",
      eventId: "evt_initial_plan",
      eventType: "exam.scheduled",
      inputs: { examId: exams[0]?.id },
      ruleFired: "RULE_EXAM_PROBABILISTIC_FIT",
      summary: "رتّبنا الخطة على 10 أيام قبل امتحان العربي مع يوم احتياطي قبله",
      reason: built.plan.days[0]?.nodes[0]?.reason ?? "الأولوية للدروس اللي تغطي الامتحان القريب في حدود ميزانيتك",
      nodeId: built.plan.days[0]?.nodes[0]?.id,
      previousPlanVersion: 1,
      newPlanVersion: 1,
      undoUntil: null,
      source: "محرك القرار",
      confidence: 90,
      created_at: "2026-12-15T06:00:00.000Z",
      version: 1
    });
  } else if (scenario === "normal") {
    decisions.push(
      {
        id: "dec_initial_plan",
        authority: "autonomous",
        eventId: "evt_initial_plan",
        eventType: "content.review.published",
        inputs: { examId: exams[0]?.id },
        ruleFired: "RULE_REVIEW_VS_LECTURE",
        summary: "اخترنا مراجعة مضغوطة للوحدة الأولى بدل إعادة الشرح الكامل",
        reason: built.plan.days[0]?.nodes[0]?.reason ?? "شفت الدروس دي قبل كده والمراجعة بتغطيها في 40 دقيقة قبل الامتحان",
        nodeId: built.plan.days[0]?.nodes[0]?.id,
        previousPlanVersion: 1,
        newPlanVersion: 1,
        undoUntil: new Date(Date.now() + 15 * 3600 * 1e3).toISOString(),
        source: "محرك القرار",
        confidence: 92,
        created_at: "2026-12-15T06:30:00.000Z",
        version: 1
      },
      {
        id: "dec_exam_buffer",
        authority: "autonomous",
        eventId: "evt_exam_buffer",
        eventType: "exam.scheduled",
        inputs: { examId: exams[0]?.id },
        ruleFired: "RULE_EXAM_PROBABILISTIC_FIT",
        summary: "حجزنا يوم احتياطي قبل امتحان العربي المتوقع يوم 24 ديسمبر",
        reason: "عشان آخر 24 ساعة قبل الامتحان تفضل للمراجعة الهادية من غير دروس جديدة",
        previousPlanVersion: 1,
        newPlanVersion: 1,
        undoUntil: new Date(Date.now() + 4 * 3600 * 1e3).toISOString(),
        source: "محرك التخطيط التلقائي",
        confidence: 88,
        created_at: "2026-12-14T19:15:00.000Z",
        version: 1
      },
      {
        id: "dec_cap_setup",
        authority: "ask_one_tap",
        eventId: "evt_cap_setup",
        eventType: "interview.answered",
        inputs: { capMin: student.effectiveCapMinutes, studyWindow: student.studyWindow },
        ruleFired: "RULE_INTERVIEW_COMPLETED",
        summary: "ثبّتنا ميزانية المذاكرة اليومية على 45 دقيقة بالليل",
        reason: "بناءً على اختياراتك في الإعداد الأولي مع راحة بعد الساعة 11 بالليل",
        previousPlanVersion: 1,
        newPlanVersion: 1,
        undoUntil: null,
        source: "اختيار الطالب",
        confidence: 95,
        created_at: "2026-12-13T17:00:00.000Z",
        version: 1
      }
    );
  }
  const memoryItems = [
    {
      id: "mem_cap",
      category: "preference",
      label: "الميزانية اليومية للمذاكرة",
      valueSummary: `${student.effectiveCapMinutes} دقيقة في اليوم (${student.planMode === "time" ? "بالوقت" : "بالمهمة"})`,
      recordedAt: student.created_at,
      expiresAt: null,
      confidence: 95,
      deletable: false
    },
    {
      id: "mem_window",
      category: "constraint",
      label: "وقت التركيز المفضل",
      valueSummary: student.studyWindow === "morning" ? "الصبح — مع راحة بعد 11 بالليل" : student.studyWindow === "afternoon" ? "بعد الضهر — مع راحة بعد 11 بالليل" : "بالليل — من غير مذاكرة بعد 11 بالليل",
      recordedAt: student.created_at,
      expiresAt: null,
      confidence: 95,
      deletable: false
    },
    {
      id: "mem_ann_text",
      category: "announcement_text",
      label: "نص إعلان تأجيل حصة تطبيقات الويب",
      valueSummary: "محتفظ بيه للرجوع له 90 يوم وبعدها يفضل الملخص بس",
      recordedAt: "2026-12-14T15:00:00.000Z",
      expiresAt: "2027-03-14T15:00:00.000Z",
      confidence: 42,
      deletable: true
    }
  ];
  if (scenario === "year_uncertain") {
    exams = exams.map((e) => ({ ...e, confirmed: false, confidence: 40, date: null, dateLabel: "لسه ما اتأكدش" }));
  }
  return {
    schemaVersion: 2,
    isSeed: true,
    scenarioName: scenario,
    todayIso,
    student,
    lessonStates,
    sources: structuredClone(CATALOG_SOURCES),
    announcements,
    exams,
    evidences: [
      {
        id: "ev_hist_1",
        lessonId: "PROG_1_1",
        studentConfirmation: true,
        actualTimeSpentMin: 42,
        quizResultPct: null,
        absentDay: false,
        understood: true,
        source: "سجل الجلسات السابقة",
        confidence: 90,
        created_at: "2026-12-12T18:00:00.000Z",
        version: 1
      }
    ],
    decisions,
    questions,
    memoryItems,
    currentPlan: built.plan,
    planHistory: { [built.plan.version]: structuredClone(built.plan) },
    previousStatesForUndo: {},
    processedIdempotencyKeys: {},
    replanCountTodayBySubject: {},
    recentAbsentDates,
    adherenceVariancePct: scenario === "backlog" ? 28 : 14,
    actualSessionDurationsMin: actualDurations,
    weeksTracked: 2
  };
}

// ../omarabdobltagy-svg/studyflow-platform/overrides/core/http.ts
var VALID_SCENARIOS = /* @__PURE__ */ new Set([
  "normal",
  "empty",
  "dayDone",
  "unconfirmed",
  "backlog",
  "review_seen",
  "review_unseen",
  "exam10",
  "week_away",
  "unclear_announcement",
  "partial_interview",
  "mode_switch",
  "not_understood",
  "year_uncertain"
]);
async function loadOrSeed(store, studentKey, scenarioParam) {
  if (scenarioParam && VALID_SCENARIOS.has(scenarioParam)) {
    const existing2 = await store.load(studentKey);
    if (existing2 && existing2.scenarioName === scenarioParam) {
      return existing2;
    }
    const fresh2 = createScenarioState(scenarioParam);
    await store.save(studentKey, fresh2);
    return fresh2;
  }
  const existing = await store.load(studentKey);
  if (existing) return existing;
  const fresh = createScenarioState("normal");
  await store.save(studentKey, fresh);
  return fresh;
}
async function handleCoreHttp(req, store) {
  try {
    const path = req.path.replace(/^\/api\/core/, "") || "/";
    const method = req.method.toUpperCase();
    const scenarioQuery = req.query.scenario;
    if (method === "GET" && (path === "/bootstrap" || path === "/plan")) {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const snap = computeBootstrapSnapshot(state);
      return { status: 200, body: path === "/plan" ? snap.plan : snap };
    }
    if (method === "GET" && path === "/decisions") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      return { status: 200, body: computeBootstrapSnapshot(state).changes };
    }
    if (method === "GET" && path === "/curriculum/graph") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      return { status: 200, body: computeBootstrapSnapshot(state).yearMap };
    }
    if (method === "GET" && path === "/memory") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      return { status: 200, body: computeBootstrapSnapshot(state).settings.memory };
    }
    if (method === "GET" && path.startsWith("/nodes/") && path.endsWith("/why")) {
      const nodeId = decodeURIComponent(path.slice("/nodes/".length, -"/why".length));
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const snap = computeBootstrapSnapshot(state);
      const comp = snap.comparisons[nodeId];
      if (!comp) return { status: 404, body: { error: "المقارنة غير متاحة لهذه الخطوة" } };
      return { status: 200, body: comp };
    }
    if (method === "POST" && path === "/scenario") {
      const bodyObj = req.body ?? {};
      const sc = bodyObj.scenario && VALID_SCENARIOS.has(bodyObj.scenario) ? bodyObj.scenario : "normal";
      const fresh = createScenarioState(sc);
      await store.save(req.studentKey, fresh);
      return { status: 200, body: computeBootstrapSnapshot(fresh) };
    }
    if (method === "POST" && path === "/events") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, req.body);
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: {
          snapshot: computeBootstrapSnapshot(res.state),
          change: res.change ?? null,
          question: res.question ?? null,
          deduped: res.deduped
        }
      };
    }
    if (method === "POST" && path.startsWith("/plan/nodes/") && path.endsWith("/complete")) {
      const nodeId = decodeURIComponent(path.slice("/plan/nodes/".length, -"/complete".length));
      const bodyObj = req.body ?? {};
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "student.completed",
        idempotencyKey: bodyObj.idempotencyKey || `complete_${nodeId}_${Date.now()}`,
        payload: { nodeId, actualMin: bodyObj.actualMin }
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state), change: res.change ?? null }
      };
    }
    if (method === "POST" && path === "/plan/replan") {
      const bodyObj = req.body ?? {};
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "student.absent",
        idempotencyKey: bodyObj.idempotencyKey || `replan_${Date.now()}`,
        payload: { date: bodyObj.absentDate || state.todayIso }
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state), change: res.change ?? null }
      };
    }
    if (method === "POST" && path === "/plan/undo") {
      const bodyObj = req.body ?? {};
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const next = undoDecisionById(state, bodyObj.changeId, bodyObj.idempotencyKey || `undo_${Date.now()}`);
      await store.save(req.studentKey, next);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(next) } };
    }
    if (method === "POST" && path === "/interview/answers") {
      const bodyObj = req.body ?? {};
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const res = applyCoreEvent(state, {
        type: "interview.answered",
        idempotencyKey: bodyObj.idempotencyKey || `interview_${Date.now()}`,
        payload: {
          answers: bodyObj.answers ?? {},
          completed: bodyObj.completed ?? true,
          step: bodyObj.step
        }
      });
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state), change: res.change ?? null }
      };
    }
    if (method === "POST" && path === "/settings") {
      const bodyObj = req.body ?? {};
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const teacherPatch = bodyObj.teacherChoice ? (() => {
        const match = CATALOG_TEACHERS.find(
          (t) => t.subjectId === bodyObj.teacherChoice.subjectId && t.nameAr === bodyObj.teacherChoice.teacherName
        );
        return match ? { [bodyObj.teacherChoice.subjectId]: match.id } : void 0;
      })() : void 0;
      const res = switchSettingsAndReplan(
        state,
        {
          mode: bodyObj.mode,
          capMin: bodyObj.capMin,
          studyWindow: bodyObj.studyWindow,
          teacherBySubject: teacherPatch
        },
        bodyObj.idempotencyKey || `settings_${Date.now()}`
      );
      await store.save(req.studentKey, res.state);
      return {
        status: 200,
        body: { snapshot: computeBootstrapSnapshot(res.state), change: res.change ?? null }
      };
    }
    if (method === "GET" && path === "/onboarding") {
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      return { status: 200, body: { profile: state.guestProfile ?? null } };
    }
    if (method === "POST" && path === "/onboarding") {
      const bodyObj = req.body ?? {};
      const profile = bodyObj.profile ?? {};
      const subjectIds = Array.isArray(profile.subjectIds)
        ? profile.subjectIds.filter((id) => CATALOG_SUBJECTS.some((s) => s.id === id))
        : [];
      if (subjectIds.length === 0) {
        return { status: 400, body: { error: "\u0644\u0627 \u062a\u0648\u062c\u062f \u0645\u0648\u0627\u062f \u0635\u0627\u0644\u062d\u0629" } };
      }
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const teacherBySubject = {};
      const selections = profile.teacherSelections ?? {};
      for (const [subjectId, value] of Object.entries(selections)) {
        if (typeof value !== "string") continue;
        const match = CATALOG_TEACHERS.find((t) => t.id === value && t.subjectId === subjectId);
        if (match) teacherBySubject[subjectId] = match.id;
      }
      state.student.enrolledSubjectIds = subjectIds;
      state.student.teacherBySubject = { ...(state.student.teacherBySubject ?? {}), ...teacherBySubject };
      state.student.interviewCompleted = true;
      state.guestProfile = {
        studentName: typeof profile.studentName === "string" ? profile.studentName : null,
        phone: typeof profile.phone === "string" ? profile.phone : null,
        age: typeof profile.age === "number" ? profile.age : null,
        systemId: profile.systemId ?? null,
        gradeYear: profile.gradeYear ?? null,
        trackId: profile.trackId ?? null,
        electiveSubjectIds: Array.isArray(profile.electiveSubjectIds) ? profile.electiveSubjectIds : [],
        subjectIds,
        courseModes: profile.courseModes ?? {},
        teacherSchedules: profile.teacherSchedules ?? {},
        teacherScheduleUnfixed: profile.teacherScheduleUnfixed ?? {},
        savedAt: (new Date()).toISOString()
      };
      const res = switchSettingsAndReplan(
        state,
        { teacherBySubject },
        bodyObj.idempotencyKey || `onb_${Date.now()}`
      );
      res.state.guestProfile = state.guestProfile;
      await store.save(req.studentKey, res.state);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(res.state), profile: res.state.guestProfile } };
    }
    if (method === "DELETE" && path.startsWith("/memory/")) {
      const memId = decodeURIComponent(path.slice("/memory/".length));
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const target = state.memoryItems.find((m) => m.id === memId);
      if (!target) return { status: 404, body: { error: "العنصر غير موجود" } };
      if (!target.deletable) return { status: 400, body: { error: "الإعداد الأساسي لا يُحذف" } };
      state.memoryItems = state.memoryItems.filter((m) => m.id !== memId);
      await store.save(req.studentKey, state);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(state) } };
    }
    if (method === "POST" && path.startsWith("/questions/") && path.endsWith("/answer")) {
      const qId = decodeURIComponent(path.slice("/questions/".length, -"/answer".length));
      const bodyObj = req.body ?? {};
      const state = await loadOrSeed(store, req.studentKey, scenarioQuery);
      const q = state.questions.find((x) => x.id === qId);
      if (!q) return { status: 404, body: { error: "السؤال غير موجود" } };
      const choiceId = bodyObj.choiceId || "unsure";
      if (q.kind === "announcement_date") {
        const res = applyCoreEvent(state, {
          type: "teacher.announcement",
          idempotencyKey: bodyObj.idempotencyKey || `q_${qId}_${Date.now()}`,
          payload: { announcementId: q.targetId, choiceId }
        });
        await store.save(req.studentKey, res.state);
        return { status: 200, body: { snapshot: computeBootstrapSnapshot(res.state), change: res.change ?? null } };
      }
      q.answeredChoiceId = choiceId;
      if (choiceId === "unsure") q.dismissed = true;
      await store.save(req.studentKey, state);
      return { status: 200, body: { snapshot: computeBootstrapSnapshot(state), change: null } };
    }
    return { status: 404, body: { error: `المسار ${path} غير معروف في نواة القرار` } };
  } catch (err) {
    if (err instanceof CoreBoundaryError) {
      return { status: err.status, body: { error: err.message } };
    }
    const msg = err instanceof Error ? err.message : "خطأ داخلي في نواة القرار";
    return { status: 500, body: { error: msg } };
  }
}

// ../omarabdobltagy-svg/studyflow-platform/overrides/edge-worker/sie-worker.ts
var COOKIE_NAME = "sie_sid";
var isolateCache = /* @__PURE__ */ new Map();
function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}
function makeUuid() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function createWorkerStore(env) {
  return {
    async load(studentKey) {
      if (env.PREVIEW_KV) {
        try {
          const raw = await env.PREVIEW_KV.get(`sie:v2:${studentKey}`);
          if (raw) {
            const parsed = JSON.parse(raw);
            isolateCache.set(studentKey, parsed);
            return structuredClone(parsed);
          }
        } catch {
        }
      }
      if (isolateCache.has(studentKey)) {
        return structuredClone(isolateCache.get(studentKey));
      }
      return null;
    },
    async save(studentKey, state) {
      isolateCache.set(studentKey, structuredClone(state));
      if (env.PREVIEW_KV) {
        try {
          await env.PREVIEW_KV.put(`sie:v2:${studentKey}`, JSON.stringify(state));
        } catch {
        }
      }
    }
  };
}
var sie_worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/__preview_seed.json") {
      return new Response("Not Found", { status: 404 });
    }
    if (url.pathname === "/api/system/time") {
      return new Response(
        JSON.stringify({
          serverTime: (/* @__PURE__ */ new Date()).toISOString(),
          serverTimeMs: Date.now(),
          timeZone: "Africa/Cairo"
        }),
        {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store"
          }
        }
      );
    }
    if (url.pathname.startsWith("/api/core")) {
      const method = request.method.toUpperCase();
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const origin = request.headers.get("origin");
        if (origin) {
          try {
            if (new URL(origin).origin !== url.origin) {
              return new Response(JSON.stringify({ error: "cross-origin request rejected" }), {
                status: 403,
                headers: { "content-type": "application/json; charset=utf-8" }
              });
            }
          } catch {
            return new Response(JSON.stringify({ error: "invalid origin" }), { status: 403 });
          }
        }
      }
      const cookies = parseCookies(request.headers.get("cookie") || "");
      let sid = cookies[COOKIE_NAME];
      let issuedNew = false;
      if (!sid || !/^[a-zA-Z0-9_-]{8,96}$/.test(sid)) {
        sid = makeUuid();
        issuedNew = true;
      }
      const query = {};
      for (const [k, v] of url.searchParams.entries()) {
        query[k] = v;
      }
      const storeKey = query.scenario ? `${sid}::sc::${query.scenario}` : sid;
      let body = void 0;
      if (method !== "GET" && method !== "HEAD") {
        try {
          body = await request.json();
        } catch {
          body = {};
        }
      }
      const res = await handleCoreHttp(
        {
          method,
          path: url.pathname,
          query,
          body,
          studentKey: storeKey
        },
        createWorkerStore(env)
      );
      const headers = new Headers({
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store"
      });
      if (issuedNew) {
        const isHttps = url.protocol === "https:";
        headers.append(
          "set-cookie",
          `${COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Lax; ${isHttps ? "Secure; " : ""}Max-Age=31536000`
        );
      }
      return new Response(JSON.stringify(res.body), {
        status: res.status,
        headers
      });
    }
    if (env.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request);
      const contentType = assetResponse.headers.get("content-type") || "";
      // HTML must never be cached: a stale document keeps pointing at hashed chunks
      // that the next deploy deletes, which leaves the app with no JS at all.
      if (contentType.includes("text/html")) {
        const headers = new Headers(assetResponse.headers);
        headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
        headers.set("Pragma", "no-cache");
        headers.set("Expires", "0");
        headers.delete("ETag");
        headers.delete("Last-Modified");
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers
        });
      }
      return assetResponse;
    }
    return new Response("SIE Worker running", { status: 200 });
  }
};
export {
  sie_worker_default as default
};

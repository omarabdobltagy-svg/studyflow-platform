/**
 * مكتبة طرق المذاكرة — ٩ طرق حقيقية بأسمائها ومصادرها.
 *
 * مولّدة من mahwar-methods-library (version 3) بـ scripts/gen-methods.py:
 * الأسماء والخطوات والدقايق و«ليه الطريقة دي» كلها من الملف، مفيش نص مكتوب
 * هنا بإيد. كل طريقة لها نسختين: كاملة (٤ خطوات) ومضغوطة (٣ خطوات، ٥–١٠ دقايق).
 * مفيش خطوة بتسمّي ملزمة أو كتاب أو درس.
 */

/** الأنواع اللي بيستخدمها المحرك؛ النوع التفصيلي بيتحدد في select.ts. */
export type SubjectKind = string;

export type PlanNodeKind = "lesson" | "practice" | "review" | "exam" | "buffer";

/** نوع الدرس في المكتبة: محاضرة أو مراجعة. */
export type LessonType = "lecture" | "review";

export interface MethodStepDef {
  order: number;
  label: string;
  hint: string;
  minutes: number;
}

export interface MethodDef {
  id: string;
  nameAr: string;
  nameEn: string;
  author: string;
  evidence: string;
  subjectKinds: SubjectKind[];
  nodeKinds: PlanNodeKind[];
  energyCost: 1 | 2 | 3;
  baseMinutes: number;
  steps: MethodStepDef[];
  /** النسخة المضغوطة: ٣ خطوات، ٥–١٠ دقايق. */
  quickMinutes: number;
  quickSteps: MethodStepDef[];
  /** سبب كل تركيبة: طريقة × نوع درس × مادة. */
  whyMatrix: Record<string, Record<string, string>>;
  /** سطر واحد قصير عن مصدرها، بيتعرض آخر اللوحة. */
  sourceShort: string;
  /** إمتى تستخدمها، بالعربي وبس — ده اللي بيتعرض في القايمة. */
  whenToUse: string;
  /** مواد v5: أسماء أنواع مش «any». */
  v5SubjectKinds?: string[];
  /** إمتى تتجنبها — بيتبعت للـAPI ومش بيتعرض كسطر. */
  avoidWhenAr?: string;
  /** عدد الخطوات في النسختين، من الملف. */
  stepsCount?: { full: number; quick: number };
}

export const METHOD_LIBRARY_VERSION = 4;

export const METHODS: MethodDef[] = [
{
  "id": "sq3r",
  "nameAr": "SQ3R — استعرض، اسأل، اقرأ، سمّع، راجع",
  "nameEn": "SQ3R",
  "author": "Francis P. Robinson",
  "evidence": "ضعيف كطقس كامل (Jairam & Kiewra 2014 وجدت أن SOAR تتفوق عليه)، لكن جزئية «أغلق وسمّع» هي التي عليها دليل (McDaniel et al. 2009).",
  "subjectKinds": [
    "any"
  ],
  "nodeKinds": [
    "lesson"
  ],
  "energyCost": 2,
  "baseMinutes": 30,
  "steps": [
    {
      "order": 1,
      "label": "استعرض الفصل وعناوينه",
      "hint": "اقلب صفحات الدرس واقرأ العناوين والملخص فقط، دون قراءة كاملة",
      "minutes": 3
    },
    {
      "order": 2,
      "label": "حوّل كل عنوان إلى سؤال في ذهنك",
      "hint": "خذ كل عنوان وحوّله إلى سؤال في ذهنك، دون كتابته",
      "minutes": 4
    },
    {
      "order": 3,
      "label": "اقرأ بحثًا عن الإجابة",
      "hint": "اقرأ القسم وأنت تبحث عن إجابة سؤالك، لا قراءة سطر وراء سطر",
      "minutes": 15
    },
    {
      "order": 4,
      "label": "أغلق المصدر وسمّع ثم راجع",
      "hint": "أبعد نظرك عن المصدر وسمّع الإجابة بكلامك، ثم افتح وراجع الناقص",
      "minutes": 8
    }
  ],
  "quickMinutes": 9,
  "quickSteps": [
    {
      "order": 1,
      "label": "اقرأ العناوين والأسئلة",
      "hint": "مرور سريع على عناوين الدرس وأي أسئلة موجودة",
      "minutes": 2
    },
    {
      "order": 2,
      "label": "أغلق واكتب ما فهمته",
      "hint": "دون النظر، اكتب النقاط الكبرى بكلامك",
      "minutes": 4
    },
    {
      "order": 3,
      "label": "افتح وراجع الناقص",
      "hint": "قارن ما كتبته بالمصدر وعلّم ما نسيته",
      "minutes": 3
    }
  ],
  "whyMatrix": {
    "lecture": {
      "التاريخ": "الدرس طويل ومليان أسباب ونتائج؛ لو دخلت فيه على طول هتقرا وتخرج فاضي. العناوين الأول وبعدين تقرا وإنت بتدور على إجابة.",
      "اللغة العربية": "النصوص والأدب مش حفظ كلام؛ لما تعرف بتدور على إيه بتفهم الفكرة بدل ما تخلص الصفحة ومفيش حاجة في دماغك.",
      "اللغة الإنجليزية": "الوحدة فيها قطع قراءة وأسئلة فهم؛ وتحويل العناوين لأسئلة بيمرنك على نفس شكل سؤال الامتحان.",
      "البرمجة والذكاء الاصطناعي": "المفاهيم في الدرس ماسكة في بعض؛ نظرة سريعة الأول بتوريك الخريطة قبل ما تغرق في التفاصيل."
    }
  },
  "sourceShort": "Robinson 1946",
  "whenToUse": "أول مرة تذاكر درسًا من مصدر مكتوب طويل، أو درسًا يحتاج فهمًا لا حفظًا",
  "v5SubjectKinds": [
    "history",
    "arabic-text",
    "english-text",
    "science"
  ],
  "avoidWhenAr": "متستخدمهاش في درس قواعد أو مسائل؛ دي محتاجة حل وتمرين مش قراءة.",
  "stepsCount": {
    "full": 4,
    "quick": 3
  }
},
{
  "id": "pq4r",
  "nameAr": "PQ4R — استعرض، اسأل، اقرأ، اربط، سمّع، راجع",
  "nameEn": "PQ4R",
  "author": "E. L. Thomas و H. A. Robinson",
  "evidence": "نسخة SQ3R مع خطوة ربط؛ مستوى الدليل نفسه: النظام ككل غير مدعوم بقوة، لكن الاسترجاع والمراجعة المتباعدة داخله هما المفيدان.",
  "subjectKinds": [
    "any"
  ],
  "nodeKinds": [
    "lesson"
  ],
  "energyCost": 3,
  "baseMinutes": 35,
  "steps": [
    {
      "order": 1,
      "label": "استعرض الدرس كاملًا",
      "hint": "عناوين وصور ومقدمة وخلاصة، لتعرف موضوع الدرس قبل أن تبدأ",
      "minutes": 4
    },
    {
      "order": 2,
      "label": "حوّل العناوين إلى أسئلة في ذهنك",
      "hint": "كل عنوان يتحول إلى سؤال في ذهنك، وحدد ما تتوقع تعلمه",
      "minutes": 4
    },
    {
      "order": 3,
      "label": "اقرأ واربط بما تعرفه",
      "hint": "اقرأ وأنت تسأل نفسك: بماذا يرتبط هذا بما درسته سابقًا؟",
      "minutes": 18
    },
    {
      "order": 4,
      "label": "أغلق وسمّع ثم راجع",
      "hint": "سمّع الأفكار الرئيسية بكلامك، ثم راجع واختبر نفسك",
      "minutes": 9
    }
  ],
  "quickMinutes": 10,
  "quickSteps": [
    {
      "order": 1,
      "label": "استعرض العناوين",
      "hint": "عناوين وصور وخلاصة فقط",
      "minutes": 2
    },
    {
      "order": 2,
      "label": "سمّع ما فهمته",
      "hint": "دون المصدر، قل الأفكار الرئيسية بصوتك",
      "minutes": 5
    },
    {
      "order": 3,
      "label": "اربط وراجع الناقص",
      "hint": "اربط الدرس بما قبله وافتح راجع ما نسيته",
      "minutes": 3
    }
  ],
  "whyMatrix": {
    "lecture": {
      "التاريخ": "الوحدات بتبني على بعض وأسئلة المقارنة بتيجي من هنا؛ الربط بيخليك شايف الدرس الجديد جنب اللي قبله.",
      "اللغة العربية": "النص الجديد مبني على بلاغة أخدتها قبل كده؛ لو فصلته عن اللي قبله هتفهمه ناقص.",
      "اللغة الإنجليزية": "الوحدات بتعيد نفس القواعد بمستوى أصعب؛ الربط بيوريك إيه اللي اتغير وإيه اللي انت عارفه خلاص.",
      "البرمجة والذكاء الاصطناعي": "كل درس برمجة مبني على اللي قبله؛ الربط بيكشف الحتة الناقصة اللي هتوقفك في الدرس الجاي."
    }
  },
  "sourceShort": "Thomas & Robinson 1972",
  "whenToUse": "درس جديد يبني على معرفة سابقة، أو منهج متسلسل",
  "v5SubjectKinds": [
    "history",
    "science",
    "arabic-text"
  ],
  "avoidWhenAr": "متستخدمهاش في النحو والبلاغة ولا في الكلمات؛ دي ملهاش نص تقرا فيه وتربط.",
  "stepsCount": {
    "full": 4,
    "quick": 3
  }
},
{
  "id": "cornell",
  "nameAr": "كورنيل: سجّل، اختصر، سمّع، تأمّل، راجع",
  "nameEn": "Cornell Notes",
  "author": "Walter Pauk",
  "evidence": "لا دليل قوي على كورنيل كمنظومة، لكن عمود الأسئلة والمراجعة الأسبوعية يعملان كاسترجاع.",
  "subjectKinds": [
    "any"
  ],
  "nodeKinds": [
    "lesson"
  ],
  "energyCost": 2,
  "baseMinutes": 30,
  "steps": [
    {
      "order": 1,
      "label": "قسّم الورقة بعمودين",
      "hint": "عمود ضيق للأسئلة وعمود كبير للملاحظات ومساحة أسفل للخلاصة",
      "minutes": 2
    },
    {
      "order": 2,
      "label": "سجّل الملاحظات أثناء الشرح",
      "hint": "نقاط قصيرة في العمود الكبير، لا نقل كلام",
      "minutes": 15
    },
    {
      "order": 3,
      "label": "حوّل الملاحظات إلى أسئلة",
      "hint": "كل ملاحظة تتحول إلى سؤال أو كلمة مفتاحية في العمود الضيق",
      "minutes": 5
    },
    {
      "order": 4,
      "label": "غطِّ وأجب ثم راجع",
      "hint": "غطِّ العمود الكبير وأجب من الأسئلة بصوتك، وراجعها آخر الأسبوع",
      "minutes": 8
    }
  ],
  "quickMinutes": 9,
  "quickSteps": [
    {
      "order": 1,
      "label": "حوّل ملاحظاتك إلى أسئلة",
      "hint": "من الملاحظات الموجودة، اكتب خمسة أسئلة في الهامش",
      "minutes": 3
    },
    {
      "order": 2,
      "label": "غطِّ وأجب بصوتك",
      "hint": "غطِّ الملاحظات وأجب من الأسئلة فقط",
      "minutes": 4
    },
    {
      "order": 3,
      "label": "راجع الناقص",
      "hint": "افتح وعلّم ما لم تستطع الإجابة عنه",
      "minutes": 2
    }
  ],
  "whyMatrix": {
    "lecture": {
      "التاريخ": "الدرس مليان أسماء وتواريخ؛ عمود الأسئلة بيحولهم لأسئلة تختبر بيها نفسك بدل ما تعيد قراءة الملاحظات.",
      "اللغة العربية": "المحاضرة فيها أمثلة كتير؛ لو دونتها منظمة وحولتها لأسئلة هتراجع القاعدة من غير ما تعيد الفيديو.",
      "اللغة الإنجليزية": "محاضرة الوحدة فيها كلمات وقواعد؛ الملاحظات بعمود أسئلة بتتحول بعدين لكروت مراجعة جاهزة.",
      "البرمجة والذكاء الاصطناعي": "شرح الكود لو كتبته سايح مش هترجع له؛ الملاحظات المنظمة بتفضل مرجع ليك وإنت بتكتب."
    }
  },
  "sourceShort": "Pauk",
  "whenToUse": "أثناء المحاضرة أو الفيديو، أو عندما تكون الملاحظات موجودة وتحتاج تحويلها إلى مادة مراجعة",
  "v5SubjectKinds": [
    "history",
    "science",
    "arabic-text",
    "english-text",
    "programming"
  ],
  "avoidWhenAr": "مش طريقة مذاكرة لقواعد أو كلمات؛ دي محتاجة تدريب مش تدوين ملاحظات.",
  "stepsCount": {
    "full": 4,
    "quick": 3
  }
},
{
  "id": "feynman",
  "nameAr": "فاينمان: ادرس، اشرح، اسدّ الفجوات، بسّط",
  "nameEn": "Feynman Technique",
  "author": "منسوبة إلى ريتشارد فاينمان",
  "evidence": "الطريقة نفسها لم تُختبر كاسم، لكن جوهرها (الشرح الذاتي) مدعوم بتحليل تجميعي بمتوسط أثر ٠.٥٥ (Bisra et al. 2018).",
  "subjectKinds": [
    "any"
  ],
  "nodeKinds": [
    "lesson",
    "review"
  ],
  "energyCost": 3,
  "baseMinutes": 17,
  "steps": [
    {
      "order": 1,
      "label": "اكتب الموضوع في ورقة",
      "hint": "اسم الدرس أو المفهوم في وسط ورقة فارغة، وحدد ما يجب فهمه",
      "minutes": 1
    },
    {
      "order": 2,
      "label": "اشرحه بصوتك",
      "hint": "اشرحه كأن المستمع لا يعرف شيئًا، دون النظر إلى المصدر",
      "minutes": 6
    },
    {
      "order": 3,
      "label": "علّم ما توقفت عنده",
      "hint": "كل موضع ارتبكت فيه أو استخدمت فيه كلامًا كبيرًا، علّمه",
      "minutes": 4
    },
    {
      "order": 4,
      "label": "ارجع وبسّط بمثال",
      "hint": "افتح المصدر لهذه المواضع فقط، واكتب الشرح أبسط ومعه مثال",
      "minutes": 6
    }
  ],
  "quickMinutes": 6,
  "quickSteps": [
    {
      "order": 1,
      "label": "اشرح المفهوم دقيقتين",
      "hint": "بصوت عالٍ، دون ورق ولا مصدر",
      "minutes": 2
    },
    {
      "order": 2,
      "label": "علّم ما توقفت عنده",
      "hint": "اكتب اسم الموضع الذي لم تستطع إكماله",
      "minutes": 1
    },
    {
      "order": 3,
      "label": "افتح وبسّطه بمثال",
      "hint": "اقرأ هذا الموضع فقط ثم أعد شرحه بمثال",
      "minutes": 3
    }
  ],
  "whyMatrix": {
    "lecture": {
      "التاريخ": "التواريخ بتتحفظ لوحدها؛ أول ما تشرح الثورة بصوتك هتعرف إنك فاكر التاريخ ومش عارف ليه قامت.",
      "اللغة العربية": "البلاغة بتبان سهلة وإنت بتقرا؛ لما تشرحها بكلامك بيبان لو لسه بتستخدم المصطلح من غير ما تفهمه.",
      "اللغة الإنجليزية": "القاعدة بتحفظها كنص؛ لما تشرحها بصوتك هتعرف لو تقدر تعمل جملة جديدة بيها ولا لأ.",
      "البرمجة والذكاء الاصطناعي": "فكرة البرمجة مش بتتفهم بالقراءة؛ شرحها بصوتك أسرع طريقة تكشف إنك فاهمها من بره بس."
    },
    "review": {
      "التاريخ": "قبل الامتحان، الشرح بصوتك بيكشف الحتت اللي حافظها ومش قادر تفسرها.",
      "اللغة العربية": "تشرح القاعدة من غير ما تبص، فتعرف إذا كانت ثبتت ولا محتاجة قراءة تاني.",
      "اللغة الإنجليزية": "الشرح بصوتك بيكشف القاعدة اللي فاكرها ومش عارف ليه بتشتغل كده.",
      "البرمجة والذكاء الاصطناعي": "تشرح الكود سطر سطر، فتلاقي سطر شغال عندك ومش عارف هو بيعمل إيه."
    }
  },
  "sourceShort": "ريتشارد فاينمان",
  "whenToUse": "مفهوم صعب أو مجرد، أو عندما تشعر أنك تفهم ولا تستطيع الشرح",
  "v5SubjectKinds": [
    "programming",
    "science",
    "math",
    "arabic-rhetoric"
  ],
  "avoidWhenAr": "مش للحفظ الصرف زي الكلمات والتواريخ؛ دي محتاجة تكرار مش شرح.",
  "stepsCount": {
    "full": 4,
    "quick": 3
  }
},
{
  "id": "active_recall",
  "nameAr": "الاسترجاع النشط",
  "nameEn": "Active Recall / Retrieval Practice",
  "author": "Henry Roediger و Jeffrey Karpicke",
  "evidence": "أقوى الطرق دليلًا: الاختبار الذاتي يحسّن الاسترجاع أكثر من إعادة القراءة (Dunlosky 2013: فائدة عالية).",
  "subjectKinds": [
    "any"
  ],
  "nodeKinds": [
    "lesson",
    "review"
  ],
  "energyCost": 2,
  "baseMinutes": 20,
  "steps": [
    {
      "order": 1,
      "label": "اقرأ الجزء مرة واحدة",
      "hint": "مرة واحدة فقط، دون تخطيط ولا تلخيص",
      "minutes": 5
    },
    {
      "order": 2,
      "label": "أغلق واكتب ما تتذكره",
      "hint": "ورقة فارغة: كل ما تذكرته من الجزء، بالترتيب أو دونه",
      "minutes": 6
    },
    {
      "order": 3,
      "label": "افتح وصحّح الناقص",
      "hint": "قارن بالمصدر وعلّم ما نسيته أو أخطأت فيه",
      "minutes": 4
    },
    {
      "order": 4,
      "label": "استرجع مرة أخرى",
      "hint": "أغلق ثانية واكتب ما كان ناقصًا دون قراءة الجزء",
      "minutes": 5
    }
  ],
  "quickMinutes": 7,
  "quickSteps": [
    {
      "order": 1,
      "label": "أغلق واكتب ما تتذكره",
      "hint": "ثلاث دقائق كتابة متواصلة من الذاكرة",
      "minutes": 3
    },
    {
      "order": 2,
      "label": "افتح وصحّح",
      "hint": "علّم الناقص والخطأ فقط",
      "minutes": 2
    },
    {
      "order": 3,
      "label": "اكتب الناقص مرة أخرى",
      "hint": "دون النظر، اكتب ما علّمته",
      "minutes": 2
    }
  ],
  "whyMatrix": {
    "review": {
      "التاريخ": "الدرس بلاد وتواريخ؛ الاسترجاع بيوريك اللي نسيته قبل الامتحان مش بعده.",
      "اللغة العربية": "القواعد بتتلخبط بين الدروس؛ الكتابة من دماغك بتوريك القاعدة اللي اتلخبطت فيها.",
      "اللغة الإنجليزية": "الكلمات والقواعد بتتشابه؛ الاسترجاع بيوريك اللي ثبت فعلًا واللي لسه بيتلخبط.",
      "البرمجة والذكاء الاصطناعي": "المصطلحات وخطوات الحل بتتنسى؛ الاسترجاع بيختبرك من غير أي مساعدة."
    },
    "lecture": {
      "التاريخ": "المحاضرة اللي سمعتها النهاردة محتاجة تتسحب من دماغك بدري، وإلا هتفضل مجرد كلام سمعته.",
      "اللغة العربية": "بعد المحاضرة، الكتابة من دماغك بتوريك القاعدة اللي فهمتها واللي لسه مقلوبة.",
      "اللغة الإنجليزية": "بعد المحاضرة، الاسترجاع بيثبت الكلمات والقواعد قبل ما الدرس الجاي يزود فوقهم.",
      "البرمجة والذكاء الاصطناعي": "بعد المحاضرة، الاسترجاع بيوريك الفكرة اللي فهمتها واللي لسه مش قادر تعيدها."
    }
  },
  "sourceShort": "Roediger & Karpicke 2006",
  "whenToUse": "مراجعة أي مادة سبقت دراستها، أو قبل امتحان",
  "v5SubjectKinds": [
    "all"
  ],
  "avoidWhenAr": "مش أول مرة تشوف الدرس؛ لازم تكون قرأته أو سمعته مرة على الأقل.",
  "stepsCount": {
    "full": 4,
    "quick": 3
  }
},
{
  "id": "spaced",
  "nameAr": "التكرار المتباعد",
  "nameEn": "Spaced Repetition",
  "author": "Hermann Ebbinghaus (1885) — وتجميع Cepeda et al.",
  "evidence": "فائدة عالية في تقييم Dunlosky 2013؛ وفي تعلم اللغة الثانية يوجد تحليل تجميعي (Kim & Webb 2022).",
  "subjectKinds": [
    "any"
  ],
  "nodeKinds": [
    "lesson",
    "review"
  ],
  "energyCost": 1,
  "baseMinutes": 22,
  "steps": [
    {
      "order": 1,
      "label": "حدّد ما يحتاج حفظًا",
      "hint": "تعريفات وتواريخ وكلمات وقواعد، دون خلطها بالفهم",
      "minutes": 4
    },
    {
      "order": 2,
      "label": "اصنع بطاقة لكل عنصر",
      "hint": "أمامها السؤال أو الكلمة، وخلفها الإجابة ومثال واحد",
      "minutes": 8
    },
    {
      "order": 3,
      "label": "استرجع اليوم وغدًا",
      "hint": "اختبر نفسك قبل القلب، اليوم وبعد يوم",
      "minutes": 6
    },
    {
      "order": 4,
      "label": "الخطأ يعود أسرع",
      "hint": "ما أخطأت فيه يعود بعد يومين، والصحيح بعد أسبوع",
      "minutes": 4
    }
  ],
  "quickMinutes": 6,
  "quickSteps": [
    {
      "order": 1,
      "label": "اختر خمسة عناصر",
      "hint": "أصعب خمسة أشياء لا تتذكرها",
      "minutes": 1
    },
    {
      "order": 2,
      "label": "استرجعها من الذاكرة",
      "hint": "أجب قبل النظر، ثم صحّح",
      "minutes": 4
    },
    {
      "order": 3,
      "label": "حدد موعد العودة",
      "hint": "الخطأ غدًا، والصحيح بعد ثلاثة أيام",
      "minutes": 1
    }
  ],
  "whyMatrix": {
    "review": {
      "التاريخ": "التواريخ والأسماء بتطير بسرعة؛ الرجوع بعد يوم وبعد أسبوع بيثبتهم قبل الامتحان.",
      "اللغة العربية": "القاعدة اللي شفتها مرة واحدة بتنسى؛ التكرار على فترات بيثبتها وإنت داخل درس جديد.",
      "اللغة الإنجليزية": "الكلمات محتاجة تقابلها كذا مرة على فترات، وإلا بتضيع بعد أسبوع.",
      "البرمجة والذكاء الاصطناعي": "المصطلحات والخطوات بتتنسى بين الدروس؛ الرجوع على فترات بيثبتها."
    },
    "lecture": {
      "التاريخ": "المحاضرة فيها تواريخ وأسماء؛ أول ما تخلصها تثبتهم ببطاقات بدل ما تسيبهم للامتحان.",
      "اللغة العربية": "المحاضرة فيها قواعد ومصطلحات؛ البطاقات بتثبتها وإنت ماشي بدل ما تتراكم.",
      "اللغة الإنجليزية": "محاضرة الكلمات لازم تتثبت في نفس اليوم، وإلا بتضيع قبل الدرس الجاي.",
      "البرمجة والذكاء الاصطناعي": "المصطلحات اللي سمعتها في المحاضرة بتنسى؛ بطاقة لكل مصطلح بتحل ده."
    }
  },
  "sourceShort": "Ebbinghaus 1885",
  "whenToUse": "كل ما يُنسى: كلمات إنجليزية، تواريخ، مصطلحات، قواعد",
  "v5SubjectKinds": [
    "english-vocab",
    "english-grammar",
    "arabic-grammar",
    "history",
    "science",
    "math",
    "programming"
  ],
  "avoidWhenAr": "مش للفهم؛ لو المطلوب تفهم فكرة جديدة، دي مش بتفهم.",
  "stepsCount": {
    "full": 4,
    "quick": 3
  }
},
{
  "id": "mind_map",
  "nameAr": "الخريطة الذهنية",
  "nameEn": "Mind Map",
  "author": "Tony Buzan",
  "evidence": "لا دليل قوي على أنها تحسّن الحفظ أكثر من الاسترجاع، لكنها مفيدة لهيكلة المعلومات وربطها.",
  "subjectKinds": [
    "any"
  ],
  "nodeKinds": [
    "lesson",
    "review"
  ],
  "energyCost": 1,
  "baseMinutes": 27,
  "steps": [
    {
      "order": 1,
      "label": "ضع الموضوع في المركز",
      "hint": "كلمة أو رسم للموضوع في وسط ورقة كبيرة",
      "minutes": 1
    },
    {
      "order": 2,
      "label": "أخرج الفروع الرئيسية",
      "hint": "ثلاثة إلى ستة فروع بكلمة واحدة على كل خط، والخطوط منحنية",
      "minutes": 8
    },
    {
      "order": 3,
      "label": "فرّع التفاصيل ولوّن",
      "hint": "تحت كل فرع تفاصيله، ولكل فرع لون ورمز",
      "minutes": 10
    },
    {
      "order": 4,
      "label": "أغلق وارسمها من ذاكرتك",
      "hint": "ورقة فارغة: ارسم الخريطة من الذاكرة وقارن",
      "minutes": 8
    }
  ],
  "quickMinutes": 9,
  "quickSteps": [
    {
      "order": 1,
      "label": "ارسم ثلاثة فروع",
      "hint": "الموضوع في المركز وثلاثة فروع رئيسية بكلمة واحدة",
      "minutes": 3
    },
    {
      "order": 2,
      "label": "ضع التفاصيل تحتها",
      "hint": "أهم ثلاث نقاط تحت كل فرع",
      "minutes": 3
    },
    {
      "order": 3,
      "label": "أغلق وارسمها ثانية",
      "hint": "من الذاكرة على ورقة فارغة",
      "minutes": 3
    }
  ],
  "whyMatrix": {
    "lecture": {
      "التاريخ": "الدرس فروع: بلاد وأسباب ونتائج؛ الخريطة بتوريك مين مربوط بمين بدل قايمة طويلة.",
      "اللغة العربية": "البلاغة والنحو فروع تحت أصل واحد؛ الخريطة بتلمهم في صورة واحدة تشوفها في ثانية.",
      "اللغة الإنجليزية": "الوحدة كلمات وقواعد وموضوع؛ الخريطة بتجمعهم عشان تراجع الوحدة كلها بنظرة.",
      "البرمجة والذكاء الاصطناعي": "المفاهيم في الدرس داخلة في بعض؛ الخريطة بتوضح إيه اللي مبني على إيه."
    },
    "review": {
      "التاريخ": "قبل الامتحان محتاج تشوف الوحدات مربوطة ببعض؛ الخريطة بتكشف الوصلة اللي ناقصة عندك.",
      "اللغة العربية": "مراجعة باب كامل محتاجة لمّ قواعده؛ الخريطة بتمنعك تراجعها حتت متفرقة.",
      "اللغة الإنجليزية": "مراجعة الوحدة محتاجة كلماتها وقواعدها وموضوعها في مكان واحد.",
      "البرمجة والذكاء الاصطناعي": "مراجعة الوحدة محتاجة تشوف كل مفهوم واقف فين بالنسبة للتاني."
    }
  },
  "sourceShort": "Buzan 1993",
  "whenToUse": "درس فيه ترتيب أو أسباب ونتائج أو تصنيفات، أو عندما تتوه التفاصيل",
  "v5SubjectKinds": [
    "history",
    "science",
    "programming",
    "arabic-text",
    "arabic-grammar",
    "english-grammar"
  ],
  "avoidWhenAr": "مش للحفظ الصرف ولا للتدريب على أسئلة؛ دي بتنظم مش بتثبت.",
  "stepsCount": {
    "full": 4,
    "quick": 3
  }
},
{
  "id": "interleaving",
  "nameAr": "الخلط بين الأنواع",
  "nameEn": "Interleaving",
  "author": "Doug Rohrer و Kelli Taylor",
  "evidence": "الخلط يحسّن الأداء بعد فترة أكثر من التجميع حسب النوع (Rohrer & Taylor 2007)، وتقييمه متوسط عند Dunlosky.",
  "subjectKinds": [
    "any"
  ],
  "nodeKinds": [
    "review"
  ],
  "energyCost": 3,
  "baseMinutes": 27,
  "steps": [
    {
      "order": 1,
      "label": "اجمع مسائل من نوعين",
      "hint": "اختر مسائل من درسين أو نوعين مختلفين",
      "minutes": 2
    },
    {
      "order": 2,
      "label": "اخلطها في جلسة واحدة",
      "hint": "حلها بالتبادل، لا نوعًا كاملًا ثم الآخر",
      "minutes": 15
    },
    {
      "order": 3,
      "label": "اكتب نوع كل مسألة أولًا",
      "hint": "قبل الحل، اكتب نوعها وكيف تفرقها عن الأخرى",
      "minutes": 5
    },
    {
      "order": 4,
      "label": "قارن أخطاءك بين الأنواع",
      "hint": "أي نوع تخطئ فيه أكثر؟ هذا ما تراجعه",
      "minutes": 5
    }
  ],
  "quickMinutes": 10,
  "quickSteps": [
    {
      "order": 1,
      "label": "ست مسائل من نوعين",
      "hint": "ثلاث من نوع وثلاث من آخر",
      "minutes": 1
    },
    {
      "order": 2,
      "label": "حلها بالتبادل",
      "hint": "واحدة من هذا وواحدة من ذاك، دون تجميع",
      "minutes": 6
    },
    {
      "order": 3,
      "label": "اكتب نوع ما أخطأت فيه",
      "hint": "النوع الذي أخطأت فيه أكثر",
      "minutes": 3
    }
  ],
  "whyMatrix": {
    "review": {
      "التاريخ": "أسئلة المقارنة بتيجي بفترات وبلاد متلخبطة؛ الحل بالتبادل بيدربك تفرق بينهم.",
      "اللغة العربية": "أسئلة النحو أنواعها قريبة من بعض؛ الخلط بيمنعك تحل بالعادة من غير ما تفكر.",
      "اللغة الإنجليزية": "القواعد بتتشابه؛ الخلط بيدربك تفرق بينهم وإنت بتحل سؤال واحد.",
      "البرمجة والذكاء الاصطناعي": "أنواع المسائل بتتشابه؛ الخلط بيدربك تختار الحل الصح من أول نظرة."
    }
  },
  "sourceShort": "Rohrer & Taylor 2007",
  "whenToUse": "مواد فيها أنواع مسائل متشابهة: نحو، قواعد إنجليزية، مسائل برمجة",
  "v5SubjectKinds": [
    "arabic-grammar",
    "english-grammar",
    "arabic-rhetoric",
    "math",
    "programming"
  ],
  "avoidWhenAr": "مش أول مرة تتعلم فيها نوع جديد؛ لازم تكون اتدربت على كل نوع لوحده الأول.",
  "stepsCount": {
    "full": 4,
    "quick": 3
  }
},
{
  "id": "elaboration",
  "nameAr": "الأسئلة السببية",
  "nameEn": "Elaborative Interrogation",
  "author": "تقييم Dunlosky et al.",
  "evidence": "فائدة متوسطة (Dunlosky 2013)؛ وأقوى عندما يكون السؤال «لماذا» محددًا لا عامًا.",
  "subjectKinds": [
    "any"
  ],
  "nodeKinds": [
    "lesson",
    "review"
  ],
  "energyCost": 3,
  "baseMinutes": 22,
  "steps": [
    {
      "order": 1,
      "label": "اختر خمس معلومات أساسية",
      "hint": "أهم خمس جمل أو معلومات في الدرس، لا كل شيء",
      "minutes": 2
    },
    {
      "order": 2,
      "label": "اسأل في ذهنك: لماذا؟",
      "hint": "اسأل نفسك في ذهنك: لماذا هذه المعلومة صحيحة؟ وماذا لو كان العكس؟",
      "minutes": 10
    },
    {
      "order": 3,
      "label": "أجب دون المصدر",
      "hint": "اكتب إجابتك بكلامك دون النظر",
      "minutes": 6
    },
    {
      "order": 4,
      "label": "قارن وصحّح",
      "hint": "افتح المصدر وقارن إجابتك، وصحّح الناقص",
      "minutes": 4
    }
  ],
  "quickMinutes": 8,
  "quickSteps": [
    {
      "order": 1,
      "label": "اختر ثلاث معلومات",
      "hint": "أصعب ثلاث نقاط في الدرس",
      "minutes": 1
    },
    {
      "order": 2,
      "label": "اسأل لماذا لكل واحدة",
      "hint": "اكتب سؤال «لماذا» وإجابتك في سطر",
      "minutes": 4
    },
    {
      "order": 3,
      "label": "افتح وقارن",
      "hint": "صحّح من المصدر",
      "minutes": 3
    }
  ],
  "whyMatrix": {
    "lecture": {
      "التاريخ": "الدرس كله أسباب ونتائج؛ سؤال «لماذا» بيخليك تفهم الحدث بدل ما تحفظه.",
      "اللغة العربية": "قواعد النحو والبلاغة ليها سبب؛ لما تسأل «لماذا» بتفهم القاعدة بدل ما تحفظها.",
      "اللغة الإنجليزية": "القواعد بتبان من غير سبب؛ سؤال «لماذا» بيربطها بمعنى يخليك تفتكرها.",
      "البرمجة والذكاء الاصطناعي": "كل اختيار في الكود له سبب؛ سؤال «لماذا» بيوريك ليه اتكتب بالشكل ده."
    },
    "review": {
      "التاريخ": "مراجعة الأسباب أسرع من إعادة حكي الأحداث؛ وسؤال «لماذا» بيثبتهم في دماغك.",
      "اللغة العربية": "لما تراجع القاعدة بسؤال «لماذا» بتكشف اللي حافظها ومش فاهمها.",
      "اللغة الإنجليزية": "لما تراجع القاعدة وإنت فاهم ليه اتقالت، بتفضل معاك بعد الامتحان.",
      "البرمجة والذكاء الاصطناعي": "لما تراجع المفهوم وإنت فاهم ليه موجود، بتثبته أكتر من قراءة تعريفه."
    }
  },
  "sourceShort": "Dunlosky et al 2013",
  "whenToUse": "درس فيه قواعد أو أسباب، أو عندما تشعر أنك تحفظ دون فهم",
  "v5SubjectKinds": [
    "history",
    "science",
    "arabic-grammar",
    "arabic-rhetoric",
    "english-grammar",
    "math",
    "programming"
  ],
  "avoidWhenAr": "مش للعناصر اللي ملهاش تفسير؛ الكلمة أو التاريخ المفرد مفيش فيه لماذا.",
  "stepsCount": {
    "full": 4,
    "quick": 3
  }
},
];


export function getMethod(id: string): MethodDef | null {
  return METHODS.find((m) => m.id === id) ?? null;
}

export function methodsFor(nodeKind: PlanNodeKind, _subjectKind: SubjectKind): MethodDef[] {
  return METHODS.filter((m) => m.nodeKinds.includes(nodeKind));
}

/** جدول التفضيل من الملف: المادة + نوع الدرس. */
const BY_SUBJECT: Record<string, { lecture?: string; review?: string }> = 
{};


/** جدول الاختيار من الملف (v5): subjectKind × نوع الدرس → أساسية وبدائل. */
export const CHOICE_TABLE = [
  {
    "subjectKind": "arabic-text",
    "lecture": {
      "primary": "sq3r",
      "alternates": [
        "pq4r",
        "cornell"
      ]
    },
    "review": {
      "primary": "active_recall",
      "alternates": [
        "mind_map"
      ]
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  },
  {
    "subjectKind": "arabic-grammar",
    "lecture": {
      "primary": "elaboration",
      "alternates": [
        "mind_map"
      ]
    },
    "review": {
      "primary": "interleaving",
      "alternates": [
        "active_recall",
        "spaced"
      ]
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  },
  {
    "subjectKind": "arabic-rhetoric",
    "lecture": {
      "primary": "feynman",
      "alternates": [
        "elaboration"
      ]
    },
    "review": {
      "primary": "interleaving",
      "alternates": [
        "active_recall",
        "elaboration"
      ]
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  },
  {
    "subjectKind": "english-vocab",
    "lecture": {
      "primary": "spaced",
      "alternates": [
        "active_recall"
      ]
    },
    "review": {
      "primary": "spaced",
      "alternates": [
        "active_recall"
      ]
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  },
  {
    "subjectKind": "english-grammar",
    "lecture": {
      "primary": "elaboration",
      "alternates": [
        "mind_map",
        "spaced"
      ]
    },
    "review": {
      "primary": "interleaving",
      "alternates": [
        "active_recall",
        "spaced"
      ]
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  },
  {
    "subjectKind": "english-text",
    "lecture": {
      "primary": "sq3r",
      "alternates": [
        "cornell"
      ]
    },
    "review": {
      "primary": "active_recall",
      "alternates": []
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  },
  {
    "subjectKind": "history",
    "lecture": {
      "primary": "sq3r",
      "alternates": [
        "pq4r",
        "mind_map"
      ]
    },
    "review": {
      "primary": "active_recall",
      "alternates": [
        "spaced",
        "mind_map"
      ]
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  },
  {
    "subjectKind": "programming",
    "lecture": {
      "primary": "feynman",
      "alternates": [
        "cornell",
        "mind_map"
      ]
    },
    "review": {
      "primary": "interleaving",
      "alternates": [
        "active_recall",
        "spaced"
      ]
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  },
  {
    "subjectKind": "math",
    "lecture": {
      "primary": "elaboration",
      "alternates": [
        "feynman"
      ]
    },
    "review": {
      "primary": "interleaving",
      "alternates": [
        "active_recall",
        "spaced"
      ]
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  },
  {
    "subjectKind": "science",
    "lecture": {
      "primary": "feynman",
      "alternates": [
        "pq4r",
        "mind_map"
      ]
    },
    "review": {
      "primary": "active_recall",
      "alternates": [
        "spaced",
        "mind_map"
      ]
    },
    "homework": {
      "primary": null,
      "alternates": []
    }
  }
];


export const KIND_DEFAULTS: Record<string, string> = {
  "اللغة العربية": "arabic-text",
  "اللغة الإنجليزية": "english-text",
  "التاريخ": "history",
  "البرمجة والذكاء الاصطناعي": "programming"
};


/**
 * The method the platform picks when he has not chosen one.
 * Retrieval and spacing carry the strongest evidence, so a review defaults to
 * them even when the subject table names something weaker.
 */
export function pickMethodId(subjectName: string | null | undefined, nodeKind: PlanNodeKind): string {
  if (nodeKind === "practice") return "active_recall";
  const row = BY_SUBJECT[(subjectName ?? "").trim()];
  if (nodeKind === "review") return row?.review ?? "active_recall";
  return row?.lecture ?? "active_recall";
}

/** اسم المادة → نوعها في المكتبة، من جدول المكتبة نفسه. */
export function subjectKindOf(subjectName: string | null | undefined): string | null {
  const name = String(subjectName ?? "").trim();
  if (!name) return null;
  return KIND_DEFAULTS[name] ?? null;
}

/**
 * الطريقة اللي المكتبة بتقول عليها للمادة ونوع الدرس، من CHOICE_TABLE.
 *
 * `pickMethodId` كان بيقرا `BY_SUBJECT` وهو فاضي، فكل مهمة كانت بتاخد
 * «الاسترجاع النشط» مهما كانت المادة — يعني الجدول اللي في المكتبة ما كانش
 * بيتقرا خالص. الدالة دي بتقراه: المادة → نوعها، والنوع + نوع الدرس → الخلية.
 */
export function chooseMethod(
  subjectName: string | null | undefined,
  nodeKind: PlanNodeKind,
): { primary: MethodDef | null; alternates: MethodDef[]; whyAr: string } {
  const kind = subjectKindOf(subjectName);
  const lessonType = lessonTypeOf(nodeKind);
  const row = kind ? CHOICE_TABLE.find((entry) => entry.subjectKind === kind) : undefined;
  const cell = row
    ? (row as unknown as Record<string, { primary: string | null; alternates: string[] } | undefined>)[lessonType]
    : undefined;
  const primary = cell?.primary ? getMethod(cell.primary) : null;
  const alternates = (cell?.alternates ?? [])
    .map((id) => getMethod(id))
    .filter((def): def is MethodDef => Boolean(def));
  if (primary) {
    return { primary, alternates, whyAr: methodWhyAr(primary, lessonType, subjectName) };
  }
  /* المادة مش في الجدول: الافتراضي أقوى دليل، مش رقم مخترع. */
  const fallback = getMethod(pickMethodId(subjectName, nodeKind)) ?? getMethod("active_recall");
  return { primary: fallback, alternates, whyAr: methodWhyAr(fallback, lessonType, subjectName) };
}

/** نوع الدرس في لغة المكتبة: الدرس محاضرة، والمراجعة والتدريب مراجعة. */
export function lessonTypeOf(nodeKind: string | null | undefined): LessonType {
  return nodeKind === "review" || nodeKind === "practice" ? "review" : "lecture";
}

/**
 * «ليه الطريقة دي» — من whyMatrix بتاعة الطريقة نفسها: النوع والمادة،
 * وأقرب مادة لو التركيبة مش موجودة، وأخيرًا default.
 */
export function methodWhyAr(
  def: MethodDef | null | undefined,
  lessonType: LessonType,
  subjectName: string | null | undefined,
): string {
  if (!def) return "";
  const matrix = def.whyMatrix ?? {};
  const row = matrix[lessonType] ?? matrix.lecture ?? matrix.review ?? {};
  const subject = (subjectName ?? "").trim();
  if (subject && row[subject]) return row[subject];
  if (subject) {
    const near = Object.keys(row).find((key) => subject.includes(key) || key.includes(subject));
    if (near) return row[near];
  }
  if (row.default) return row.default;
  const first = Object.values(row)[0];
  return first ?? "";
}
export type MethodVariant = "full" | "quick";

export type MethodSelection = {
  def: MethodDef | null;
  alternates: MethodDef[];
  variant: MethodVariant;
  /** دقايق الطريقة في النسخة المختارة، من المكتبة نفسها. */
  minutes: number;
  /** ليه الطريقة دي — من whyMatrix. */
  whyAr: string;
  /** ليه النسخة دي (كاملة/مضغوطة) — بالوقت وبأول مرة. */
  variantWhyAr: string;
};

/** دقايق الطريقة في نسخة معينة، من المكتبة. */
export function methodMinutes(def: MethodDef, variant: MethodVariant): number {
  return variant === "full" ? def.baseMinutes : def.quickMinutes;
}

/**
 * اختيار الطريقة بالمدخلات الثلاثة اللي عمر طلبها: المادة، والوقت المتاح،
 * ونوع الدرس.
 *
 * قبل كده الاختيار كان بالمادة بس: chooseMethod(subject, "lesson") ثابت، فكل
 * درس في التاريخ بياخد sq3r وكل درس في البرمجة بياخد feynman، والوقت ونوع
 * الدرس ما بيدخلوش الحساب. هنا:
 * - نوع الدرس بيحدد الصف في CHOICE_TABLE (محاضرة/مراجعة) والنسخة (كاملة/مضغوطة).
 * - الوقت المتاح بيحدد النسخة، ولو مفيش نسخة بتوصل للوقت بيتبحث في البدائل.
 * - المادة بتحدد الطريقة الأساسية والبدائل من المكتبة.
 */
export function chooseMethodFor(input: {
  subjectName: string | null | undefined;
  nodeKind: PlanNodeKind;
  /** الوقت المتاح للخطوة بالدقايق، لو معروف. */
  minutes?: number | null;
}): MethodSelection {
  const lessonType = lessonTypeOf(input.nodeKind);
  const kind = subjectKindOf(input.subjectName);
  const row = kind ? CHOICE_TABLE.find((entry) => entry.subjectKind === kind) : undefined;
  const cell = row
    ? (row as unknown as Record<string, { primary: string | null; alternates: string[] } | undefined>)[lessonType]
    : undefined;
  const primary = cell?.primary ? getMethod(cell.primary) : null;
  const alternates = (cell?.alternates ?? [])
    .map((id) => getMethod(id))
    .filter((def): def is MethodDef => Boolean(def));
  const candidates = [primary, ...alternates].filter((def): def is MethodDef => Boolean(def));
  const fallback = getMethod(pickMethodId(input.subjectName, input.nodeKind)) ?? getMethod("active_recall");
  const pool = candidates.length > 0 ? candidates : [fallback].filter((def): def is MethodDef => Boolean(def));

  const available = typeof input.minutes === "number" && input.minutes > 0 ? input.minutes : null;
  /* المراجعة والتدريب بيروحوا للنسخة المضغوطة دايمًا: هو شاف الدرس قبل كده.
     المحاضرة أول مرة بتاخد الكاملة، إلا لو الوقت مش سامح. */
  const prefer: MethodVariant = lessonType === "lecture" ? "full" : "quick";

  let chosen: MethodDef | null = null;
  let variant: MethodVariant = prefer;
  for (const def of pool) {
    if (available === null) {
      chosen = def;
      variant = prefer;
      break;
    }
    if (methodMinutes(def, prefer) <= available) {
      chosen = def;
      variant = prefer;
      break;
    }
    if (prefer === "full" && methodMinutes(def, "quick") <= available) {
      chosen = def;
      variant = "quick";
      break;
    }
  }
  let nothingFits = false;
  if (!chosen && pool.length > 0) {
    /* مفيش طريقة بتوصل للوقت: الأقصر في المكتبة، والسبب بيتقال للطالب بدل ما
       يعدي على الوقت المتاح وهو ساكت. */
    chosen = [...pool].sort((a, b) => a.quickMinutes - b.quickMinutes)[0];
    variant = "quick";
    nothingFits = true;
  }

  const minutes = chosen ? methodMinutes(chosen, variant) : 0;
  const variantWhyAr = chosen && nothingFits
    ? `أقصر نسخة في المكتبة للطريقة دي بتاخد ${chosen.quickMinutes} دقيقة، والوقت المتاح ${available} — الخطوات هتاخد ${chosen.quickMinutes} مش ${available}.`
    : chosen
    ? lessonType === "lecture"
      ? variant === "full"
        ? `أول مرة تذاكر الدرس ده، والوقت المتاح ${available ?? "مفتوح"} دقيقة كفاية للنسخة الكاملة (${chosen.baseMinutes}).`
        : `الوقت المتاح ${available ?? "محدود"} دقيقة مش كفاية للنسخة الكاملة (${chosen.baseMinutes})، فالنسخة المضغوطة (${chosen.quickMinutes}).`
      : `الدرس ده شفته قبل كده، فهو استرجاع وتغطية مش قراءة أولى — النسخة المضغوطة (${chosen.quickMinutes}).`
    : "";
  return {
    def: chosen,
    alternates: pool.filter((def) => def.id !== chosen?.id),
    variant,
    minutes,
    whyAr: methodWhyAr(chosen, lessonType, input.subjectName),
    variantWhyAr,
  };
}

/** نوع الدرس في لغة المكتبة: الدرس محاضرة، والمراجعة والتدريب مراجعة. */

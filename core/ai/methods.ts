/**
 * مكتبة طرق المذاكرة — ٩ طرق حقيقية بأسمائها ومصادرها.
 *
 * مولّدة من mahwar-methods-library (version 1) ومطابقة له في الأسماء والخطوات
 * والدقايق. كل طريقة لها نسختين: كاملة (٤ خطوات) ومضغوطة (٣ خطوات، ٥–١٠ دقايق).
 * مفيش خطوة بتسمّي ملزمة أو كتاب أو درس.
 */

/** الأنواع اللي بيستخدمها المحرك؛ النوع التفصيلي بيتحدد في select.ts. */
export type SubjectKind = string;

export type PlanNodeKind = "lesson" | "practice" | "review" | "exam" | "buffer";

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
}

export const METHOD_LIBRARY_VERSION = 2;

export const METHODS: MethodDef[] = [
  {
    "id": "sq3r",
    "nameAr": "SQ3R — اقلب، اسأل، اقرا، سمّع، راجع",
    "nameEn": "SQ3R",
    "author": "Francis P. Robinson",
    "evidence": "ضعيف كطقس كامل (Jairam & Kiewra 2014 لقّت SOAR بتغلّبه)، لكن جزئية «اقفل وسمّع» هي اللي عليها دليل (McDaniel et al. 2009).",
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
        "label": "اقلب الفصل وحدد عناوينه",
        "hint": "اقلب صفحات الدرس واقرا العناوين والملخص بس، من غير قراءة كاملة",
        "minutes": 3
      },
      {
        "order": 2,
        "label": "حوّل كل عنوان لسؤال",
        "hint": "خد كل عنوان واكتبه في صورة سؤال بسيط",
        "minutes": 4
      },
      {
        "order": 3,
        "label": "اقرا وإنت بتدوّر على الإجابة",
        "hint": "اقرا القسم وإنت بتدور على إجابة السؤال اللي كتبته، مش قراءة سطر ورا سطر",
        "minutes": 15
      },
      {
        "order": 4,
        "label": "اقفل وسمّع وراجع",
        "hint": "ابعد عن المصدر وسمّع الإجابة بكلامك، وبعدين افتح وراجع الناقص",
        "minutes": 8
      }
    ],
    "quickMinutes": 9,
    "quickSteps": [
      {
        "order": 1,
        "label": "اقرا العناوين والأسئلة",
        "hint": "مرور سريع على عناوين الدرس وأي أسئلة موجودة",
        "minutes": 2
      },
      {
        "order": 2,
        "label": "اقفل واكتب اللي فهمته",
        "hint": "من غير ما تبص، اكتب النقط الكبيرة بكلامك",
        "minutes": 4
      },
      {
        "order": 3,
        "label": "افتح وراجع الناقص",
        "hint": "قارن اللي كتبته بالمصدر وعلّم اللي نسيته",
        "minutes": 3
      }
    ]
  },
  {
    "id": "pq4r",
    "nameAr": "PQ4R — اتفرج، اسأل، اقرا، اربط، سمّع، راجع",
    "nameEn": "PQ4R",
    "author": "E. L. Thomas و H. A. Robinson",
    "evidence": "نسخة SQ3R + خطوة ربط؛ نفس مستوى الدليل: النظام ككل مش مدعوم بقوة، لكن الاسترجاع والمراجعة المتباعدة جواه هما المفيدين.",
    "subjectKinds": [
      "any"
    ],
    "nodeKinds": [
      "lesson"
    ],
    "energyCost": 2,
    "baseMinutes": 35,
    "steps": [
      {
        "order": 1,
        "label": "اتفرج على الفصل كله",
        "hint": "عناوين وصور ومقدمة وخلاصة، عشان تعرف الدرس بيتكلم عن إيه قبل ما تبدأ",
        "minutes": 4
      },
      {
        "order": 2,
        "label": "حوّل العناوين لأسئلة",
        "hint": "كل عنوان يتحول لسؤال، وحدد إيه اللي متوقع تتعلمه",
        "minutes": 4
      },
      {
        "order": 3,
        "label": "اقرا واربط باللي تعرفه",
        "hint": "اقرا وإنت بتسأل نفسك: ده بيربط بإيه في اللي درسته قبل كده؟",
        "minutes": 18
      },
      {
        "order": 4,
        "label": "اقفل وسمّع وراجع",
        "hint": "سمّع الأفكار الرئيسية بكلامك، وبعدين راجع واختبر نفسك",
        "minutes": 9
      }
    ],
    "quickMinutes": 10,
    "quickSteps": [
      {
        "order": 1,
        "label": "اتفرج على العناوين",
        "hint": "عناوين وصور وخلاصة بس",
        "minutes": 2
      },
      {
        "order": 2,
        "label": "سمّع اللي فهمته",
        "hint": "من غير المصدر، قول الأفكار الرئيسية بصوتك",
        "minutes": 5
      },
      {
        "order": 3,
        "label": "اربط وراجع الناقص",
        "hint": "اربط الدرس باللي قبله وافتح راجع اللي نسيته",
        "minutes": 3
      }
    ]
  },
  {
    "id": "cornell",
    "nameAr": "كورنيل — ملاحظات بعمود أسئلة",
    "nameEn": "Cornell Notes",
    "author": "Walter Pauk",
    "evidence": "مفيش دليل قوي على كورنيل كمنظومة، لكن عمود الأسئلة والمراجعة الأسبوعية بيشتغلوا كاسترجاع.",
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
        "hint": "عمود ضيق للأسئلة وعمود كبير للملاحظات ومساحة تحت للخلاصة",
        "minutes": 2
      },
      {
        "order": 2,
        "label": "اكتب الملاحظات أثناء الشرح",
        "hint": "نقط قصيرة في العمود الكبير، مش نقل كلام",
        "minutes": 15
      },
      {
        "order": 3,
        "label": "حوّل الملاحظات لأسئلة",
        "hint": "كل ملاحظة تتحول لسؤال أو كلمة مفتاحية في العمود الضيق",
        "minutes": 5
      },
      {
        "order": 4,
        "label": "غطّي وجاوب وراجع",
        "hint": "غطّي العمود الكبير وجاوب من الأسئلة بصوتك، وراجعهم آخر الأسبوع",
        "minutes": 8
      }
    ],
    "quickMinutes": 9,
    "quickSteps": [
      {
        "order": 1,
        "label": "حوّل ملاحظاتك لأسئلة",
        "hint": "من الملاحظات اللي عندك، اكتب ٥ أسئلة في الهامش",
        "minutes": 3
      },
      {
        "order": 2,
        "label": "غطّي وجاوب بصوتك",
        "hint": "غطّي الملاحظات وجاوب من الأسئلة بس",
        "minutes": 4
      },
      {
        "order": 3,
        "label": "راجع الناقص",
        "hint": "افتح وعلّم اللي معرفتش تجاوبه",
        "minutes": 2
      }
    ]
  },
  {
    "id": "feynman",
    "nameAr": "فاينمان — اشرحه كأنك بتشرح لطفل",
    "nameEn": "Feynman Technique",
    "author": "منسوبة لريتشارد فاينمان",
    "evidence": "الطريقة نفسها مش متجربة كاسم، لكن اللي جواها (الشرح الذاتي) عليه دليل: meta-analysis بمتوسط أثر ٠.٥٥ (Bisra et al. 2018).",
    "subjectKinds": [
      "any"
    ],
    "nodeKinds": [
      "lesson",
      "review"
    ],
    "energyCost": 2,
    "baseMinutes": 17,
    "steps": [
      {
        "order": 1,
        "label": "اكتب الموضوع في ورقة",
        "hint": "اسم الدرس أو المفهوم في نص ورقة فاضية، وحدد إيه اللي المفروض تفهمه",
        "minutes": 1
      },
      {
        "order": 2,
        "label": "اشرحه بكلامك بصوت عالي",
        "hint": "اشرحه كأن اللي قدامك مش دارس حاجة، من غير ما تبص للمصدر",
        "minutes": 6
      },
      {
        "order": 3,
        "label": "علّم الحتت اللي وقفت فيها",
        "hint": "كل مكان اتلخبطت فيه أو استخدمت كلام كبير، علّمه",
        "minutes": 4
      },
      {
        "order": 4,
        "label": "ارجع وبسّط بمثال",
        "hint": "افتح المصدر للحتت دي بس، واكتب الشرح تاني أبسط ومعاه مثال",
        "minutes": 6
      }
    ],
    "quickMinutes": 6,
    "quickSteps": [
      {
        "order": 1,
        "label": "اشرح المفهوم دقيقتين",
        "hint": "بصوت عالي، من غير ورق ولا مصدر",
        "minutes": 2
      },
      {
        "order": 2,
        "label": "علّم اللي وقفت فيه",
        "hint": "اكتب اسم الحتة اللي مش عرفت تكملها",
        "minutes": 1
      },
      {
        "order": 3,
        "label": "افتح وبسّطها بمثال",
        "hint": "اقرا الحتة دي بس وارجع اشرحها بمثال",
        "minutes": 3
      }
    ]
  },
  {
    "id": "active_recall",
    "nameAr": "الاسترجاع النشط",
    "nameEn": "Active Recall / Retrieval Practice",
    "author": "Henry Roediger و Jeffrey Karpicke",
    "evidence": "أقوى طريقة في الأدلة: الاختبار الذاتي بيحسّن الاسترجاع أكتر من إعادة القراءة (Dunlosky 2013: فايدة عالية).",
    "subjectKinds": [
      "any"
    ],
    "nodeKinds": [
      "review"
    ],
    "energyCost": 2,
    "baseMinutes": 20,
    "steps": [
      {
        "order": 1,
        "label": "اقرا الجزء مرة واحدة",
        "hint": "مرة واحدة بس، من غير تخطيط ولا تلخيص",
        "minutes": 5
      },
      {
        "order": 2,
        "label": "اقفل واكتب كل اللي فاكره",
        "hint": "ورقة فاضية: كل حاجة افتكرتها من الجزء، بالترتيب أو من غير ترتيب",
        "minutes": 6
      },
      {
        "order": 3,
        "label": "افتح وصحح الناقص",
        "hint": "قارن بالمصدر وعلّم اللي نسيته أو غلطت فيه",
        "minutes": 4
      },
      {
        "order": 4,
        "label": "استرجع تاني من غير قراءة",
        "hint": "اقفل تاني واكتب اللي كان ناقص، من غير ما تقرا الجزء",
        "minutes": 5
      }
    ],
    "quickMinutes": 7,
    "quickSteps": [
      {
        "order": 1,
        "label": "اقفل واكتب اللي فاكره",
        "hint": "٣ دقايق كتابة متواصلة من الذاكرة",
        "minutes": 3
      },
      {
        "order": 2,
        "label": "افتح وصحح",
        "hint": "علّم الناقص والغلط بس",
        "minutes": 2
      },
      {
        "order": 3,
        "label": "اكتب الناقص تاني",
        "hint": "من غير ما تبص، اكتب اللي علّمته",
        "minutes": 2
      }
    ]
  },
  {
    "id": "spaced",
    "nameAr": "التكرار المتباعد",
    "nameEn": "Spaced Repetition",
    "author": "Hermann Ebbinghaus (١٨٨٥) — وتجميع Cepeda et al.",
    "evidence": "فايدة عالية في تقييم Dunlosky 2013؛ وفي تعلم اللغة التانية عليه meta-analysis (Kim & Webb 2022).",
    "subjectKinds": [
      "any"
    ],
    "nodeKinds": [
      "review"
    ],
    "energyCost": 2,
    "baseMinutes": 22,
    "steps": [
      {
        "order": 1,
        "label": "حدد اللي محتاج حفظ",
        "hint": "تعريفات، تواريخ، كلمات، قواعد — من غير ما تخلطهم بالفهم",
        "minutes": 4
      },
      {
        "order": 2,
        "label": "اعمل بطاقة لكل عنصر",
        "hint": "قدام: السؤال أو الكلمة. ورا: الإجابة + مثال واحد",
        "minutes": 8
      },
      {
        "order": 3,
        "label": "استرجع النهاردة وبكرة",
        "hint": "اختبر نفسك قبل ما تقلب، النهاردة وبعد يوم",
        "minutes": 6
      },
      {
        "order": 4,
        "label": "الغلط يرجع أسرع",
        "hint": "اللي غلطت فيه يرجع بعد يومين، والصح بعد أسبوع",
        "minutes": 4
      }
    ],
    "quickMinutes": 6,
    "quickSteps": [
      {
        "order": 1,
        "label": "اختار ٥ عناصر",
        "hint": "أصعب ٥ حاجات مش فاكرها",
        "minutes": 1
      },
      {
        "order": 2,
        "label": "استرجعهم من الذاكرة",
        "hint": "جاوب قبل ما تبص، وصحح",
        "minutes": 4
      },
      {
        "order": 3,
        "label": "حدد ميعاد الرجوع",
        "hint": "الغلط بكرة، والصح بعد ٣ أيام",
        "minutes": 1
      }
    ]
  },
  {
    "id": "mind_map",
    "nameAr": "الخريطة الذهنية",
    "nameEn": "Mind Map",
    "author": "Tony Buzan",
    "evidence": "مفيش دليل قوي إنها بتحسّن الحفظ أكتر من الاسترجاع، لكنها مفيدة لهيكلة المعلومات وربطها.",
    "subjectKinds": [
      "any"
    ],
    "nodeKinds": [
      "lesson",
      "review"
    ],
    "energyCost": 2,
    "baseMinutes": 27,
    "steps": [
      {
        "order": 1,
        "label": "حط الموضوع في النص",
        "hint": "كلمة أو رسمة للموضوع في نص ورقة كبيرة",
        "minutes": 1
      },
      {
        "order": 2,
        "label": "طلّع الفروع الرئيسية",
        "hint": "٣–٦ فروع بكلمة واحدة على كل خط، والخطوط منحنية وبتتخن عند المركز",
        "minutes": 8
      },
      {
        "order": 3,
        "label": "فرّع التفاصيل ولوّن",
        "hint": "تحت كل فرع التفاصيل، وكل فرع بلون واحد ورمز",
        "minutes": 10
      },
      {
        "order": 4,
        "label": "اقفل وارسمها من دماغك",
        "hint": "ورقة فاضية، ارسم الخريطة من الذاكرة وقارن",
        "minutes": 8
      }
    ],
    "quickMinutes": 9,
    "quickSteps": [
      {
        "order": 1,
        "label": "ارسم ٣ فروع بس",
        "hint": "الموضوع في النص و٣ فروع رئيسية بكلمة واحدة",
        "minutes": 3
      },
      {
        "order": 2,
        "label": "حط التفاصيل تحتهم",
        "hint": "أهم ٣ حاجات تحت كل فرع",
        "minutes": 3
      },
      {
        "order": 3,
        "label": "اقفل وارسم تاني",
        "hint": "من الذاكرة على ورقة فاضية",
        "minutes": 3
      }
    ]
  },
  {
    "id": "interleaving",
    "nameAr": "الخلط بين الأنواع",
    "nameEn": "Interleaving",
    "author": "Doug Rohrer و Kelli Taylor",
    "evidence": "الخلط بيحسّن الأداء بعد فترة أكتر من التجميع حسب النوع (Rohrer & Taylor 2007)، وتقييمه متوسط عند Dunlosky.",
    "subjectKinds": [
      "any"
    ],
    "nodeKinds": [
      "review"
    ],
    "energyCost": 2,
    "baseMinutes": 27,
    "steps": [
      {
        "order": 1,
        "label": "لمّ مسائل من نوعين",
        "hint": "اختار مسائل من درسين أو نوعين مختلفين",
        "minutes": 2
      },
      {
        "order": 2,
        "label": "اخلطهم في جلسة واحدة",
        "hint": "حلهم بالتبادل، مش نوع كامل وبعده التاني",
        "minutes": 15
      },
      {
        "order": 3,
        "label": "اكتب نوع كل مسألة الأول",
        "hint": "قبل ما تحل، اكتب نوعها وإزاي هتفرقها عن التانية",
        "minutes": 5
      },
      {
        "order": 4,
        "label": "قارن غلطك بين الأنواع",
        "hint": "إيه النوع اللي بتغلط فيه أكتر؟ ده اللي تراجعه",
        "minutes": 5
      }
    ],
    "quickMinutes": 10,
    "quickSteps": [
      {
        "order": 1,
        "label": "٦ مسائل من نوعين",
        "hint": "٣ من نوع و٣ من نوع تاني",
        "minutes": 1
      },
      {
        "order": 2,
        "label": "حلهم بالتبادل",
        "hint": "واحد من ده وواحد من ده، ومتجمّعش",
        "minutes": 6
      },
      {
        "order": 3,
        "label": "اكتب نوع اللي غلطت فيه",
        "hint": "النوع اللي غلطت فيه أكتر",
        "minutes": 3
      }
    ]
  },
  {
    "id": "elaboration",
    "nameAr": "الأسئلة السببية",
    "nameEn": "Elaborative Interrogation",
    "author": "تقييم Dunlosky et al.",
    "evidence": "فايدة متوسطة (Dunlosky 2013)؛ أقوى لما السؤال «ليه» محدد ومش عام.",
    "subjectKinds": [
      "any"
    ],
    "nodeKinds": [
      "lesson",
      "review"
    ],
    "energyCost": 2,
    "baseMinutes": 22,
    "steps": [
      {
        "order": 1,
        "label": "خد ٥ معلومات أساسية",
        "hint": "أهم ٥ جمل أو معلومة في الدرس، مش كل حاجة",
        "minutes": 2
      },
      {
        "order": 2,
        "label": "اسأل ليه ومش العكس",
        "hint": "ليه المعلومة دي صح؟ وإيه اللي كان هيحصل لو العكس؟",
        "minutes": 10
      },
      {
        "order": 3,
        "label": "جاوب من غير المصدر",
        "hint": "اكتب إجابتك بكلامك، من غير ما تبص",
        "minutes": 6
      },
      {
        "order": 4,
        "label": "قارن وصحح",
        "hint": "افتح المصدر وقارن إجابتك، وصحح اللي ناقص",
        "minutes": 4
      }
    ],
    "quickMinutes": 8,
    "quickSteps": [
      {
        "order": 1,
        "label": "اختار ٣ معلومات",
        "hint": "أصعب ٣ حاجات في الدرس",
        "minutes": 1
      },
      {
        "order": 2,
        "label": "اسأل ليه لكل واحدة",
        "hint": "اكتب سؤال «ليه» وإجابتك في سطر",
        "minutes": 4
      },
      {
        "order": 3,
        "label": "افتح وقارن",
        "hint": "صحح من المصدر",
        "minutes": 3
      }
    ]
  },
];

export function getMethod(id: string): MethodDef | null {
  return METHODS.find((m) => m.id === id) ?? null;
}

export function methodsFor(nodeKind: PlanNodeKind, _subjectKind: SubjectKind): MethodDef[] {
  return METHODS.filter((m) => m.nodeKinds.includes(nodeKind));
}

/**
 * جدول الاختيار من المكتبة: المادة + نوع الدرس.
 * الافتراضي عند عدم التطابق: الاسترجاع النشط، لأنه أنفع طريقة عامة.
 */
const BY_SUBJECT: Record<string, { lesson?: string; review?: string }> = {
  "التاريخ": { lesson: "sq3r", review: "active_recall" },
  "اللغة العربية": { lesson: "pq4r", review: "elaboration" },
  "اللغة الإنجليزية": { lesson: "cornell", review: "spaced" },
  "البرمجة والذكاء الاصطناعي": { lesson: "feynman", review: "interleaving" },
};

/**
 * The method the platform picks when he has not chosen one.
 * Retrieval and spacing carry the strongest evidence, so a review defaults to
 * them even when the subject table names something weaker.
 */
export function pickMethodId(subjectName: string | null | undefined, nodeKind: PlanNodeKind): string {
  if (nodeKind === "practice") return "active_recall";
  const row = BY_SUBJECT[(subjectName ?? "").trim()];
  if (nodeKind === "review") {
    if (row?.review === "spaced") return "spaced";
    return "active_recall";
  }
  return row?.lesson ?? "active_recall";
}

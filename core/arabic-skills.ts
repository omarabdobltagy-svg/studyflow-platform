/**
 * مهارات اللغة العربية، كل مهارة ومربوطة بالدروس اللي بتتدرس فيها.
 *
 * المصدر: صفحات قسم «هَيَّا نُوظِّف لغتنا الجميلة» في كتابَي اللغة العربية —
 * الجزء الأول والجزء الثاني. لكل ورود صفحة ونص مقتبس، فمفيش ربط بالتخمين.
 * أرقام الصفحات هي المطبوعة في الكتاب (في الجزء الثاني رقم PDF = المطبوع + ١).
 *
 * المهارة مش مهمة في الخطة: بتتدرس جوه درس النص، فبتتحسب مرة واحدة على مستوى
 * المادة، و`lessons` بتتعدد. عشان كده عدّ مهام المنهج ما بيدخلهاش.
 *
 * التوزيع مش متساوي في الكتاب نفسه: «الألف اللينة» و«التوكيد» و«البدل» في درس
 * واحد، و«الهمزة المتطرفة» في أربعة. اللي بيوزن مهارة يقرا `lessons.length`،
 * مش يفترض وزن واحد للكل.
 */

export type ArabicSkillRole = "teach" | "exercise" | "apply";

export interface ArabicSkillEvidence {
  /** الدرس اللي المهارة وردت فيه، من كتالوج المنهج. */
  lessonId: string;
  /** جزء الكتاب: ١ أو ٢. */
  part: number;
  /** رقم الصفحة المطبوعة في الكتاب. */
  page: number;
  /** شرح القاعدة، ولا تدريب عليها، ولا تطبيق على النص. */
  role: ArabicSkillRole;
  roleAr: string;
  /** النص المقتبس اللي يثبت الورود. */
  evidence: string;
}

export interface ArabicSkill {
  id: string;
  title: string;
  branch: string;
  /** الأجزاء اللي المهارة اشتغلت فيها. */
  partsCovered: number[];
  /** الدروس اللي المهارة بتتدرس فيها، مرة واحدة لكل درس. ده وزنها الحقيقي. */
  lessons: string[];
  evidence: ArabicSkillEvidence[];
}

export const ARABIC_SKILLS: ArabicSkill[] = [
  {
    id: "NAHW_01",
    title: "الأسماء الخمسة",
    branch: "نحو",
    partsCovered: [1],
    lessons: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3"],
    evidence: [
      { lessonId: "ARB_U1_L1", part: 1, page: 21, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر» يعرّف الأسماء الخمسة: (أب، أخ، حم، فو، ذو)، وتتبعها تدريبات عليها" },
      { lessonId: "ARB_U1_L2", part: 1, page: 37, role: "exercise", roleAr: "تدريب", evidence: "«هات جملة تبرز أهمية الخُلق تتضمن اسمًا من الأسماء الخمسة»" },
      { lessonId: "ARB_U1_L2", part: 1, page: 38, role: "exercise", roleAr: "تدريب", evidence: "«صحّح الخطأ: استمعت إلى أخو الطالب» (خطأ في الأسماء الخمسة)" },
      { lessonId: "ARB_U1_L3", part: 1, page: 50, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر» للأسماء الخمسة + تدريب تكوين جمل بها" },
    ],
  },
  {
    id: "NAHW_02",
    title: "الممنوع من الصرف وعلل منعه",
    branch: "نحو",
    partsCovered: [1],
    lessons: ["ARB_U2_L1", "ARB_U2_L2", "ARB_U2_L3"],
    evidence: [
      { lessonId: "ARB_U2_L1", part: 1, page: 68, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر» للممنوع من الصرف + «استخرج كل اسم ممنوع من الصرف وعلِّل»" },
      { lessonId: "ARB_U2_L2", part: 1, page: 85, role: "exercise", roleAr: "تدريب", evidence: "«اختر الإجابة الصحيحة» في الممنوع من الصرف" },
      { lessonId: "ARB_U2_L2", part: 1, page: 86, role: "exercise", roleAr: "تدريب", evidence: "«كلمة (إبراهيم) مجرورة، وعلامة جرها ... لأنها ممنوعة من الصرف بسبب العلمية و...»، و«تتفق الكلمتان في علَّتَي المنع من الصرف»" },
      { lessonId: "ARB_U2_L3", part: 1, page: 99, role: "exercise", roleAr: "تدريب", evidence: "«لماذا لم تُنوَّن الكلمات» + اختيار الصواب في الممنوع من الصرف" },
    ],
  },
  {
    id: "NAHW_03",
    title: "النعت",
    branch: "نحو",
    partsCovered: [1],
    lessons: ["ARB_U3_L1", "ARB_U3_L2", "ARB_U3_L3"],
    evidence: [
      { lessonId: "ARB_U3_L1", part: 1, page: 120, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «النعت: تابع يصف اسمًا قبله» + «استخرج نعتًا»" },
      { lessonId: "ARB_U3_L2", part: 1, page: 139, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «النعت الحقيقي: تابع يصف اسمًا قبله، ويطابقه تمامًا في الإعراب والنوع والعدد والتعيين» + «حدّد المنعوت والنعت»" },
      { lessonId: "ARB_U3_L3", part: 1, page: 155, role: "exercise", roleAr: "تدريب", evidence: "«ورد في البيت نعتان، حدّدهما وبيّن نوعهما (حقيقيًا أم سببيًا)»" },
    ],
  },
  {
    id: "NAHW_04",
    title: "البدل",
    branch: "نحو",
    partsCovered: [1],
    lessons: ["ARB_U3_L1"],
    evidence: [
      { lessonId: "ARB_U3_L1", part: 1, page: 120, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «البدل: تابع مقصود بالحكم بلا واسطة بينه وبين المتبوع» + «(ب) بدلًا، وحدّد نوعه»" },
    ],
  },
  {
    id: "NAHW_05",
    title: "العطف",
    branch: "نحو",
    partsCovered: [1],
    lessons: ["ARB_U3_L2", "ARB_U3_L3"],
    evidence: [
      { lessonId: "ARB_U3_L2", part: 1, page: 139, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «العطف: ربط لفظ بلفظ بواسطة حرف، فيتبع المعطوف عليه في الإعراب» + «من أشهر حروفها: الواو، الفاء، ثم، أو، لكن، بل، لا، حتى»" },
      { lessonId: "ARB_U3_L3", part: 1, page: 155, role: "exercise", roleAr: "تدريب", evidence: "«وظّف الشاعر حرف العطف (الواو) لربط هذه الأفعال» + تدريب على جملة تشتمل على معطوف" },
    ],
  },
  {
    id: "BAL_01",
    title: "الأسلوب الخبري والإنشائي",
    branch: "بلاغة",
    partsCovered: [1, 2],
    lessons: ["ARB_U1_L1", "ARB_U1_L2", "ARB_U1_L3", "ARB_U5_L2"],
    evidence: [
      { lessonId: "ARB_U1_L1", part: 1, page: 21, role: "teach", roleAr: "شرح", evidence: "«تذوّق الجمال اللغوي»: «حدّد نوع الأسلوب (خبري، إنشائي)»" },
      { lessonId: "ARB_U1_L1", part: 1, page: 22, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «الأساليب في اللغة العربية نوعان: خبرية وإنشائية» + «أثر الأسلوب»" },
      { lessonId: "ARB_U1_L2", part: 1, page: 38, role: "exercise", roleAr: "تدريب", evidence: "«تذوّق: خبر أم إنشاء؟» + «التحوّل بين الخبر والإنشاء» + «أثر الأسلوب في الإقناع»" },
      { lessonId: "ARB_U1_L3", part: 1, page: 50, role: "exercise", roleAr: "تدريب", evidence: "«تذوّق: خبر أم إنشاء؟»" },
      { lessonId: "ARB_U5_L2", part: 2, page: 93, role: "apply", roleAr: "تطبيق", evidence: "«ما أثر استخدام الأساليب الإنشائية والخبرية في خدمة رؤية الكاتب؟» (تطبيق على النص لا شرح للقاعدة)" },
    ],
  },
  {
    id: "BAL_02",
    title: "الإيجاز والإطناب",
    branch: "بلاغة",
    partsCovered: [1],
    lessons: ["ARB_U2_L1", "ARB_U2_L2", "ARB_U2_L3"],
    evidence: [
      { lessonId: "ARB_U2_L1", part: 1, page: 69, role: "exercise", roleAr: "تدريب", evidence: "«أيُّ الجملتين تُمثّل الإيجاز؟ ولماذا؟ ... أيُّهما يُمثّل الإطناب؟»" },
      { lessonId: "ARB_U2_L2", part: 1, page: 87, role: "exercise", roleAr: "تدريب", evidence: "«أيُّهما تُمثّل الإيجاز؟ ... أيُّهما يُمثّل الإطناب؟ وما فائدة الإطناب في هذا الموضع؟»" },
      { lessonId: "ARB_U2_L3", part: 1, page: 100, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «الإيجاز والإطناب» بتعريفَي الإيجاز (القصر/الحذف) والإطناب (التوضيح/التذييل/التكرار) + «استخرج من البيت السابق إيجازًا وبيّن نوعه وغرَضه»" },
    ],
  },
  {
    id: "BAL_03",
    title: "التشبيه",
    branch: "بلاغة",
    partsCovered: [1, 2],
    lessons: ["ARB_U3_L1", "ARB_U3_L3", "ARB_U6_L2"],
    evidence: [
      { lessonId: "ARB_U3_L1", part: 1, page: 121, role: "teach", roleAr: "شرح", evidence: "«تذوّق: التشبيه في النصوص الفكرية»: «يُستخدم التشبيه في النصوص الفكرية لتقريب المفاهيم المجردة للعقل من خلال صور محسوسة» + «حدّد طرفي التشبيه (المشبه والمشبه به)»" },
      { lessonId: "ARB_U3_L3", part: 1, page: 156, role: "exercise", roleAr: "تدريب", evidence: "مربّع «مهارتي»: «ما الشيء الحقيقي في الصورة؟ ما الشيء الذي شُبّه به؟» + «استخدم صورة بلاغية واحدة على الأقل»" },
      { lessonId: "ARB_U6_L2", part: 2, page: 147, role: "apply", roleAr: "تطبيق", evidence: "«ما العلاقة بين جمال التشبيه والرسالة الفكرية؟» (تطبيق)" },
    ],
  },
  {
    id: "IML_01",
    title: "التاء المربوطة والمفتوحة",
    branch: "إملاء",
    partsCovered: [1],
    lessons: ["ARB_U1_L1", "ARB_U1_L3"],
    evidence: [
      { lessonId: "ARB_U1_L1", part: 1, page: 22, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «التاء المربوطة تُنطق هاءً عند الوقف، وتاءً عند الوصل» + «علِّل: لماذا كُتبت كلمة (قوة) بالتاء المربوطة؟» + «اكتب جملة تنتهي بكلمة بها تاء مربوطة» و«جملة تنتهي بكلمة بها تاء مبسوطة»" },
      { lessonId: "ARB_U1_L3", part: 1, page: 51, role: "exercise", roleAr: "تدريب", evidence: "«ميّز نوع التاء: الحياة، هذّبتم، حياته»" },
    ],
  },
  {
    id: "IML_02",
    title: "الهمزة المتوسطة",
    branch: "إملاء",
    partsCovered: [1],
    lessons: ["ARB_U3_L1", "ARB_U3_L3"],
    evidence: [
      { lessonId: "ARB_U3_L1", part: 1, page: 121, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «عند كتابة الهمزة المتوسطة نُقارن بين حركة الهمزة وحركة الحرف قبلها، ثم نكتبها على الحرف الذي يناسب أقوى الحركتين» + «اكتب جملة تتضمن كلمة فيها همزة متوسطة»" },
      { lessonId: "ARB_U3_L3", part: 1, page: 156, role: "exercise", roleAr: "تدريب", evidence: "«اذكر سبب كتابة الهمزة المتوسطة على (واو) في الكلمتين: (مؤكِّد، يؤدّ)»" },
    ],
  },
  {
    id: "IML_03",
    title: "همزة القطع والوصل",
    branch: "إملاء",
    partsCovered: [1],
    lessons: ["ARB_U2_L1", "ARB_U3_L3"],
    evidence: [
      { lessonId: "ARB_U2_L1", part: 1, page: 70, role: "exercise", roleAr: "تدريب", evidence: "«علِّل كتابة الهمزة في الكلمات الآتية: (أ) إكراه (ب) استخدام (ج) ارتباط» + «صحّح الخطأ الإملائي في الكلمات الآتية: (أ) استجابة (ب) اعلام (ج) إتقاء (د) انسان»" },
      { lessonId: "ARB_U3_L3", part: 1, page: 156, role: "exercise", roleAr: "تدريب", evidence: "«بيّن سبب رسم همزة القطع في أول الكلمتين: (أخي، إليه)»" },
    ],
  },
  {
    id: "IML_04",
    title: "الألف اللينة",
    branch: "إملاء",
    partsCovered: [1],
    lessons: ["ARB_U1_L3"],
    evidence: [
      { lessonId: "ARB_U1_L3", part: 1, page: 51, role: "exercise", roleAr: "تدريب", evidence: "«صحّح الخطأ فيما يلي: (أ) (رمى، نما، سعا) (ب) (حكى، بنا، هدى) (ج) (أمسا، سعى، سما)»" },
    ],
  },
  {
    id: "NAHW_06",
    title: "التوكيد",
    branch: "نحو",
    partsCovered: [2],
    lessons: ["ARB_U4_L1"],
    evidence: [
      { lessonId: "ARB_U4_L1", part: 2, page: 24, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «التوكيد: تابع يُذكر ليدفع عن المؤكَّد احتمال السهو أو الشك أو التجرّؤ»، ويقسمه إلى توكيد لفظي وتوكيد معنوي" },
      { lessonId: "ARB_U4_L1", part: 2, page: 25, role: "exercise", roleAr: "تدريب", evidence: "«ميّز بين التوكيد اللفظي والتوكيد المعنوي في الجُمل الآتية، مع بيان المؤكَّد وحالته الإعرابية»" },
    ],
  },
  {
    id: "NAHW_07",
    title: "التمييز",
    branch: "نحو",
    partsCovered: [2],
    lessons: ["ARB_U4_L2", "ARB_U4_L3"],
    evidence: [
      { lessonId: "ARB_U4_L2", part: 2, page: 41, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «التمييز: اسم نكرة منصوب (غالبًا) يُذكر لإزالة إبهام اسم قبله أو لجملة مبهمة التحديد»، ويقسمه إلى ملفوظ وملحوظ" },
      { lessonId: "ARB_U4_L2", part: 2, page: 41, role: "exercise", roleAr: "تدريب", evidence: "«حدّد التمييز وبيّن نوع المميز (ملفوظ، ملحوظ) في الجمل الآتية»" },
      { lessonId: "ARB_U4_L3", part: 2, page: 57, role: "exercise", roleAr: "تدريب", evidence: "«بيّن حُكم المعدود وتمييزه في الجملتين: (التقطتْ أربعُ صُوَرٍ)، (كتبتُ أحدَ عشرَ سطرًا)»" },
    ],
  },
  {
    id: "NAHW_08",
    title: "العدد والمعدود",
    branch: "نحو",
    partsCovered: [2],
    lessons: ["ARB_U4_L2", "ARB_U4_L3"],
    evidence: [
      { lessonId: "ARB_U4_L2", part: 2, page: 41, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: إعراب تمييز العدد «تمييز الأعداد من (١٠٢): جمع مجرور بالإضافة»، و«العشرة المركبة توافق المعدود»" },
      { lessonId: "ARB_U4_L3", part: 2, page: 57, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «تذكير العدد مع المعدود وتأنيثه: أولًا الأعداد (١، ٢) توافق المعدود تذكيرًا وتأنيثًا ... سادسًا العقود (٢٠، ٩٠) لا تتغير مع التذكير أو التأنيث»" },
      { lessonId: "ARB_U4_L3", part: 2, page: 57, role: "exercise", roleAr: "تدريب", evidence: "«اختر الصواب عددًا ... (أ) (ثلاث، ثلاثة، ثلاث، ثلاثة)» + «أكمل بعدد مناسب: حللتُ ... رموز جمعية»" },
    ],
  },
  {
    id: "NAHW_09",
    title: "الاستثناء",
    branch: "نحو",
    partsCovered: [2],
    lessons: ["ARB_U5_L1", "ARB_U5_L2"],
    evidence: [
      { lessonId: "ARB_U5_L1", part: 2, page: 77, role: "teach", roleAr: "شرح", evidence: "إضاءة نحوية «أسلوب الاستثناء: أركانه ... أنواع الاستثناء بـ(إلا): تام مثبت، تام منفي، ناقص منفي (مُفرَّغ)» + «عيّن المُستثنى منه وأداة الاستثناء والمُستثنى، وبيّن نوع الاستثناء»" },
      { lessonId: "ARB_U5_L1", part: 2, page: 77, role: "exercise", roleAr: "تدريب", evidence: "«اضبط الجوار المنظّم ... وبيّن الحكم الإعرابي للمستثنى»" },
      { lessonId: "ARB_U5_L2", part: 2, page: 95, role: "exercise", roleAr: "تدريب", evidence: "«حدّد نوع الاستثناء وأركانه: (لا يوجّه رعيته إلا لما يرفع شأنها)؛ هل هو تام أم مفرَّغ؟ وما إعراب ما بعد إلا؟»" },
    ],
  },
  {
    id: "NAHW_10",
    title: "النداء والتعجب",
    branch: "نحو",
    partsCovered: [2],
    lessons: ["ARB_U5_L1", "ARB_U5_L2", "ARB_U5_L3"],
    evidence: [
      { lessonId: "ARB_U5_L1", part: 2, page: 78, role: "exercise", roleAr: "تدريب", evidence: "«حوّل إلى نداء مناسب وحدّد دلالته: (أنصت إلى المصالح قبل المواقف)؛ هل النداء للتنبيه أم الاستعطاف أم التعظيم؟» + «صيغ التعجب القياسية: صيغة (ما أفعلَه)، صيغة (أفعِل به)»" },
      { lessonId: "ARB_U5_L2", part: 2, page: 95, role: "exercise", roleAr: "تدريب", evidence: "«صُغ نداءً في خطاب تفاوضي دون لهجة آمرة» + «عبّر بالتعجب عن بشاعة الحرب: (ما أبشع...!) ثم صُغ تعجبًا غير قياسي»" },
      { lessonId: "ARB_U5_L3", part: 2, page: 111, role: "exercise", roleAr: "تدريب", evidence: "«اكتب حكمًا نقديًا يجمع قصرًا ونداءً أو تعجبًا دون تكلّف»" },
    ],
  },
  {
    id: "BAL_04",
    title: "القصر",
    branch: "بلاغة",
    partsCovered: [2],
    lessons: ["ARB_U5_L3", "ARB_U6_L3"],
    evidence: [
      { lessonId: "ARB_U5_L3", part: 2, page: 111, role: "teach", roleAr: "شرح", evidence: "«حلّل (وما الحرب إلا ما علمتم وذقتم): أداة النفي، أداة الاستثناء، المقصور، المقصور عليه، والدلالة» + «حوّل المعنى إلى قصر بـ(إنما)، ثم قارن درجة التوكيد»" },
      { lessonId: "ARB_U6_L3", part: 2, page: 168, role: "exercise", roleAr: "تدريب", evidence: "«صُغ أسلوب قصر تؤكد فيه حُبّك لوطنك بطريقتين مختلفتين: الأولى باستخدام (ما ... إلا)، والثانية باستخدام (إنما)»" },
    ],
  },
  {
    id: "BAL_05",
    title: "المجاز المرسل والكناية",
    branch: "بلاغة",
    partsCovered: [2],
    lessons: ["ARB_U4_L1", "ARB_U4_L2", "ARB_U4_L3"],
    evidence: [
      { lessonId: "ARB_U4_L1", part: 2, page: 25, role: "teach", roleAr: "شرح", evidence: "«تذوّق الجمال اللغوي: المجاز المرسل والكناية» + صندوق «تذكّر»: «الكناية: لفظ أُطلق وأُريد به لازم معناه» وأنواعها + «استخرج من النص كناية تدلّ على أهمية التكامل بين الرجل والمرأة»" },
      { lessonId: "ARB_U4_L2", part: 2, page: 42, role: "exercise", roleAr: "تدريب", evidence: "«في (السائرة عالية الجبهة) كناية. عمّ تكني؟ وكيف تخدم صورة المرأة؟» + «حدّد المجاز المرسل في: (تلوحها الأيدي النحيفة)، وبيّن علاقته وسرّ جماله»" },
      { lessonId: "ARB_U4_L3", part: 2, page: 57, role: "exercise", roleAr: "تدريب", evidence: "«حلّل المجاز المرسل: المقصود، العلاقة، الأثر في المعنى» + «فسّر الكناية عن الإنسان العامل وأثرها»" },
    ],
  },
  {
    id: "BAL_06",
    title: "المحسنات (الطباق والمقابلة والجناس)",
    branch: "بلاغة",
    partsCovered: [2],
    lessons: ["ARB_U5_L2", "ARB_U5_L3"],
    evidence: [
      { lessonId: "ARB_U5_L2", part: 2, page: 96, role: "teach", roleAr: "شرح", evidence: "«تذوّق: المحسنات وأسرارها الجمالية»: «حلّل طباقًا أو مقابلة، وبيّن المفارقة التي يبرزها» + «كيف خدم التوازي والمحسّن الفكرة لا الزخرفة؟»" },
      { lessonId: "ARB_U5_L3", part: 2, page: 112, role: "teach", roleAr: "شرح", evidence: "«تذوّق: المحسنات في خدمة التجربة»: «فرّق بين الطباق المعنوي والجناس اللفظي»، «حلّل أثر التكرار في الإيقاع والموقف الوجداني»، «صُغ مقابلة بين السلام والحرب»" },
    ],
  },
  {
    id: "NAHW_11",
    title: "المقصور والمنقوص والممدود",
    branch: "نحو",
    partsCovered: [2],
    lessons: ["ARB_U6_L1", "ARB_U6_L2", "ARB_U6_L3"],
    evidence: [
      { lessonId: "ARB_U6_L1", part: 2, page: 134, role: "teach", roleAr: "شرح", evidence: "جدول «الاسم المقصور / المنقوص / الممدود» مع العلامة والتوظيف + «صنّف: الملتقى، الراعي، بناء، آراء، هُدى (مقصور، منقوص، ممدود)»" },
      { lessonId: "ARB_U6_L1", part: 2, page: 135, role: "exercise", roleAr: "تدريب", evidence: "«علِّل: حذف الياء وثبوتها في (مؤثّر واعٍ)، (رأيتُ ساعيًا في الخير)، (مررتُ بساعٍ في الخير)»" },
      { lessonId: "ARB_U6_L2", part: 2, page: 152, role: "exercise", roleAr: "تدريب", evidence: "«استخرج من النص المقروء اسمًا ممدودًا، واسمًا مقصورًا، واسمًا منقوصًا» + «علِّل: حذف الياء وثبوتها في (هذا ساعٍ إلى المعرفة)»" },
      { lessonId: "ARB_U6_L3", part: 2, page: 168, role: "exercise", roleAr: "تدريب", evidence: "«عد إلى الأبيات واستخرج اسمًا مقصورًا، واسمًا منقوصًا ثبّتت ياؤه، ثم اقترح اسمًا ممدودًا يناسب أجواء النفي»" },
    ],
  },
  {
    id: "IML_05",
    title: "الهمزة المتطرفة",
    branch: "إملاء",
    partsCovered: [1, 2],
    lessons: ["ARB_U1_L3", "ARB_U3_L2", "ARB_U4_L2", "ARB_U4_L3"],
    evidence: [
      { lessonId: "ARB_U1_L3", part: 1, page: 51, role: "exercise", roleAr: "تدريب", evidence: "«اختر الكتابة الصحيحة: (أ) (تكافؤ، تباطؤ، عبءا) (ب) (جزءا، جزءا، ماءا) (ج) (تفاؤل، تفائل، تشائم)» (تدريب مخصّص لرسم الهمزة المتطرفة)" },
      { lessonId: "ARB_U3_L2", part: 1, page: 141, role: "exercise", roleAr: "تدريب", evidence: "«صوّب الأخطاء الإملائية في العبارة الآتية، مع ذكر السبب» + «اكتب جملة من إنشائك ... على أن تتضمن كلمة تنتهي بهمزة متطرفة على الألف»" },
      { lessonId: "ARB_U4_L2", part: 2, page: 42, role: "exercise", roleAr: "تدريب", evidence: "«صحّح لغتك: الهمزة المتطرفة» + «صوّب: (إن بناء الوعي يبدأ من مبدأ واضح، ورأي مسؤول، وهدوء يحفظ للمجتمع صفاءه)»" },
      { lessonId: "ARB_U4_L3", part: 2, page: 58, role: "teach", roleAr: "شرح", evidence: "صندوق «قاعدة سريعة»: «تُرسم الهمزة المتطرفة وفق حركة الحرف قبلها: الكسرة تناسب الياء، والضمة تناسب الواو، والفتحة تناسب الألف، والسكون أو حرف المد يناسب السطر» + «علِّل رسم الهمزة: رداء، سيّئ، امرؤ، هدوء»" },
    ],
  },
  {
    id: "IML_06",
    title: "التنوين",
    branch: "إملاء",
    partsCovered: [2],
    lessons: ["ARB_U6_L2", "ARB_U6_L3"],
    evidence: [
      { lessonId: "ARB_U6_L2", part: 2, page: 153, role: "teach", roleAr: "شرح", evidence: "صندوق «تذكّر»: «التنوين الضم والفتح والكسر نون ساكنة زائدة تُنطق ولا تُكتب، ويُراد ألف في المنصوب المنوَّن: (فكرةً، شفاءً)، ولا تُزاد مع التاء المربوطة أو الهمزة المسبوقة بألف»" },
      { lessonId: "ARB_U6_L2", part: 2, page: 153, role: "exercise", roleAr: "تدريب", evidence: "«فرّق بين: (فكرٌ / فكرًا / فكرٍ)، وبيّن موقع كل صورة في جملة مفيدة» + «اضبط الهمزات: (أداة، أفكار، أهميّة، بيئة، قارئ، مؤقتًا، شركاء)»" },
      { lessonId: "ARB_U6_L3", part: 2, page: 169, role: "exercise", roleAr: "تدريب", evidence: "«علِّل تنوين (ظمأ)، وكتابة (رجاء) بلا ألف ثانية» + «صحّح: (مرّت سِنَة حُلوة)، (ظمأن)، (هذا شراعن بعيد)»" },
    ],
  },
  {
    id: "IML_07",
    title: "ضمائر الخطاب",
    branch: "إملاء",
    partsCovered: [2],
    lessons: ["ARB_U5_L2", "ARB_U5_L3"],
    evidence: [
      { lessonId: "ARB_U5_L2", part: 2, page: 96, role: "exercise", roleAr: "تدريب", evidence: "«صحّح لغتك: ضمائر الخطاب. ميّز الضمير (كاف الخطاب) من حيث مَحلّها الإعرابي فيما يلي: (رأيُك)، (أكرمَك)، (إليك)»" },
      { lessonId: "ARB_U5_L3", part: 2, page: 112, role: "teach", roleAr: "شرح", evidence: "إضاءة «الخريطة: ألف الاثنين: وجدتما، تداركتما، قلتما؛ واو الجماعة / ميم الجمع: أقسمتم، نفسكم، علمتم» + «حدّد المخاطب والعدد في: (وجدتما، تادركتما، قلتما، أصبحتما)»" },
    ],
  },
];

/** كل مهارة في درس، بالترتيب اللي الكتاب بيقدّم بيه. */
export const SKILLS_BY_LESSON: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = {};
  for (const skill of ARABIC_SKILLS) {
    for (const lessonId of skill.lessons) {
      (out[lessonId] ??= []).push(skill.id);
    }
  }
  return out;
})();

/** أسماء مهارات الدروس، للعرض جوه المهمة. */
export function skillTitlesForLessons(lessonIds: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const lessonId of lessonIds) {
    for (const skillId of SKILLS_BY_LESSON[lessonId] ?? []) {
      if (seen.has(skillId)) continue;
      seen.add(skillId);
      const skill = ARABIC_SKILLS.find((entry) => entry.id === skillId);
      if (skill) out.push(skill.title);
    }
  }
  return out;
}

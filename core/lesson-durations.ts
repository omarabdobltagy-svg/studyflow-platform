/* Real lesson durations, from the platforms own numbers and nothing else.
 *
 * Two sources only: the Englishawy course index (each lecture carries its
 * own HH:MM:SS) and Bassthalk lecture items (each item carries «٥٣ دقيقة»).
 * A lesson with no entry here has NO duration, and the UI draws no time for
 * it at all: no placeholder, no zero, no invented thirty minutes.
 */

export const LESSON_DURATION_MIN: Record<string, number> = {
  "50 امتحان فيهم 1500 سؤال مابين كلمات وجرامر وسكيلز": 6,
  "beyond the brand": 205,
  "creative arts as leisure activities": 221,
  "digital consumption": 165,
  "exploring modern lifestyles": 201,
  "food waste": 156,
  "lesson four and five understanding mental health": 210,
  "lesson three jre and critical thinking skills": 59,
  "lesson two part one": 221,
  "not exactly a relaxing day": 198,
  "novel the lost world chapter one": 120,
  "novel the lost world chapter three": 115,
  "novel the lost world chapter two": 125,
  "participle phrases skills jre": 240,
  "prepositional phrases of place and time": 100,
  "screen time and young people": 210,
  "sites of memory": 185,
  "sites of memory تدريب jre مقالي بخط اليد شرح نص القراءه شرح الكلمات والمترادفات وحل الوجب": 185,
  "social media and historical events": 250,
  "social media and self image": 295,
  "sport and physical activity as leisure": 295,
  "the museum as a storyteller": 150,
  "the viral past": 150,
  "understanding mental health": 210,
  "whose responsibility is it": 180,
  "writing skills unit one lesson one jre": 100,
  "احضر المراجعه علي اليوتيوب وسلم الواجب بتاعك هنا": 366,
  "ادخل دلوقتي علي كويزات المحاضره وسلم الواجب بتاعك": 3,
  "الاسلوب الخبري والانشائي": 60,
  "الاسماء الخمسه": 53,
  "الامتحان فيه اسئله بدرجتين وتسليم مقالي فخليك مستعد": 3,
  "الايجاز والاطناب": 43,
  "البدل": 129,
  "التاء المربوطه والمفتوحه": 68,
  "التشبيه": 33,
  "العطف": 86,
  "المجاز المرسل والكنايه": 42,
  "المحسنات الطباق والمقابله والجناس": 28,
  "الممنوع من الصرف وعلل منعه": 80,
  "النعت": 84,
  "الهمزه المتطرفه": 68,
  "الهمزه المتوسطه": 48,
  "امتحان شامل علي الوحده الاولي بكالوريا": 8,
  "تدريب jre قراءه وشرح نص القراءه والاستماع شرح الكلمات حل الكلمات اسئله التفكير التحليلي": 295,
  "تدريب jre مقالي بخط اليد شرح نص القراءه شرح الكلمات والمترادفات وحل الواجب": 205,
  "تدريب jre مقالي بخط اليد شرح نص القراءه شرح الكلمات والمترادفات وحل الوجب": 150,
  "تدريب jre وقراءه نص القراءه وشرح كلمات الدرس الرابع والخامس": 198,
  "حصه jre شرح جرامر unit 2 سكيلز opinion paragraph فقره الراي": 260,
  "شرح جرامر concession clauses وسكيلز discursive paragraph وحل اسئله التفكير النقدي": 180,
  "شرح كلمات الدرس الاول نص القراءه وشرح الكلمات والحل عليها تطبيقات jre": 210,
  "شرح كلمات الدرس ونص القراءه وشرح الكلمات والحل عليها تطبيقات jre سكيلز الدرس الرابع والخامس": 250,
  "شرح مهارات الدرس الرابع والخامس و jre وتقفيل الوحده الثانيه": 108,
  "شرح وتدريب jre سكيلز مقال الراي وتدريب كتابه مقال": 135,
  "شرح وتدريب jre قراه نص الريدنج للدرس الثالث شرح الكلمات تدريب التفكير النقدي": 165,
  "شرح وحل علي الجرامر التقديم وشرح وحل سكيلز الدرس الاول التقرير الرسمي": 205,
  "همزه القطع والوصل": 54,
};

export const LESSON_DURATION_SOURCE: Record<string, string> = {
  "50 امتحان فيهم 1500 سؤال مابين كلمات وجرامر وسكيلز": "englishawy:724078",
  "beyond the brand": "englishawy:728890",
  "creative arts as leisure activities": "englishawy:724573",
  "digital consumption": "englishawy:729486",
  "exploring modern lifestyles": "englishawy:720959",
  "food waste": "englishawy:728150",
  "lesson four and five understanding mental health": "englishawy:722490",
  "lesson three jre and critical thinking skills": "englishawy:722163",
  "lesson two part one": "englishawy:724573",
  "not exactly a relaxing day": "englishawy:725653",
  "novel the lost world chapter one": "englishawy:723776",
  "novel the lost world chapter three": "englishawy:727897",
  "novel the lost world chapter two": "englishawy:727160",
  "participle phrases skills jre": "englishawy:721266",
  "prepositional phrases of place and time": "englishawy:726382",
  "screen time and young people": "englishawy:724272",
  "sites of memory": "englishawy:726012",
  "sites of memory تدريب jre مقالي بخط اليد شرح نص القراءه شرح الكلمات والمترادفات وحل الوجب": "englishawy:726012",
  "social media and historical events": "englishawy:727647",
  "social media and self image": "englishawy:720484",
  "sport and physical activity as leisure": "englishawy:725259",
  "the museum as a storyteller": "englishawy:726611",
  "the viral past": "englishawy:727341",
  "understanding mental health": "englishawy:722490",
  "whose responsibility is it": "englishawy:721896",
  "writing skills unit one lesson one jre": "englishawy:720645",
  "احضر المراجعه علي اليوتيوب وسلم الواجب بتاعك هنا": "englishawy:727577",
  "ادخل دلوقتي علي كويزات المحاضره وسلم الواجب بتاعك": "englishawy:723390",
  "الاسلوب الخبري والانشائي": "bassthalk:1",
  "الاسماء الخمسه": "bassthalk:1",
  "الامتحان فيه اسئله بدرجتين وتسليم مقالي فخليك مستعد": "englishawy:728343",
  "الايجاز والاطناب": "bassthalk:7",
  "البدل": "bassthalk:9",
  "التاء المربوطه والمفتوحه": "bassthalk:10",
  "التشبيه": "bassthalk:4",
  "العطف": "bassthalk:13",
  "المجاز المرسل والكنايه": "bassthalk:9",
  "المحسنات الطباق والمقابله والجناس": "bassthalk:11",
  "الممنوع من الصرف وعلل منعه": "bassthalk:5",
  "النعت": "bassthalk:8",
  "الهمزه المتطرفه": "bassthalk:10",
  "الهمزه المتوسطه": "bassthalk:7",
  "امتحان شامل علي الوحده الاولي بكالوريا": "englishawy:723685",
  "تدريب jre قراءه وشرح نص القراءه والاستماع شرح الكلمات حل الكلمات اسئله التفكير التحليلي": "englishawy:725259",
  "تدريب jre مقالي بخط اليد شرح نص القراءه شرح الكلمات والمترادفات وحل الواجب": "englishawy:728890",
  "تدريب jre مقالي بخط اليد شرح نص القراءه شرح الكلمات والمترادفات وحل الوجب": "englishawy:726611",
  "تدريب jre وقراءه نص القراءه وشرح كلمات الدرس الرابع والخامس": "englishawy:725653",
  "حصه jre شرح جرامر unit 2 سكيلز opinion paragraph فقره الراي": "englishawy:724852",
  "شرح جرامر concession clauses وسكيلز discursive paragraph وحل اسئله التفكير النقدي": "englishawy:726962",
  "شرح كلمات الدرس الاول نص القراءه وشرح الكلمات والحل عليها تطبيقات jre": "englishawy:724272",
  "شرح كلمات الدرس ونص القراءه وشرح الكلمات والحل عليها تطبيقات jre سكيلز الدرس الرابع والخامس": "englishawy:727647",
  "شرح مهارات الدرس الرابع والخامس و jre وتقفيل الوحده الثانيه": "englishawy:725734",
  "شرح وتدريب jre سكيلز مقال الراي وتدريب كتابه مقال": "englishawy:729147",
  "شرح وتدريب jre قراه نص الريدنج للدرس الثالث شرح الكلمات تدريب التفكير النقدي": "englishawy:729486",
  "شرح وحل علي الجرامر التقديم وشرح وحل سكيلز الدرس الاول التقرير الرسمي": "englishawy:728544",
  "همزه القطع والوصل": "bassthalk:6",
};

/** The comparison key: no tashkeel, one alef, one ya, no punctuation, and the
 *  «بلاغة:» / «نحو:» prefix dropped so a skill matches its own lesson title. */
export function durationKey(title: string): string {
  return (title || "")
    .replace(/[\u0617-\u061A\u064B-\u0652]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/^[^:]{2,12}:\s*/, "")
    .replace(/[^\w\u0621-\u064A ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** The platform's own minutes for this lesson, or null when it never gave one. */
export function lessonDurationMin(...titles: (string | null | undefined)[]): number | null {
  for (const title of titles) {
    if (!title) continue;
    const key = durationKey(title.split(" — ")[0] || title);
    const hit = LESSON_DURATION_MIN[key];
    if (typeof hit === "number" && hit > 0) return hit;
  }
  return null;
}

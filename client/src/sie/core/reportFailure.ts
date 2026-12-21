/**
 * بلاغ عن فشل كان بيتبلع.
 *
 * في المسار اللي بيعمل الحساب من أسئلة الإعداد فيه catch فاضي: لو حفظ الإجابات
 * فشل، الحساب بيتفتح فاضي والطالب بيشوف خطة مش موجودة، ومحدش بيعرف ليه. نفس
 * الحكاية في حفظ الخطة قبل شاشة الحساب. الفشل الصامت ده هو اللي خلّى عيب
 * «خطة فاضية بعد التسجيل» ياخد يوم كامل.
 *
 * الدالة دي مش بتغيّر المسار: بتبعت البلاغ لسجل الأخطاء (نفس المسار اللي
 * CrashBoundary بيستخدمه) وبترجع. السجل بيقول السبب والحالة (٤٠٠ «لا توجد
 * مواد صالحة» مثلًا)، وأول ظهور للخطأ في الساعة بيوصل لصاحب المنتج.
 */
/* بلاغ واحد لكل مكوّن في التحميل الواحد. الحفظ التلقائي للدفت بيحاول مع كل
   تعديل، فلو السيرفر بيرفض، كل محاولة كانت هتكتب صف في سجل الأخطاء وتخلي
   السجل ضوضاء بدل ما يكون إشارة. */
const reported = new Set<string>();

export function reportSilentFailure(
  component: string,
  error: unknown,
  detail?: Record<string, unknown>,
): void {
  if (reported.has(component)) return;
  reported.add(component);
  try {
    const message = error instanceof Error ? error.message : String(error);
    const status = (error as { status?: number } | null)?.status ?? null;
    void fetch("/api/client-error", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        message: `[${component}] ${message}`.slice(0, 500),
        name: error instanceof Error ? error.name : "SilentFailure",
        component: JSON.stringify({ status, ...(detail ?? {}) }).slice(0, 800),
        path:
          typeof location !== "undefined"
            ? `${location.pathname}${location.search || ""}`.slice(0, 200)
            : "",
      }),
    }).catch(() => {});
  } catch {
    /* الشبكة وقعت: مفيش بلاغ، والمسار الأصلي بيكمل زي ما هو. */
  }
}

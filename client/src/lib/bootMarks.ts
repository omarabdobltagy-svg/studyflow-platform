/**
 * علامات وقت على مسار الـboot. الأرقام دي هي اللي بتقول أي خطوة بتتقلب،
 * بدل ما نحكم من رقم واحد على نظام متقلب.
 */
export function bootMark(name: string): void {
  try {
    performance.mark(`boot:${name}`);
  } catch {
    /* متصفح قديم أو بيئة اختبار: العلامة مش شرط لتشغيل التطبيق. */
  }
}

export function bootMeasures(): Record<string, number> {
  const out: Record<string, number> = {};
  try {
    const names = ["html", "entry-exec", "auth-start", "auth-end", "state-start", "state-end", "render", "content"];
    for (let i = 1; i < names.length; i += 1) {
      try {
        const m = performance.measure(`boot:${names[i - 1]}->${names[i]}`, `boot:${names[i - 1]}`, `boot:${names[i]}`);
        out[`${names[i - 1]}->${names[i]}`] = Math.round(m.duration);
      } catch {
        /* العلامة الناقصة بتتخطى */
      }
    }
    out.total = Math.round(performance.now());
  } catch {
    /* ignore */
  }
  return out;
}

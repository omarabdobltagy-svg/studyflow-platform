/**
 * تصنيف فشل الطلب — أربع حالات ليها أربع رسائل وأربع أزرار.
 * ٤٢٩ عمره ما يتقال عليه «مفيش اتصال»: ده السيرفر رد وقال «مش دلوقتي».
 */
export type ErrorKind = "offline" | "rate_limited" | "server_error" | "auth";

export type Failure = {
  kind: ErrorKind;
  /** رسالة للطالب بالعامية، ومفيش فيها أي رقم مخترع. */
  message: string;
  /** نص الزرار. */
  action: string;
  /** هل يجوز نعرض نسخة محفوظة؟ الـoffline بس. */
  canShowCached: boolean;
  /** هل نعيد المحاولة تلقائيًا؟ */
  autoRetry: boolean;
};

const COPY: Record<ErrorKind, Omit<Failure, "kind">> = {
  offline: {
    message: "مفيش اتصال بالنت — دي آخر نسخة محفوظة من خطتك، وبتتقرأ بس.",
    action: "جرّب تاني",
    canShowCached: true,
    autoRetry: false,
  },
  rate_limited: {
    message: "السيرفر مش قادر يستقبل طلبات دلوقتي — استنى شوية وجرّب تاني.",
    action: "جرّب تاني",
    canShowCached: false,
    autoRetry: false,
  },
  server_error: {
    message: "في مشكلة عندنا إحنا، مش عندك — جرّب تاني بعد شوية.",
    action: "جرّب تاني",
    canShowCached: false,
    autoRetry: true,
  },
  auth: {
    message: "جلستك انتهت — سجّل دخول تاني.",
    action: "تسجيل الدخول",
    canShowCached: false,
    autoRetry: false,
  },
};

export function failureFor(kind: ErrorKind): Failure {
  return { kind, ...COPY[kind] };
}

/**
 * `status` = كود HTTP، أو 0 لو الطلب ما وصلش للسيرفر أصلًا.
 * `online` = `navigator.onLine`.
 */
export function classify(status: number, online = true): ErrorKind {
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server_error";
  if (status === 0) return online ? "server_error" : "offline";
  /* أي 4xx تاني مش مصنّف: مش مشكلة شبكة، ومش مشكلة عندنا. */
  return "server_error";
}

/** من استثناء fetch: TypeError معناها الشبكة، وأي حاجة تانية سيرفر. */
export function classifyError(err: unknown, online = true): ErrorKind {
  if (!online) return "offline";
  if (err instanceof TypeError) return "offline";
  if (err && typeof err === "object" && "status" in err) {
    return classify(Number((err as { status: unknown }).status), online);
  }
  return "server_error";
}

/**
 * قرار شاشة البداية: هل نعرض النسخة المحفوظة؟
 * الـ`offline` بس — ٤٢٩ و٥xx معناهم إن السيرفر رد، وعرض خطة قديمة وقتها
 * بيخلي الطالب يشتغل على خطة مش خطته.
 */
export function bootstrapDecision(
  kind: ErrorKind,
  hasCached: boolean,
): { useCached: boolean; failure: Failure } {
  return { useCached: kind === "offline" && hasCached, failure: failureFor(kind) };
}

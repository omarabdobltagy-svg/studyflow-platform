/**
 * The browser's side of the daily reminder.
 *
 * The subscription is made by the browser, not by the app: the service worker
 * asks the push service for an endpoint, the endpoint plus two keys is what the
 * Worker needs to send later. This file only carries that handshake and the
 * student's chosen hour.
 *
 * Two refusals are worth naming instead of swallowing: a browser that denied the
 * permission (only the student can undo that), and an iPhone browser that is not
 * an installed app yet (Safari only allows push from the home screen).
 */

export interface NotifyState {
  supported: boolean;
  enabled: boolean;
  hour: number;
  key: string | null;
}

const FALLBACK: NotifyState = { supported: false, enabled: false, hour: 17, key: null };

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/core/notify${path}`, {
    credentials: "include",
    headers: { "content-type": "application/json" },
    ...init,
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch (_) {
    parsed = {};
  }
  if (!res.ok) {
    const message =
      (typeof parsed.errorAr === "string" && parsed.errorAr) ||
      (typeof parsed.error === "string" && parsed.error) ||
      "حصل خطأ — جرّب تاني";
    throw new Error(message);
  }
  return parsed as T;
}

export async function fetchNotifyState(): Promise<NotifyState> {
  try {
    const state = await call<NotifyState>("");
    return { ...FALLBACK, ...state };
  } catch (_) {
    return FALLBACK;
  }
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const normalized = base64.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.length % 4 === 0 ? normalized : normalized + "=".repeat(4 - (normalized.length % 4));
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/** True on an iPhone/iPad browser that is not running as an installed app. */
function iosNeedsInstall(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && "ontouchend" in document);
  if (!isIos) return false;
  const standalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return !standalone;
}

export function notifySupportReason(): string | null {
  if (typeof window === "undefined") return "الإشعارات مش متاحة هنا";
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return "المتصفح ده مش بيدعم الإشعارات";
  }
  if (iosNeedsInstall()) return "على الآيفون: ضيف مِحور للشاشة الرئيسية الأول، وبعدها الإشعارات هتشتغل";
  return null;
}

export async function enableNotifications(hour: number): Promise<NotifyState> {
  const blocked = notifySupportReason();
  if (blocked) throw new Error(blocked);

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("المتصفح رفض الإشعارات — تقدر تسمح بيها من إعدادات المتصفح");
  }

  const state = await call<NotifyState>("");
  if (!state.key) throw new Error("التنبيهات مش متظبطة على السيرفر");

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(state.key),
    }));

  const json = subscription.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
    throw new Error("المتصفح مبعتش اشتراك صالح");
  }
  return call<NotifyState>("/subscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys, hour }),
  });
}

export async function setNotifyHour(hour: number): Promise<void> {
  await call("/hour", { method: "POST", body: JSON.stringify({ hour }) });
}

export async function disableNotifications(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await call("/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint: subscription.endpoint }) });
      await subscription.unsubscribe();
      return;
    }
  } catch (_) {
    // Fall through: the server row is the thing that stops the reminder.
  }
  await call("/unsubscribe", { method: "POST", body: JSON.stringify({}) });
}

export async function sendTestNotification(): Promise<{ sent: number }> {
  return call<{ sent: number }>("/test", { method: "POST", body: JSON.stringify({}) });
}

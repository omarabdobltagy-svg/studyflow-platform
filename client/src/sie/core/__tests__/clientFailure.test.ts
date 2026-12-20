/**
 * اختبار سلوك الطلب نفسه، مش التصنيف بس: الرد الحقيقي من الشبكة
 * (٤٢٩ / شبكة مقطوعة) بيمشي في `getBootstrap` ويوصل للشاشة بالشكل الصح.
 * من غير سيرفر ومن غير متصفح: `fetch` و`localStorage` مستبدلين هنا.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ClientModule = typeof import("../client");

const CACHE_KEY = "sie-last-known-snapshot";
const snapshot = {
  plan: { generatedAt: "2026-12-20T17:00:00.000Z", lastKnown: false, days: [] },
  changes: [],
} as unknown as Record<string, unknown>;

let store: Record<string, string> = {};

function installDom(online: boolean, search = "") {
  store = {};
  (globalThis as unknown as { window: unknown }).window = {
    location: { search, hostname: "mehwar-omar.studyflow-omar.workers.dev", pathname: "/horizon", assign: vi.fn() },
    setTimeout: setTimeout,
  };
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  };
  (globalThis as unknown as { document: unknown }).document = {
    cookie: "",
    addEventListener: vi.fn(),
    visibilityState: "visible",
  };
  Object.defineProperty(globalThis, "navigator", { value: { onLine: online }, configurable: true });
}

async function loadClient(): Promise<ClientModule> {
  vi.resetModules();
  return (await import("../client")) as ClientModule;
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getBootstrap مع ٤٢٩", () => {
  it("بيرمي ApiFailureError نوعه rate_limited، ومش بيقول «مفيش اتصال»", async () => {
    installDom(true);
    const cached = JSON.stringify(snapshot);
    store[CACHE_KEY] = cached; // نسخة محفوظة موجودة عشان نتأكد إنها مش بتتعرض
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "too many" }), { status: 429 }));

    const { getBootstrap } = await loadClient().then((m) => m.coreApiClient);
    await expect(getBootstrap()).rejects.toMatchObject({ kind: "rate_limited", canShowCached: false });
    await expect(getBootstrap()).rejects.toThrow(/السيرفر/);
    await expect(getBootstrap()).rejects.not.toThrow(/مفيش اتصال/);
  });
});

describe("getBootstrap مع شبكة مقطوعة", () => {
  it("بيرجّع النسخة المحفوظة معلّمة lastKnown", async () => {
    installDom(false);
    store[CACHE_KEY] = JSON.stringify(snapshot);
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });

    const client = await loadClient();
    const body = (await client.coreApiClient.getBootstrap()) as unknown as {
      plan: { lastKnown: boolean };
    };
    expect(body.plan.lastKnown).toBe(true);
  });

  it("من غير نسخة محفوظة: ApiFailureError نوعه offline", async () => {
    installDom(false);
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });

    const client = await loadClient();
    await expect(client.coreApiClient.getBootstrap()).rejects.toMatchObject({ kind: "offline" });
  });
});

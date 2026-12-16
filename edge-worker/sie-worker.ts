import {
  SID_COOKIE_NAME,
  handleAuthHttp,
  resolveAuthViewer,
  type AuthAccountStore,
} from "../core/auth";
import { handleCoreHttp, type CoreStateStore } from "../core/http";
import type { CoreState } from "../core/types";
import { createD1AccountStore, createD1StateStore, createGuestStateStore, type D1Like } from "./d1-store";

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

interface AssetsFetcherLike {
  fetch(req: Request): Promise<Response>;
}

interface WorkerEnv {
  ASSETS?: AssetsFetcherLike;
  PREVIEW_KV?: KvNamespaceLike;
  DB?: D1Like;
  /** Signing key for the session cookie. A secret in production, a var locally. */
  AUTH_SECRET?: string;
}

const isolateCache = new Map<string, CoreState>();
const DEV_SECRET = "sie-dev-secret-not-for-production";

function parseCookies(cookieHeader: string): Record<string, string> {
  const out: Record<string, string> = {};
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

function makeUuid(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/__preview_seed.json") {
      return new Response("Not Found", { status: 404 });
    }

    if (url.pathname === "/api/system/time") {
      return jsonResponse({
        serverTime: new Date().toISOString(),
        serverTimeMs: Date.now(),
        timeZone: "Africa/Cairo",
      });
    }

    if (url.pathname.startsWith("/api/core")) {
      const method = request.method.toUpperCase();
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const origin = request.headers.get("origin");
        if (origin) {
          try {
            if (new URL(origin).origin !== url.origin) {
              return jsonResponse({ error: "cross-origin request rejected" }, 403);
            }
          } catch {
            return jsonResponse({ error: "invalid origin" }, 403);
          }
        }
      }

      const cookies = parseCookies(request.headers.get("cookie") || "");
      let sid = cookies[SID_COOKIE_NAME];
      let issuedNew = false;
      if (!sid || !/^[a-zA-Z0-9_-]{8,96}$/.test(sid)) {
        sid = makeUuid();
        issuedNew = true;
      }

      const query: Record<string, string | undefined> = {};
      for (const [k, v] of url.searchParams.entries()) query[k] = v;

      let body: unknown = undefined;
      if (method !== "GET" && method !== "HEAD") {
        try {
          body = await request.json();
        } catch {
          body = {};
        }
      }

      const authSecret = env.AUTH_SECRET || DEV_SECRET;
      const guestStore = createGuestStateStore(env.PREVIEW_KV, isolateCache);
      const userStore: CoreStateStore = env.DB ? createD1StateStore(env.DB) : guestStore;
      const accountStore: AuthAccountStore | null = env.DB ? createD1AccountStore(env.DB) : null;

      const setCookies: string[] = [];
      const isHttps = url.protocol === "https:";
      if (issuedNew) {
        setCookies.push(
          `${SID_COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Lax; ${isHttps ? "Secure; " : ""}Max-Age=31536000`,
        );
      }

      // ---- account routes: sign up, sign in, sign out, who am I ----
      if (url.pathname.startsWith("/api/core/auth")) {
        if (!accountStore) {
          return jsonResponse(
            { errorAr: "تسجيل الدخول مش متاح على النسخة دي — قاعدة البيانات مش مربوطة" },
            503,
            setCookies.length ? { "set-cookie": setCookies[0]! } : {},
          );
        }
        const res = await handleAuthHttp(
          {
            method,
            path: url.pathname,
            body,
            cookies,
            guestStudentKey: sid,
            authSecret,
            isSecureRequest: isHttps,
          },
          accountStore,
          // The auth module works with a get/set pair; the plan store speaks
          // load/save. One adapter keeps both honest.
          {
            get: (key: string) => userStore.load(key),
            set: (key: string, state: CoreState) => userStore.save(key, state),
          },
        );
        if (res.setCookie) setCookies.push(res.setCookie);
        const headers: Record<string, string> = {};
        if (setCookies.length) headers["set-cookie"] = setCookies.join(", ");
        return jsonResponse(res.body, res.status, headers);
      }

      // ---- who is asking, and whose plan is it ----
      const viewer = accountStore
        ? await resolveAuthViewer({ cookies, authSecret, accountStore })
        : { authenticated: false, userId: null, identifierMasked: null, displayName: null };

      const storeKey = viewer.userId
        ? `user:${viewer.userId}`
        : query.scenario
          ? `${sid}::sc::${query.scenario}`
          : sid;

      const res = await handleCoreHttp(
        { method, path: url.pathname, query, body, studentKey: storeKey, viewer },
        viewer.userId ? userStore : guestStore,
      );

      const headers: Record<string, string> = {};
      if (setCookies.length) headers["set-cookie"] = setCookies.join(", ");
      const bodyOut =
        res.body && typeof res.body === "object" && !Array.isArray(res.body)
          ? { ...(res.body as Record<string, unknown>), viewer }
          : res.body;
      return jsonResponse(bodyOut, res.status, headers);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("SIE Worker running", { status: 200 });
  },
};

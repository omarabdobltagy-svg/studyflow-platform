import { handleCoreHttp, type CoreStateStore } from "../core/http";
import type { CoreState } from "../core/types";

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
}

const COOKIE_NAME = "sie_sid";
const isolateCache = new Map<string, CoreState>();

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

function createWorkerStore(env: WorkerEnv): CoreStateStore {
  return {
    async load(studentKey: string): Promise<CoreState | null> {
      if (env.PREVIEW_KV) {
        try {
          const raw = await env.PREVIEW_KV.get(`sie:v2:${studentKey}`);
          if (raw) {
            const parsed = JSON.parse(raw) as CoreState;
            isolateCache.set(studentKey, parsed);
            return structuredClone(parsed);
          }
        } catch {
          /* fall through to isolate cache */
        }
      }
      if (isolateCache.has(studentKey)) {
        return structuredClone(isolateCache.get(studentKey)!);
      }
      return null;
    },
    async save(studentKey: string, state: CoreState): Promise<void> {
      isolateCache.set(studentKey, structuredClone(state));
      if (env.PREVIEW_KV) {
        try {
          // Persisted without forced 7-day eviction
          await env.PREVIEW_KV.put(`sie:v2:${studentKey}`, JSON.stringify(state));
        } catch {
          /* ignore transient KV error */
        }
      }
    },
  };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/__preview_seed.json") {
      return new Response("Not Found", { status: 404 });
    }

    if (url.pathname === "/api/system/time") {
      return new Response(
        JSON.stringify({
          serverTime: new Date().toISOString(),
          serverTimeMs: Date.now(),
          timeZone: "Africa/Cairo",
        }),
        {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
          },
        },
      );
    }

    if (url.pathname.startsWith("/api/core")) {
      const method = request.method.toUpperCase();
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const origin = request.headers.get("origin");
        if (origin) {
          try {
            if (new URL(origin).origin !== url.origin) {
              return new Response(JSON.stringify({ error: "cross-origin request rejected" }), {
                status: 403,
                headers: { "content-type": "application/json; charset=utf-8" },
              });
            }
          } catch {
            return new Response(JSON.stringify({ error: "invalid origin" }), { status: 403 });
          }
        }
      }

      const cookies = parseCookies(request.headers.get("cookie") || "");
      let sid = cookies[COOKIE_NAME];
      let issuedNew = false;
      if (!sid || !/^[a-zA-Z0-9_-]{8,96}$/.test(sid)) {
        sid = makeUuid();
        issuedNew = true;
      }

      const query: Record<string, string | undefined> = {};
      for (const [k, v] of url.searchParams.entries()) {
        query[k] = v;
      }
      const storeKey = query.scenario ? `${sid}::sc::${query.scenario}` : sid;

      let body: unknown = undefined;
      if (method !== "GET" && method !== "HEAD") {
        try {
          body = await request.json();
        } catch {
          body = {};
        }
      }

      const res = await handleCoreHttp(
        {
          method,
          path: url.pathname,
          query,
          body,
          studentKey: storeKey,
        },
        createWorkerStore(env),
      );

      const headers = new Headers({
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      if (issuedNew) {
        const isHttps = url.protocol === "https:";
        headers.append(
          "set-cookie",
          `${COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Lax; ${isHttps ? "Secure; " : ""}Max-Age=31536000`,
        );
      }
      return new Response(JSON.stringify(res.body), {
        status: res.status,
        headers,
      });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("SIE Worker running", { status: 200 });
  },
};

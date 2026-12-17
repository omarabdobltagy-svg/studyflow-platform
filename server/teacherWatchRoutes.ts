/**
 * HTTP surface for teacher watch: the public channel feeds (YouTube RSS) and
 * the WhatsApp linking flow. Both sit outside the plan store on purpose —
 * reading a public feed never touches the student's plan, and a broken feed
 * must not be able to fail a bootstrap.
 */
import crypto from "node:crypto";
import express, { type Express, type Request, type Response } from "express";
import { buildTeacherWatchPayload } from "./teacher-watch";
import {
  describeLinkFreshness,
  getSession,
  pollWhatsAppLink,
  readWhatsAppChannelUpdates,
  resolveProvider,
  selectWhatsAppChannels,
  startWhatsAppLink,
  unlinkWhatsApp,
  PROVIDER_UNAVAILABLE_REASON,
} from "./whatsapp-link";
import { SIE_SUBJECTS } from "@shared/sie-catalog";

const COOKIE_NAME = "sie_sid";

function readCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0) {
      const key = part.slice(0, eq).trim();
      const value = part.slice(eq + 1).trim();
      try {
        out[key] = decodeURIComponent(value);
      } catch {
        out[key] = value;
      }
    }
  }
  return out;
}

/** Same identity the plan uses, so the watch screen and the plan see one student. */
function studentKeyFor(req: Request, res: Response): string {
  const cookies = readCookies(req.headers.cookie);
  let sid = cookies[COOKIE_NAME];
  if (!sid || !/^[a-zA-Z0-9_-]{8,96}$/.test(sid)) {
    sid = crypto.randomUUID();
    const forwardedProto = req.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    res.cookie(COOKIE_NAME, sid, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: req.secure || forwardedProto === "https",
      maxAge: 365 * 24 * 60 * 60 * 1000,
    });
  }
  return sid;
}

function parseTeacherIds(value: unknown): string[] {
  const raw = typeof value === "string" ? value : Array.isArray(value) ? value.join(",") : "";
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => /^[A-Z0-9_]{3,64}$/.test(item));
}

function parseProgress(value: unknown): number {
  const parsed = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(1, Math.max(0, parsed));
}

function parseSchoolTerm(value: unknown): 1 | 2 | null {
  return value === "2" || value === 2 ? 2 : value === "1" || value === 1 ? 1 : null;
}

function subjectNames(): Record<string, string> {
  return Object.fromEntries(SIE_SUBJECTS.map((subject) => [subject.subjectId, subject.nameAr]));
}

export function registerTeacherWatchRoutes(app: Express): void {
  const json = express.json({ limit: "64kb" });

  app.get("/api/teachers/watch", async (req: Request, res: Response) => {
    const teacherIds = parseTeacherIds(req.query.teacherIds);
    if (!teacherIds.length) {
      return res.status(400).json({ error: "لازم تحدد مدرس واحد على الأقل" });
    }
    try {
      const payload = await buildTeacherWatchPayload({
        teacherIds,
        subjectNames: subjectNames(),
        progress: {
          termOneProgress: parseProgress(req.query.termOneProgress),
          schoolTerm: parseSchoolTerm(req.query.schoolTerm),
        },
        force: req.query.refresh === "1",
      });
      res.setHeader("Cache-Control", "no-store");
      return res.json(payload);
    } catch (error) {
      return res.status(502).json({
        error: error instanceof Error ? error.message : "مش قادر أقرا قنوات المدرسين دلوقتي",
      });
    }
  });

  app.get("/api/whatsapp/link", (req: Request, res: Response) => {
    const studentKey = studentKeyFor(req, res);
    const session = getSession(studentKey);
    const provider = resolveProvider();
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      ...session,
      providerAvailable: provider.available(),
      freshness: describeLinkFreshness(session),
      limits: {
        readsSelectedChannelsOnly: true,
        personalChats: false,
        unavailableReason: provider.available() ? null : PROVIDER_UNAVAILABLE_REASON,
      },
    });
  });

  app.post("/api/whatsapp/link/start", json, async (req: Request, res: Response) => {
    const studentKey = studentKeyFor(req, res);
    try {
      const result = await startWhatsAppLink(studentKey, resolveProvider());
      res.setHeader("Cache-Control", "no-store");
      return res.json({ ...result.session, providerAvailable: result.providerAvailable });
    } catch (error) {
      return res.status(502).json({ error: error instanceof Error ? error.message : "مش قادر أبدأ الربط" });
    }
  });

  app.get("/api/whatsapp/link/status", async (req: Request, res: Response) => {
    const studentKey = studentKeyFor(req, res);
    try {
      const result = await pollWhatsAppLink(studentKey, resolveProvider());
      res.setHeader("Cache-Control", "no-store");
      return res.json({
        ...result.session,
        providerAvailable: result.providerAvailable,
        freshness: describeLinkFreshness(result.session),
      });
    } catch (error) {
      return res.status(502).json({ error: error instanceof Error ? error.message : "مش قادر أتابع حالة الربط" });
    }
  });

  app.post("/api/whatsapp/link/channels", json, (req: Request, res: Response) => {
    const studentKey = studentKeyFor(req, res);
    const ids = Array.isArray(req.body?.channelIds)
      ? (req.body.channelIds as unknown[]).filter((id): id is string => typeof id === "string")
      : [];
    try {
      const session = selectWhatsAppChannels(studentKey, ids);
      res.setHeader("Cache-Control", "no-store");
      return res.json(session);
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : "مش قادر أحفظ القنوات" });
    }
  });

  app.post("/api/whatsapp/link/unlink", json, async (req: Request, res: Response) => {
    const studentKey = studentKeyFor(req, res);
    const session = await unlinkWhatsApp(studentKey, resolveProvider());
    res.setHeader("Cache-Control", "no-store");
    return res.json(session);
  });

  app.get("/api/whatsapp/link/messages", async (req: Request, res: Response) => {
    const studentKey = studentKeyFor(req, res);
    try {
      const messages = await readWhatsAppChannelUpdates(studentKey, resolveProvider());
      res.setHeader("Cache-Control", "no-store");
      return res.json({ messages, count: messages.length });
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : "مش قادر أقرا القنوات" });
    }
  });
}

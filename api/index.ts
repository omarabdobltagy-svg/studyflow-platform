import type { Request, Response } from "express";
import { createStudyFlowApplication } from "../dist/index.js";

let applicationPromise: ReturnType<typeof createStudyFlowApplication> | undefined;

export const config = {
  api: { bodyParser: false },
};

export default async function handler(req: Request, res: Response) {
  applicationPromise ??= createStudyFlowApplication({ backgroundServices: false, serveClient: false });
  const { app } = await applicationPromise;

  // Vercel rewrites every dynamic route through this function. Restore the
  // original URL so Express and tRPC see the same paths as a regular server.
  const currentUrl = new URL(req.url || "/", "https://studyflow.invalid");
  const rewrittenPath = currentUrl.searchParams.get("__path");
  if (rewrittenPath) {
    currentUrl.searchParams.delete("__path");
    req.url = rewrittenPath + (currentUrl.search ? currentUrl.search : "");
  }

  return app(req, res);
}

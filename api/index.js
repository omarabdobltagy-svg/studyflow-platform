import { createStudyFlowApplication } from "../dist/_core/index.js";

let applicationPromise;

export const config = {
  api: { bodyParser: false },
};

export default async function handler(req, res) {
  applicationPromise ??= createStudyFlowApplication({
    backgroundServices: false,
    serveClient: false,
  });
  const { app } = await applicationPromise;

  // Restore the original API route after Vercel's internal rewrite.
  const currentUrl = new URL(req.url || "/", "https://studyflow.invalid");
  const rewrittenPath = currentUrl.searchParams.get("__path");
  if (rewrittenPath) {
    currentUrl.searchParams.delete("__path");
    req.url = rewrittenPath + (currentUrl.search ? currentUrl.search : "");
  }

  return app(req, res);
}

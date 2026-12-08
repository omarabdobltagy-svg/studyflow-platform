import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire("/home/antigravity/studyflow-work/package.json");
const superjson = require("superjson");

const baseUrl = process.env.SNAPSHOT_BASE_URL || "http://127.0.0.1:3000";
const outFile = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/78ccf18d-2d1a-4745-9b02-602e4a42f587/scratch/edge-worker/seed-snapshot.json";

async function trpcPost(proc, input, cookieHeader = "") {
  const body = JSON.stringify({ "0": superjson.serialize(input) });
  const res = await fetch(`${baseUrl}/api/trpc/${proc}?batch=1`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookieHeader ? { cookie: cookieHeader } : {}),
    },
    body,
  });
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const json = await res.json();
  const item = Array.isArray(json) ? json[0] : json;
  if (item?.error) {
    throw new Error(`tRPC POST ${proc} failed: ${JSON.stringify(item.error)}`);
  }
  const data = item?.result?.data ? superjson.deserialize(item.result.data) : null;
  return { data, setCookies };
}

async function trpcGet(proc, input, cookieHeader = "") {
  const serialized = superjson.serialize(input);
  const qs = encodeURIComponent(JSON.stringify({ "0": serialized }));
  const res = await fetch(`${baseUrl}/api/trpc/${proc}?batch=1&input=${qs}`, {
    headers: cookieHeader ? { cookie: cookieHeader } : {},
  });
  const json = await res.json();
  const item = Array.isArray(json) ? json[0] : json;
  if (item?.error) {
    console.warn(`WARN tRPC GET ${proc}:`, JSON.stringify(item.error));
    return null;
  }
  return item?.result?.data ? superjson.deserialize(item.result.data) : null;
}

async function main() {
  const timeRes = await fetch(`${baseUrl}/api/system/time`);
  const systemTime = await timeRes.json();

  const login = await trpcPost("auth.login", {
    identifier: "omar.student",
    password: "StudyFlow2026!",
  });
  const cookieHeader = login.setCookies.map(c => c.split(";")[0]).join("; ");
  if (!cookieHeader) throw new Error("No session cookie returned from auth.login");

  const queries = [
    ["auth.me", undefined],
    ["studentProfile.get", undefined],
    ["dashboard.summary", undefined],
    ["dashboard.analytics", undefined],
    ["tasks.list", undefined],
    ["goals.list", undefined],
    ["routines.list", undefined],
    ["calendar.list", undefined],
    ["books.list", undefined],
    ["learning.get", undefined],
    ["learning.activeExternalSession", undefined],
    ["plans.currentDaily", undefined],
    ["plans.list", undefined],
    ["plans.generationProgress", undefined],
    ["ai.inbox", undefined],
    ["ai.threads", undefined],
    ["ai.activity", undefined],
    ["teacherClassFollowups.due", undefined],
    ["teacherDirectory.list", undefined],
    ["teacherDirectory.facts", undefined],
    ["teachers.recommendReviews", {}],
    ["reminders.settings", undefined],
    ["reminders.notifications", undefined],
    ["notes.list", undefined],
    ["progress.list", undefined],
    ["progress.summary", undefined],
  ];

  const snapshot = { systemTime, procedures: {}, bookDetails: {}, aiHistories: {} };
  for (const [proc, input] of queries) {
    try {
      const val = await trpcGet(proc, input, cookieHeader);
      snapshot.procedures[proc] = superjson.serialize(val);
    } catch (err) {
      console.warn(`Failed ${proc}:`, err.message);
    }
  }

  const books = snapshot.procedures["books.list"] ? superjson.deserialize(snapshot.procedures["books.list"]) : [];
  if (Array.isArray(books)) {
    for (const b of books) {
      if (b?.id != null) {
        const detail = await trpcGet("books.detail", { id: b.id }, cookieHeader);
        if (detail) snapshot.bookDetails[String(b.id)] = superjson.serialize(detail);
      }
    }
  }

  const threads = snapshot.procedures["ai.threads"] ? superjson.deserialize(snapshot.procedures["ai.threads"]) : [];
  if (Array.isArray(threads)) {
    for (const t of threads) {
      const tid = t?.id ?? t?.threadId;
      if (tid != null) {
        const hist = await trpcGet("ai.history", { threadId: tid }, cookieHeader);
        if (hist) snapshot.aiHistories[String(tid)] = superjson.serialize(hist);
      }
    }
  }
  const defaultHist = await trpcGet("ai.history", undefined, cookieHeader);
  if (defaultHist) snapshot.aiHistories["default"] = superjson.serialize(defaultHist);

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2));
  console.log("Saved snapshot with procedures:", Object.keys(snapshot.procedures).length);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

const PREVIEW_ENVIRONMENT_ID = "2fea5baf-81f2-4e2b-ac78-9345c5a7573f";
const PREVIEW_APP_SERVICE_ID = "1291d543-287c-4518-b805-c181ebe1c19a";
const PREVIEW_DATABASE_HOST = "studyflow-preview-mysql.railway.internal";

if (process.env.RAILWAY_ENVIRONMENT_ID !== PREVIEW_ENVIRONMENT_ID) {
  throw new Error("[preview-binlog-cleanup] Refusing to run outside the dedicated Preview environment.");
}
if (process.env.RAILWAY_SERVICE_ID !== PREVIEW_APP_SERVICE_ID) {
  throw new Error("[preview-binlog-cleanup] Refusing to run outside StudyFlow Preview 360.");
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).hostname !== PREVIEW_DATABASE_HOST) {
  throw new Error("[preview-binlog-cleanup] Preview database target could not be verified.");
}

// The privileged, one-time Preview cleanup has already run separately.
// The application DB user intentionally has no REPLICATION CLIENT / BINLOG_ADMIN privileges.
// Do not attempt to purge binary logs from the student application process.
console.log("[preview-binlog-cleanup] Privileged Preview cleanup already completed; application data left untouched.");

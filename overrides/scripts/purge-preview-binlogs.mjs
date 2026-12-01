import mysql from "mysql2/promise";

const PREVIEW_ENVIRONMENT_ID = "2fea5baf-81f2-4e2b-ac78-9345c5a7573f";
const PREVIEW_APP_SERVICE_ID = "1291d543-287c-4518-b805-c181ebe1c19a";
const EXPECTED_DB_HOST = "studyflow-preview-mysql.railway.internal";

function stop(message) {
  throw new Error("[preview-binlog-cleanup] " + message);
}

if (process.env.RAILWAY_ENVIRONMENT_ID !== PREVIEW_ENVIRONMENT_ID) {
  stop("Refusing to run outside the dedicated Preview environment.");
}
if (process.env.RAILWAY_SERVICE_ID !== PREVIEW_APP_SERVICE_ID) {
  stop("Refusing to run outside StudyFlow Preview 360.");
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) stop("DATABASE_URL is missing.");

const parsed = new URL(databaseUrl);
if (parsed.hostname !== EXPECTED_DB_HOST) {
  stop("DATABASE_URL does not point to the dedicated Preview database host.");
}

const connection = await mysql.createConnection({
  uri: databaseUrl,
  connectTimeout: 10000,
  multipleStatements: false,
});

try {
  await connection.query("SET SESSION lock_wait_timeout = 8, innodb_lock_wait_timeout = 8");

  const [versionRows] = await connection.query("SELECT VERSION() AS version");
  const [settingsRows] = await connection.query(
    "SHOW GLOBAL VARIABLES WHERE Variable_name IN ('log_bin','binlog_expire_logs_seconds','tmpdir','temptable_max_ram','tmp_table_size','max_heap_table_size')"
  );
  const settings = Object.fromEntries(settingsRows.map(row => [row.Variable_name, row.Value]));

  if (String(settings.log_bin).toUpperCase() !== "ON") {
    console.log("[preview-binlog-cleanup] Binary logging is already disabled; skipping purge.");
  } else {
    const [replicaStatus] = await connection.query("SHOW REPLICA STATUS");
    const [connectedReplicas] = await connection.query("SHOW REPLICAS");
    if (replicaStatus.length > 0 || connectedReplicas.length > 0) {
      stop("A replication consumer is attached; preserving all binary-log history.");
    }

    const [before] = await connection.query("SHOW BINARY LOGS");
    const [statusRows] = await connection.query("SHOW BINARY LOG STATUS");
    const activeFile = statusRows[0]?.File;

    if (!activeFile || !/^binlog\.\d{6}$/.test(activeFile)) {
      stop("Could not verify the current active binary-log filename.");
    }

    const activeIndex = before.findIndex(row => row.Log_name === activeFile);
    if (activeIndex < 0 || activeIndex !== before.length - 1) {
      stop("The active log is not the final listed log; refusing to purge.");
    }

    const closedLogs = before.slice(0, activeIndex);
    const totalBeforeMB = before.reduce((sum, row) => sum + Number(row.File_size || 0), 0) / 1048576;
    const closedMB = closedLogs.reduce((sum, row) => sum + Number(row.File_size || 0), 0) / 1048576;

    console.log("[preview-binlog-cleanup] MySQL " + versionRows[0].version);
    console.log("[preview-binlog-cleanup] settings=" + JSON.stringify(settings));
    console.log("[preview-binlog-cleanup] logs-before=" + JSON.stringify(before.map(row => ({
      name: row.Log_name,
      sizeMB: Number(row.File_size || 0) / 1048576,
    }))));
    console.log("[preview-binlog-cleanup] replicaStatusRows=0 connectedReplicas=0");

    if (closedLogs.length > 0) {
      await connection.query("PURGE BINARY LOGS TO '" + activeFile + "'");
    }

    const [after] = await connection.query("SHOW BINARY LOGS");
    if (after.length !== 1 || after[0].Log_name !== activeFile) {
      stop("Post-purge verification failed; expected only the active log to remain.");
    }

    console.log("[preview-binlog-cleanup] removedClosedLogs=" + closedLogs.length);
    console.log("[preview-binlog-cleanup] estimatedReclaimedMB=" + closedMB.toFixed(2));
    console.log("[preview-binlog-cleanup] totalBinlogMBBefore=" + totalBeforeMB.toFixed(2));
    console.log("[preview-binlog-cleanup] retainedActiveLog=" + activeFile);
  }
} finally {
  await connection.end();
}

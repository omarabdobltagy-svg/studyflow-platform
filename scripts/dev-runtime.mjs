import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { seedDevStudent } from "./seed-dev-student.mjs";

const args = new Set(process.argv.slice(2));
const databaseUrl = process.env.DATABASE_URL || "mysql://root:test-password@127.0.0.1:3306/studyflow_dev";

async function checkDatabase() {
  const conn = await mysql.createConnection(databaseUrl);
  try {
    const [tables] = await conn.query("SHOW TABLES");
    const [migrations] = await conn
      .query("SELECT id, appliedAt FROM `studyflow_migrations` ORDER BY appliedAt DESC")
      .catch(() => [[]]);
    const [users] = await conn.query("SELECT COUNT(*) AS count FROM `users`").catch(() => [[{ count: 0 }]]);
    return {
      ok: true,
      classification: "TEMPORARY DEVELOPMENT ONLY",
      tableCount: Array.isArray(tables) ? tables.length : 0,
      migrations: Array.isArray(migrations) ? migrations.map(row => row.id) : [],
      userCount: Number(users?.[0]?.count ?? 0),
    };
  } finally {
    await conn.end();
  }
}

async function main() {
  const shouldMigrate = args.has("--migrate") || args.size === 0;
  const shouldSeed = args.has("--seed") || args.size === 0;
  const shouldCheck = args.has("--check") || args.size === 0;

  if (shouldMigrate) {
    const migrateScript = path.resolve(process.cwd(), "scripts/migrate-local-auth.mjs");
    if (!existsSync(migrateScript)) {
      throw new Error(`Expected migration script at ${migrateScript}`);
    }
    execFileSync(process.execPath, [migrateScript], {
      stdio: "inherit",
      env: { ...process.env, DATABASE_URL: databaseUrl },
    });
  }

  if (shouldSeed) {
    await seedDevStudent();
  }

  if (shouldCheck) {
    const status = await checkDatabase();
    console.log(JSON.stringify(status, null, 2));
  }
}

main().catch(error => {
  console.error("[dev-runtime] Failed:", error);
  process.exit(1);
});

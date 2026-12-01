import "dotenv/config";
import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required for the selectionJson capacity migration.");
}

const connection = await mysql.createConnection(databaseUrl);
try {
  await connection.query("SET SESSION lock_wait_timeout = 8, innodb_lock_wait_timeout = 8");
  const [tables] = await connection.query(
    "SHOW TABLES LIKE 'studentProfiles'"
  );
  if (!Array.isArray(tables) || tables.length !== 1) {
    throw new Error("studentProfiles table was not found; refusing to guess the schema.");
  }

  const [columns] = await connection.query(
    "SHOW COLUMNS FROM `studentProfiles` WHERE Field = ?",
    ["selectionJson"],
  );
  if (!Array.isArray(columns) || columns.length === 0) {
    await connection.query(
      "ALTER TABLE `studentProfiles` ADD COLUMN `selectionJson` LONGTEXT NULL"
    );
  } else {
    const currentType = String(columns[0].Type ?? "").toLowerCase();
    if (currentType !== "longtext") {
      await connection.query(
        "ALTER TABLE `studentProfiles` MODIFY COLUMN `selectionJson` LONGTEXT NULL"
      );
    }
  }

  const [verified] = await connection.query(
    "SHOW COLUMNS FROM `studentProfiles` WHERE Field = ?",
    ["selectionJson"],
  );
  const finalType = String(verified?.[0]?.Type ?? "").toLowerCase();
  if (finalType !== "longtext") {
    throw new Error("selectionJson capacity verification failed.");
  }

  process.stdout.write("StudyFlow selectionJson capacity is ready (" + finalType + ").\n");
} finally {
  await connection.end();
}

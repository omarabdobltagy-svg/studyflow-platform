import "dotenv/config";
import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required for the selectionJson capacity migration.");
}

const connection = await mysql.createConnection(databaseUrl);
try {
  const [columns] = await connection.query(
    "SHOW COLUMNS FROM `studentProfiles` LIKE 'selectionJson'"
  );
  if (!Array.isArray(columns) || columns.length !== 1) {
    throw new Error("studentProfiles.selectionJson was not found; refusing to guess the schema.");
  }

  const currentType = String(columns[0].Type ?? "").toLowerCase();
  if (currentType !== "mediumtext" && currentType !== "longtext") {
    await connection.query(
      "ALTER TABLE `studentProfiles` MODIFY COLUMN `selectionJson` MEDIUMTEXT NULL"
    );
  }

  const [verified] = await connection.query(
    "SHOW COLUMNS FROM `studentProfiles` LIKE 'selectionJson'"
  );
  const finalType = String(verified?.[0]?.Type ?? "").toLowerCase();
  if (finalType !== "mediumtext" && finalType !== "longtext") {
    throw new Error("selectionJson capacity verification failed.");
  }

  process.stdout.write("StudyFlow selectionJson capacity is ready (" + finalType + ").\n");
} finally {
  await connection.end();
}

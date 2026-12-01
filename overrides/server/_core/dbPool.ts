import mysql from "mysql2";
import type { Pool, PoolOptions } from "mysql2";

/**
 * A bounded MySQL pool for the web process.
 *
 * The session lock limits are important here: a DDL statement waiting on a
 * metadata lock must not pin every authenticated request for hours.
 */
export function createBoundedPool(databaseUrl: string): Pool {
  const url = new URL(databaseUrl);
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  const options: PoolOptions = {
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ...(database ? { database } : {}),
    waitForConnections: true,
    connectionLimit: 8,
    maxIdle: 4,
    idleTimeout: 60_000,
    queueLimit: 24,
    connectTimeout: 8_000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  };

  const ssl = url.searchParams.get("ssl");
  if (ssl && ssl !== "false") {
    if (ssl === "true" || ssl === "required") {
      options.ssl = {};
    } else {
      try {
        options.ssl = JSON.parse(ssl) as PoolOptions["ssl"];
      } catch {
        // Do not reinterpret unrecognized SSL parameters as a different mode.
        throw new Error("DATABASE_URL contains an unsupported MySQL SSL parameter.");
      }
    }
  }

  const pool = mysql.createPool(options);
  pool.on("connection", connection => {
    connection.query(
      "SET SESSION lock_wait_timeout = 8, innodb_lock_wait_timeout = 8",
      error => {
        if (error) {
          console.error("[Database] Failed to apply bounded session lock timeouts:", error);
        }
      },
    );
  });
  pool.on("error", error => {
    console.error("[Database] MySQL pool error:", error);
  });

  return pool;
}

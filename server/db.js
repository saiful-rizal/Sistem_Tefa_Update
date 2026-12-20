import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DB_CONFIG = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "tefabakery",
};

let pool;

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      ...DB_CONFIG,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      decimalNumbers: true,
    });
  }
  return pool;
}

export async function ensureDatabaseAndSchema() {
  const safeDbName = DB_CONFIG.database.replace(/[^a-zA-Z0-9_]/g, "");
  const conn = await mysql.createConnection({
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password,
    multipleStatements: true,
  });

  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${safeDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await conn.changeUser({ database: safeDbName });

    const schemaSql = await fs.readFile(path.join(__dirname, "schema.sql"), "utf8");
    const statements = schemaSql
      .replace(/CREATE DATABASE[\s\S]*?;/i, "")
      .replace(/USE\s+[^;]+;/i, "")
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const stmt of statements) {
      await conn.query(stmt);
    }

    const [emailColumns] = await conn.query("SHOW COLUMNS FROM pengguna LIKE 'email'");
    if (emailColumns.length === 0) {
      await conn.query("ALTER TABLE pengguna ADD COLUMN email VARCHAR(191) NULL AFTER username");
    }
    const [emailIndexes] = await conn.query(
      "SHOW INDEX FROM pengguna WHERE Column_name = 'email' AND Non_unique = 0"
    );
    if (emailIndexes.length === 0) {
      await conn.query("CREATE UNIQUE INDEX uq_pengguna_email ON pengguna (email)");
    }
  } finally {
    await conn.end();
  }
}

export async function withTransaction(fn) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export function parseJson(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

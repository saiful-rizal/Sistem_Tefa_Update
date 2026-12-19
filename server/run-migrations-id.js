import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { DB_CONFIG } from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function splitStatements(sql) {
  const clean = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

  const stmts = [];
  let buf = "";
  let inBegin = 0;
  const lines = clean.split("\n");

  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    buf += line + "\n";

    if (/^BEGIN\b/i.test(t) || /\bBEGIN\b\s*$/i.test(t)) {
      inBegin += 1;
    }
    if (/^END\s*;/i.test(t) && inBegin > 0) {
      inBegin -= 1;
      if (inBegin === 0) {
        stmts.push(buf.trim().replace(/;+\s*$/, ""));
        buf = "";
      }
      continue;
    }
    if (inBegin === 0 && t.endsWith(";")) {
      stmts.push(buf.trim().replace(/;+\s*$/, ""));
      buf = "";
    }
  }
  if (buf.trim()) stmts.push(buf.trim().replace(/;+\s*$/, ""));
  return stmts;
}

const conn = await mysql.createConnection({
  host: DB_CONFIG.host,
  port: DB_CONFIG.port,
  user: DB_CONFIG.user,
  password: DB_CONFIG.password,
  database: DB_CONFIG.database,
  multipleStatements: true,
});

try {
  const sql = await fs.readFile(path.join(__dirname, "migrations_id.sql"), "utf8");
  const stmts = splitStatements(sql);
  for (const stmt of stmts) {
    await conn.query(stmt);
  }

  // Test calling sp_catat_peringatan_stok once so rekap_peringatan_stok has an initial snapshot
  await conn.query("CALL sp_catat_peringatan_stok()");

  const [views] = await conn.query("SHOW FULL TABLES WHERE Table_type = 'VIEW'");
  const [triggers] = await conn.query("SHOW TRIGGERS");
  const [procs] = await conn.query("SHOW PROCEDURE STATUS WHERE Db = ?", [DB_CONFIG.database]);
  const [events] = await conn.query("SHOW EVENTS WHERE Db = ?", [DB_CONFIG.database]);

  console.log("VIEWS:", views.map((v) => Object.values(v)[0]));
  console.log("TRIGGERS:", triggers.map((t) => `${t.Trigger} (${t.Timing} ${t.Event} ON ${t.Table})`));
  console.log("PROCEDURES:", procs.map((p) => p.Name));
  console.log("EVENTS:", events.map((e) => e.Name));

  const [[summary]] = await conn.query("CALL sp_ringkasan_dashboard()");
  console.log("RINGKASAN DASHBOARD:", summary);
} finally {
  await conn.end();
}

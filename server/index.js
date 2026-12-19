import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import { DB_CONFIG, ensureDatabaseAndSchema, getPool } from "./db.js";
import { fetchBootstrapState } from "./queries.js";
import authRoutes from "./routes/auth.js";
import inventoryRoutes from "./routes/inventory.js";
import masterRoutes from "./routes/master.js";
import productionRoutes from "./routes/production.js";
import salesRoutes from "./routes/sales.js";
import { seedDatabase } from "./seed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);

let initPromise = null;
let dbReady = false;

async function ensureReady() {
  if (dbReady) return;
  if (!initPromise) {
    initPromise = (async () => {
      await ensureDatabaseAndSchema();
      await seedDatabase({ forceReset: false });
      dbReady = true;
    })().catch((err) => {
      initPromise = null;
      dbReady = false;
      throw err;
    });
  }
  await initPromise;
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", async (_req, res) => {
  try {
    await ensureReady();
    await getPool().query("SELECT 1");
    res.json({
      ok: true,
      database: "mysql",
      host: DB_CONFIG.host,
      port: DB_CONFIG.port,
      name: DB_CONFIG.database,
    });
  } catch (err) {
    res.status(503).json({ ok: false, database: "mysql", error: err.message });
  }
});

app.use("/api", async (_req, _res, next) => {
  await ensureReady();
  next();
});

app.get("/api/bootstrap", async (_req, res) => {
  res.json(await fetchBootstrapState());
});

app.post("/api/reset", async (_req, res) => {
  await seedDatabase({ forceReset: true });
  res.json(await fetchBootstrapState());
});

app.use("/api", authRoutes);
app.use("/api", masterRoutes);
app.use("/api", inventoryRoutes);
app.use("/api", productionRoutes);
app.use("/api", salesRoutes);

const distDir = path.resolve(__dirname, "../dist");
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
}

app.use((err, _req, res, _next) => {
  console.error("[API ERROR]", err);
  res.status(500).json({ error: err.message || "Terjadi kesalahan pada server." });
});

app.listen(PORT, async () => {
  console.log(`Backend REST API berjalan di http://localhost:${PORT}`);
  try {
    await ensureReady();
    console.log(`Terhubung ke MySQL (${DB_CONFIG.host}:${DB_CONFIG.port}/${DB_CONFIG.database}).`);
  } catch (err) {
    console.warn(`[PERINGATAN] MySQL belum siap di ${DB_CONFIG.host}:${DB_CONFIG.port}: ${err.message}`);
  }
});

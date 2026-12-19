import { Router } from "express";
import { getPool, parseJson, withTransaction } from "../db.js";
import { ALLOWED_SETTING_KEYS, insertStockLogs, upsertSetting } from "../helpers.js";

const router = Router();

router.put("/settings/:key", async (req, res) => {
  const { key } = req.params;
  if (!ALLOWED_SETTING_KEYS.has(key)) {
    return res.status(400).json({ error: "Setting key tidak valid." });
  }
  await upsertSetting(getPool(), key, req.body?.value ?? null);
  res.json({ ok: true, key });
});

router.post("/products", async (req, res) => {
  const p = req.body || {};
  if (!p.id || !p.name) return res.status(400).json({ error: "Data produk tidak lengkap." });

  await getPool().query(
    `INSERT INTO products
     (id, name, price, hpp, margin, oven, mixer, sdm, dmin, dmax, shelf_days, berat_adonan, bom_json, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      p.id,
      p.name,
      Number(p.price) || 0,
      Number(p.hpp) || 0,
      Number(p.margin ?? (Number(p.price) || 0) - (Number(p.hpp) || 0)),
      Number(p.oven) || 0,
      Number(p.mixer) || 0,
      Number(p.sdm) || 0,
      Number(p.dmin) || 0,
      Number(p.dmax) || 0,
      Number(p.shelfDays) || 1,
      Number(p.beratAdonan) || 50,
      JSON.stringify(p.bom || {}),
      Number(p.sortOrder) || 99,
    ]
  );
  res.status(201).json({ ok: true, product: p });
});

router.patch("/products/:id", async (req, res) => {
  const { id } = req.params;
  const patch = req.body || {};
  const [rows] = await getPool().query("SELECT * FROM products WHERE id = ? LIMIT 1", [id]);
  if (!rows.length) return res.status(404).json({ error: "Produk tidak ditemukan." });

  const cur = rows[0];
  const price = patch.price !== undefined ? Number(patch.price) : Number(cur.price);
  const hpp = patch.hpp !== undefined ? Number(patch.hpp) : Number(cur.hpp);
  const margin = patch.margin !== undefined ? Number(patch.margin) : price - hpp;
  const bom = patch.bom !== undefined ? patch.bom : parseJson(cur.bom_json, {});

  await getPool().query(
    `UPDATE products
     SET name = ?, price = ?, hpp = ?, margin = ?, oven = ?, mixer = ?, sdm = ?,
         dmin = ?, dmax = ?, shelf_days = ?, berat_adonan = ?, bom_json = ?
     WHERE id = ?`,
    [
      patch.name ?? cur.name,
      price,
      hpp,
      margin,
      patch.oven !== undefined ? Number(patch.oven) : Number(cur.oven),
      patch.mixer !== undefined ? Number(patch.mixer) : Number(cur.mixer),
      patch.sdm !== undefined ? Number(patch.sdm) : Number(cur.sdm),
      patch.dmin !== undefined ? Number(patch.dmin) : Number(cur.dmin),
      patch.dmax !== undefined ? Number(patch.dmax) : Number(cur.dmax),
      patch.shelfDays !== undefined ? Number(patch.shelfDays) : Number(cur.shelf_days),
      patch.beratAdonan !== undefined ? Number(patch.beratAdonan) : Number(cur.berat_adonan),
      JSON.stringify(bom),
      id,
    ]
  );
  res.json({ ok: true });
});

router.post("/materials", async (req, res) => {
  const { material, initialLog } = req.body || {};
  if (!material?.id || !material?.name) {
    return res.status(400).json({ error: "Data bahan tidak lengkap." });
  }

  await withTransaction(async (conn) => {
    await conn.query(
      `INSERT INTO materials (id, name, unit, category, stock, price, min_stock, shelf_days, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        material.id,
        material.name,
        material.unit || "kg",
        material.category || "utama",
        Number(material.stock) || 0,
        Number(material.price) || 0,
        Number(material.minStock) || 0,
        Number(material.shelfDays) || 90,
        99,
      ]
    );
    if (initialLog) await insertStockLogs(conn, [initialLog], { reverse: false });
  });
  res.status(201).json({ ok: true });
});

router.patch("/materials/:id", async (req, res) => {
  const { id } = req.params;
  const patch = req.body || {};
  const [rows] = await getPool().query("SELECT * FROM materials WHERE id = ? LIMIT 1", [id]);
  if (!rows.length) return res.status(404).json({ error: "Bahan tidak ditemukan." });

  const cur = rows[0];
  await getPool().query(
    `UPDATE materials
     SET name = ?, unit = ?, category = ?, stock = ?, price = ?, min_stock = ?, shelf_days = ?
     WHERE id = ?`,
    [
      patch.name ?? cur.name,
      patch.unit ?? cur.unit,
      patch.category ?? cur.category,
      patch.stock !== undefined ? Number(patch.stock) : Number(cur.stock),
      patch.price !== undefined ? Number(patch.price) : Number(cur.price),
      patch.minStock !== undefined ? Number(patch.minStock) : Number(cur.min_stock),
      patch.shelfDays !== undefined ? Number(patch.shelfDays) : Number(cur.shelf_days),
      id,
    ]
  );
  res.json({ ok: true });
});

router.delete("/materials/:id", async (req, res) => {
  const { id } = req.params;
  await withTransaction(async (conn) => {
    await conn.query("DELETE FROM materials WHERE id = ?", [id]);
    const [products] = await conn.query("SELECT id, bom_json FROM products");
    for (const p of products) {
      const bom = parseJson(p.bom_json, {});
      if (Object.prototype.hasOwnProperty.call(bom, id)) {
        delete bom[id];
        await conn.query("UPDATE products SET bom_json = ? WHERE id = ?", [JSON.stringify(bom), p.id]);
      }
    }
  });
  res.json({ ok: true });
});

export default router;

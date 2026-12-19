import mysql from "mysql2/promise";
import { DB_CONFIG } from "./db.js";

const RELATIONS = [
  {
    name: "fk_riwayat_stok_bahan_baku",
    table: "riwayat_stok_bahan",
    column: "material_id",
    refTable: "bahan_baku",
    refColumn: "id",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  },
  {
    name: "fk_pengajuan_bahan_baku",
    table: "pengajuan_bahan",
    column: "material_id",
    refTable: "bahan_baku",
    refColumn: "id",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  },
  {
    name: "fk_pesanan_produk",
    table: "pesanan_pelanggan",
    column: "product_id",
    refTable: "produk",
    refColumn: "id",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  },
  {
    name: "fk_batch_produk",
    table: "batch_produk_jadi",
    column: "product_id",
    refTable: "produk",
    refColumn: "id",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  },
  {
    name: "fk_penjualan_produk",
    table: "penjualan",
    column: "product_id",
    refTable: "produk",
    refColumn: "id",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  },
  {
    name: "fk_penjualan_transaksi",
    table: "penjualan",
    column: "trx_id",
    refTable: "transaksi_kasir",
    refColumn: "id",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  },
  {
    name: "fk_roti_terbuang_produk",
    table: "roti_terbuang",
    column: "product_id",
    refTable: "produk",
    refColumn: "id",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  },
  {
    name: "fk_proses_produksi_produk",
    table: "proses_produksi",
    column: "product_id",
    refTable: "produk",
    refColumn: "id",
    onDelete: "CASCADE",
    onUpdate: "CASCADE",
  },
];

const conn = await mysql.createConnection({
  host: DB_CONFIG.host,
  port: DB_CONFIG.port,
  user: DB_CONFIG.user,
  password: DB_CONFIG.password,
  database: DB_CONFIG.database,
});

try {
  for (const rel of RELATIONS) {
    const [existing] = await conn.query(
      `SELECT CONSTRAINT_NAME
       FROM information_schema.TABLE_CONSTRAINTS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
      [DB_CONFIG.database, rel.table, rel.name]
    );
    if (existing.length > 0) {
      console.log(`SKIP (sudah ada): ${rel.name}`);
      continue;
    }
    await conn.query(
      `ALTER TABLE \`${rel.table}\`
       ADD CONSTRAINT \`${rel.name}\`
       FOREIGN KEY (\`${rel.column}\`)
       REFERENCES \`${rel.refTable}\` (\`${rel.refColumn}\`)
       ON DELETE ${rel.onDelete}
       ON UPDATE ${rel.onUpdate}`
    );
    console.log(`OK: ${rel.table}.${rel.column} -> ${rel.refTable}.${rel.refColumn} (${rel.name})`);
  }

  const [fks] = await conn.query(
    `SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME, CONSTRAINT_NAME
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL
     ORDER BY TABLE_NAME, COLUMN_NAME`,
    [DB_CONFIG.database]
  );
  console.log(`\nTotal relasi FOREIGN KEY aktif: ${fks.length}`);
  console.table(fks);
} finally {
  await conn.end();
}

import "dotenv/config";
import { seedDatabase } from "../lib/seed.js";

const forceReset = process.argv.includes("--reset");

try {
  const result = await seedDatabase({ forceReset });
  if (result.seeded) {
    console.log(
      forceReset
        ? "Database Supabase berhasil di-reset ke data awal."
        : "Database Supabase berhasil di-seed dengan data awal."
    );
  } else {
    console.log("Database Supabase sudah terisi; gunakan --reset untuk mengembalikan data awal.");
  }
} catch (error) {
  console.error("Gagal seeding Supabase:", error && error.message ? error.message : error);
  process.exitCode = 1;
}

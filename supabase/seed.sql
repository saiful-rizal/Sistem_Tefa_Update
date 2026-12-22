-- Seed awal pengguna aplikasi (password di-hash dengan scrypt format salt:derived)
INSERT INTO public.pengguna (username, email, password_hash, role, name)
VALUES
  ('admin.utama', NULL, 'ddb0313a8763c81e904a01ec17f61ea4:15ac0c409e509b6bde9b969ecb4f85bd5b0283e2868158f34ceaba77144528d0dd1729971b0854d97723d4192824bd434b3094b597bebbe6c333aed9a048d199', 'utama', 'Admin Utama'),
  ('admin.utama.biasa', NULL, '8bdde288e07c88671bb4cef5786696e1:12df4fa395619efc243c2429f179e226e7becff8bd30bb42c720461d2e9700a6b255ffbcebf403004d5133a9fd2f80923769ad189af097d8ecc20547fe6d16a3', 'utama', 'Admin Utama (Biasa)'),
  ('admin.produksi', NULL, '5bed45cffe6fa6746908b5ecab0cb9f3:f5451163a9ff1466757a58b2545c48131f80e5a1f94d6f2294910ca44ad05750aa36e09de05850b822d465980f747f78fc384fdd0807d53abd10229dd2788239', 'produksi', 'Admin Produksi'),
  ('kasir', NULL, 'e165122cfc2009cc07ad814a3a3234c7:30bf14983cc449c5cdea7ce569652d5f63bb30a5e03dff9c26580fe333baf13b0e6eda108f2fd308ea751749c3c5d8db043ceac11be91a4514c3d75ba2658880', 'kasir', 'Kasir')
ON CONFLICT (username) DO NOTHING;

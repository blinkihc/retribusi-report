-- Keep existing settings and sequences unchanged on repeated release checks.
-- An empty logo value selects the built-in asset until the first upload.
INSERT INTO settings (key, value, description)
SELECT defaults.* FROM (VALUES
  ('logo_kabupaten', '', 'Logo Kabupaten untuk PDF'),
  ('nomor_laporan_format', 'LR/{KODE_OPD}/{BULAN}/{TAHUN}/{NOMOR}', 'Format nomor laporan retribusi')
) AS defaults(key, value, description)
WHERE NOT EXISTS (SELECT FROM settings s WHERE s.key = defaults.key)
ON CONFLICT (key) DO NOTHING;

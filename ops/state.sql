SET LOCAL timezone = 'UTC';
SET LOCAL search_path = public;
SELECT 'laporan',count(*),count(distinct nomor_laporan),sum(nominal),count(file_bukti)
FROM laporan_retribusi;
SELECT status,deleted_at IS NULL AS aktif,count(*),sum(nominal)
FROM laporan_retribusi GROUP BY 1,2 ORDER BY 1,2;
SELECT format(
  'SELECT %L, count(*), encode(sha256(convert_to(coalesce(string_agg(h, %L order by h collate "C"), %L), %L)), %L)
   FROM (SELECT encode(sha256(convert_to(to_jsonb(r)::text, %L)), %L) h FROM public.%I r) s',
  tablename, '', '', 'UTF8', 'hex', 'UTF8', 'hex', tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename COLLATE "C"
\gexec
SELECT format('SELECT %L, last_value, is_called FROM public.%I', sequencename, sequencename)
FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename COLLATE "C"
\gexec

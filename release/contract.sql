-- PostgreSQL 16, public only. Compare definitions, independent of object IDs and row order.
WITH rel AS (
  SELECT oid, relname FROM pg_class
  WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r','p','v','m','f')
), facts AS (
  SELECT relname AS name, 'column ' || attname || ' ' || format_type(atttypid,atttypmod)
    || ' ' || attnotnull || ' ' || coalesce(pg_get_expr(adbin,adrelid),'') AS fact
  FROM rel JOIN pg_attribute a ON attrelid=rel.oid
    LEFT JOIN pg_attrdef d ON d.adrelid=rel.oid AND d.adnum=a.attnum
  WHERE a.attnum>0 AND NOT a.attisdropped
  UNION ALL
  SELECT relname, 'constraint ' || pg_get_constraintdef(c.oid) || ' valid=' || convalidated
  FROM rel JOIN pg_constraint c ON conrelid=rel.oid
  UNION ALL
  SELECT '@' || typname, enumsortorder || ' ' || enumlabel
  FROM pg_type t JOIN pg_enum e ON enumtypid=t.oid WHERE typnamespace='public'::regnamespace
)
SELECT name, json_agg(fact ORDER BY fact COLLATE "C") AS facts FROM facts GROUP BY name ORDER BY name COLLATE "C";

-- Additive. No historical plan or deposit is backfilled.
CREATE TABLE target_opd (
  id serial PRIMARY KEY,
  target_id integer NOT NULL REFERENCES target_retribusi(id) ON DELETE CASCADE,
  opd_id integer NOT NULL REFERENCES opd(id),
  nominal numeric(15,2) NOT NULL CHECK (nominal >= 0),
  CONSTRAINT target_opd_unique UNIQUE(target_id, opd_id)
);

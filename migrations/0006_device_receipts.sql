-- Metadata only. Retain across restarts and restores to recognize retries.
CREATE TABLE IF NOT EXISTS device_receipts (
  draft_id varchar(36) PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id),
  report_id integer NOT NULL REFERENCES laporan_retribusi(id),
  fingerprint varchar(64) NOT NULL
);

-- 外部任务只登记，复用 job_runs；不向工作台调度器添加可执行函数。
CREATE TABLE automation_registry (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, runner TEXT NOT NULL, schedule TEXT NOT NULL,
  source_id TEXT REFERENCES data_sources(id), source TEXT NOT NULL, scope TEXT NOT NULL,
  stale_hours REAL NOT NULL DEFAULT 48, next_run_at TEXT, enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
ALTER TABLE job_runs ADD COLUMN external_key TEXT;
ALTER TABLE job_runs ADD COLUMN rows_count INTEGER;
ALTER TABLE job_runs ADD COLUMN session_ids TEXT;
ALTER TABLE job_runs ADD COLUMN next_run_at TEXT;
CREATE UNIQUE INDEX job_runs_external_key ON job_runs(job_id, external_key);

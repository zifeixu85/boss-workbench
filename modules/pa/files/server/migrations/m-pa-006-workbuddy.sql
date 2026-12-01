-- 新来源保留应用自己的状态；没有可靠轮数，不伪造计数。
ALTER TABLE pa_sessions ADD COLUMN source_status TEXT NOT NULL DEFAULT '';

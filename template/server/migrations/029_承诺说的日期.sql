-- 外测 B10（2026-12-06）：答应的事记下“说的日期”（哪天说的，不是写进工作台那天）。
-- 旧数据为空：查询和显示时先用它，没有再看所属往来的日期，最后才退回 created_at。
-- 同一批写入里的承诺带上同一次往来的编号（interaction_id，002 就有这一列）。
ALTER TABLE client_promises ADD COLUMN said_date TEXT;

-- 公众号写作页的对话：老板一句话 → 本机 Codex 写稿 / 给候选，写成的稿件照常存进 gzh_versions。
-- 归属：公众号写作模块。以后要改表，新建 m-gzh-003-说明.sql，不要改本文件。

CREATE TABLE gzh_messages (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL REFERENCES gzh_articles(id),
  role TEXT NOT NULL,                 -- user / ai
  author TEXT NOT NULL,               -- 谁说的（老板称呼；AI 记 Codex）
  text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,               -- running / done / failed / stopped
  kind TEXT NOT NULL DEFAULT 'chat',  -- chat / options
  options TEXT,                       -- 候选 JSON：{field, items:[{text,note}], chosen}
  refs TEXT,                          -- “参考了”的知识库文件 JSON
  files_read TEXT,                    -- 这一轮打开过的知识库文件 JSON
  version INTEGER,                    -- 这一轮写成了第几版
  progress TEXT,                      -- 进行中：在读什么
  error TEXT,
  duration_ms INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX gzh_messages_article ON gzh_messages (article_id, created_at);

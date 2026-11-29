-- 知识库改动挂到现有 changes；撤回前逐份核对写后原文，后来被改过的整批不撤。
CREATE TABLE IF NOT EXISTS undo_files (
  change_id INTEGER NOT NULL,
  path TEXT NOT NULL,
  before TEXT NOT NULL,
  after TEXT NOT NULL,
  PRIMARY KEY (change_id, path)
);

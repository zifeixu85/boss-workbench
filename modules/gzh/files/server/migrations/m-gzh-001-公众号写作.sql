-- 公众号写作模块：文章（选题到发布是同一条）、稿件版本（只增不改）、图片。
-- 归属：公众号写作模块。以后要改表，新建 m-gzh-002-说明.sql 这样的文件，不要改本文件。
-- 时间：ISO（nowIso）；不接微信公众号接口，“已发布”只是老板手动标记。

CREATE TABLE gzh_articles (
  id TEXT PRIMARY KEY,                -- g_xxxxxxxx
  title TEXT NOT NULL,                -- 选题时的标题；存稿后跟着最新版本的标题
  angle TEXT,                         -- 角度
  reason TEXT,                        -- 一句说明 / 摘要
  status TEXT NOT NULL DEFAULT '选题', -- 选题 / 写稿中 / 定稿 / 已发布 / 已放弃
  account TEXT,                       -- 挂在哪个公众号账号下（知识库账号文件里的名称）
  style TEXT,                         -- 排版设置 JSON（StyleConfig），空就是默认的摸鱼杂志
  created_by TEXT NOT NULL,           -- 谁记的选题（老板或助理名字）
  published_on TEXT,                  -- 发布日期（老板标的）
  published_url TEXT,                 -- 发布后的文章链接（老板填的，只存不访问）
  kb_path TEXT,                       -- 知识库里的稿件文件
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX gzh_articles_status ON gzh_articles (status, updated_at);

CREATE TABLE gzh_versions (
  id TEXT PRIMARY KEY,
  article_id TEXT NOT NULL REFERENCES gzh_articles(id),
  version INTEGER NOT NULL,           -- 第几版，从 1 开始
  title TEXT NOT NULL,
  digest TEXT,                        -- 摘要（公众号后台的摘要栏，最多 120 字）
  body TEXT NOT NULL,                 -- 正文 Markdown
  cover TEXT,                         -- 封面：asset:编号 或 https 地址（2.35:1）
  author TEXT,                        -- 作者署名
  sources TEXT,                       -- 用到的知识库文件，JSON 数组
  saved_by TEXT NOT NULL,             -- 谁存的
  origin TEXT NOT NULL,               -- 网页修改 / 助理写稿 / 恢复旧版 / 放图
  note TEXT,                          -- 一句备注
  created_at TEXT NOT NULL,
  UNIQUE (article_id, version)
);

CREATE TABLE gzh_assets (
  id TEXT PRIMARY KEY,                -- a_xxxxxxxx
  article_id TEXT REFERENCES gzh_articles(id),
  file TEXT NOT NULL,                 -- 数据文件夹旁边 公众号素材/ 里的文件
  name TEXT,                          -- 原文件名
  origin TEXT NOT NULL,               -- 生成 / 实拍
  added_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

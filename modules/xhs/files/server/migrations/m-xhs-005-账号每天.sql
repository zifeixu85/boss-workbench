-- 小红书账号整体每天的数（2026-12-08）：创作服务平台“账号概览”导出的观看、互动、涨粉、发布四张表（近 7 日 / 近 30 日），
-- 每天每项一行（metric：impressions 曝光、views 观看、likes 点赞……，见 server/modules/xhs/account-import.ts）。
-- 一行一项，导入时只写表里有的那几项，能整批撤销（数据源与导入的批次）。归属：小红书内容模块。
CREATE TABLE xhs_account_daily (
  date TEXT NOT NULL,             -- YYYY-MM-DD
  metric TEXT NOT NULL,
  value REAL NOT NULL,            -- 比率存百分数（5.5 = 5.5%），时长存秒
  PRIMARY KEY (date, metric)
);

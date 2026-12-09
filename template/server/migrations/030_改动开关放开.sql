-- 改动开关默认放开（2026-12-09 A梦 定）：工作台是用户自己的，不用再护着“只改内容”这一层。
-- 以前搭建时默认写上的 edit_mode=content 在升级上来时放开一次；这一步只跑一次，
-- 之后老板自己说“工作台回到只改内容”照样锁得住（server/services/edit-mode.ts）。
INSERT INTO changes (at, actor, entity, entity_id, action, summary)
SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now'), '升级', 'settings', 'edit_mode', '修改', '设置：放开改页面（升级到新版，改动开关默认放开）'
WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'edit_mode' AND value = 'content');
UPDATE settings SET value = 'open' WHERE key = 'edit_mode' AND value = 'content';

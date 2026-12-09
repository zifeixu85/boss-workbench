-- 大客户管理模块（2026-12-09）：只加不改。clients 还是那张表（联系人和大客户共用），这里给它加两列。
-- owner：这家归谁跟（空 = 老板自己）；waiting_on：现在在等谁（空 = 该负责人动；“对方”= 在等客户回；或团队里某人的名字）。
-- 和 projects.waiting_on、todos.owner 同名同义。拿掉模块时这两列和数据都留着。
ALTER TABLE clients ADD COLUMN owner TEXT;
ALTER TABLE clients ADD COLUMN waiting_on TEXT;

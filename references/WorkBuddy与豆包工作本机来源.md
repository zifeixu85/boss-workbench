# WorkBuddy 与豆包工作：本机来源调查

采样：2026-12-01，macOS。WorkBuddy 5.11.3，豆包工作 2.38.3。此文只记格式、读取边界与统计，不保存真实会话标题、目录明细、正文或账号标识。源目录未修改，数据库在临时副本调查，副本已清理。

## WorkBuddy

- `~/.workbuddy/workbuddy.db` 是标准 SQLite。`sessions` 是独立会话索引；`spaces`、`space_folders` 是空间及文件夹索引；另有 `session_usage`，以及自动化等业务表。
- 本机 `~/.workbuddy/sessions/` 为空；`workspace/sessions/<id>/` 是工作目录，不能仅凭目录数量认定对话数量；`space-history`、`audit-log/*.jsonl` 和 app 下缓存不作为元信息来源。`~/.codebuddy/` 是另一产品路径，不混读；`~/Library/Application Support/WorkBuddy/` 本次仅见遥测相关目录。
- `sessions` 已核实字段：`id`、`cwd`、`title`、`custom_title`、`status`、毫秒时间 `created_at/updated_at/last_activity_at`、`deleted_at`、`unread`、`is_background_automation`、`transport`。还存在 user_id、模型、专家、设置等列，读取器不查询它们。
- 优先 custom_title，其次 title，再用 `WorkBuddy · <编号前8位>`。活动时间优先 last_activity_at，缺失退回 updated_at；改名/已读更新可能影响 updated_at，所以不能把它优先当聊天活动。deleted_at 为 NULL 或 -1 表示未删；只收 local（旧表缺 transport 仍兼容），不收 cloud。
- 本次数据库总计 249 行：242 条有效本地记录、5 条未删云端记录、2 条软删记录。新读取器实读 242 条：58 条普通对话、184 条自动化；近 30 天 11 条（普通对话 3 条），近 45 天 20 条；242 条均有标题和 cwd。状态为 completed 223、error 17、terminated 2。运行新读取器前后源 db/WAL/shm 的 SHA-256 对比一致。这是源读取验证，不表示真实工作台实例已经升级或收录。
- 没有独立轮数列。session_usage 的 used/size 没有输入、输出、缓存、每日累计分项，未能确认是累计消耗；安装代码同时有 ContextUsageChanged 管线。不能拿上下文/额度当累计 Token，本版不读该表，也不读正文/审计日志补齐数字。
- 官方安装包 `Contents/Resources/app.asar` 的 `main/workbuddy-product-config.js` 使用 `WORKBUDDY_CONFIG_DIR` / `CODEBUDDY_CONFIG_DIR` 或 `join(homedir(), '.workbuddy')`；`main/storage.js` 在配置目录下拼 `workbuddy.db`；win32 安装代码亦指向 USERPROFILE 下的 `.workbuddy`。本实现支持 macOS 默认路径及 Windows `%USERPROFILE%\.workbuddy\workbuddy.db`，也支持显式 `PA_WORKBUDDY_HOME`。Windows 只核对了安装结构，未在 Windows 实机运行。
- Info.plist 注册 `workbuddy` 协议，但仅知道协议名不足以证明按会话打开的参数。未确认官方稳定 resume/深链规范，本版没有唤起按钮，也不执行内置 CLI 来试探真实对话。

读取器不对原库建立 SQLite 连接，不锁原应用数据库。将 db 和 WAL 复制到私有临时目录，前后检查源文件大小、inode、mtime、ctime；源在变或出现活跃 rollback journal 则报错保留旧索引。只在副本恢复 WAL、开启 query_only，SQL 显式列出白名单，finally 删除副本。并发 WAL、未提交事务和源文件字节不变由自造夹具回归。

## 豆包工作

- `~/Library/Application Support/DoubaoWork/` 是 Chromium 型应用数据目录。
- `sdk_storage/<账号目录>/` 存在 `messages.db`、`im.db`、`search_v2_*.db`、`settings.db` 及 WAL/shm。
- 上述四类数据库的副本均没有标准 `SQLite format 3` 文件头，普通 SQLite 查询表结构均返回 **`DatabaseError: file is not a database`**。这支持“加密或非普通 SQLite 格式”的判断，不能据此断言具体加密算法。不是仅凭被占用就判断不可读。
- 另检查了 aha/users、coding、client_local_file 的目录结构：aha/users 只有少量缓存/配置，coding/snapshot 下有两份 JSON 快照，未取得可靠的对话级元信息索引。未读聊天正文、消息体、密钥、Cookie；未尝试解密、连接应用内部端口或调用未公开接口。
- 因而本版**未接入豆包工作**，不显示空来源、0 Token 或无效打开按钮。应用注册 doubaowork/doubaoworkapp 协议，不代表已确认具体会话链接。
- Windows 数据位置未获可靠确认，未支持。可供将来复查的方向是官方导出或官方会话列表 API/CLI；当前未确认可以列出/导出本机历史工作对话的公开入口。

## 官方资料与检索缺口

- [WorkBuddy Windows 安装指南](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Installation-Win-Guide)：确认 Windows 产品安装支持；不把安装目录当会话库目录。默认数据位置另由本机官方安装代码核实。
- [WorkBuddy 更新日志](https://www.codebuddy.cn/docs/workbuddy/Changelog)：作为版本与功能背景；未找到可据此实施的按会话深链规范。
- [豆包开放平台文档](https://open.doubao.com/document)：检索结果中 CLI 是可注册的插件扩展能力，不能等同于读取豆包工作历史会话的 API；页面为动态文档，本次未取得足够的会话读取说明。
- [豆包工作官网](https://www.doubao.com/work/) 本次读取工具无法获取页面。关于历史会话导出、CLI、API 的官方域检索未得到可实施的规范；这是检索缺口，不是断言官方永远没有此能力。第三方导出插件和非官方“豆包官网”文章未作为接入依据。

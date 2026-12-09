# 老板工作台 · 空模板

手册库的工作事项、客户、助理、报告和收件箱按 AGENTS.md 里的登记查找。首次接入可直接运行 `node scripts/kb-check.mjs <知识库>`。

老板工作台 Skill 搭工作台时用的程序模板：React + shadcn 的网页，Node 自带的 SQLite 存数据，服务端直接运行 TypeScript，不用编译原生模块。

模板从空数据库起步。课程离线版把依赖和预构建网页装在 `offline/` 压缩包内。装好以后是一个空工作台，没有客户、项目、待办，等 Skill 从老板的知识库导进来。示例数据（一家虚构的茶社，人名、客户、数字全部虚构）只有加 `--demo` 才会写入。

> 不要在模板文件夹里直接安装或启动。先按 `references/搭建步骤.md` 第 1 步把整个文件夹复制到 `<工作台位置>/程序`，再在那里装。

在工作台的「程序」目录运行 `node scripts/codex-plugin.mjs install`，脚本会调用 `codex plugin`，在当前用户的 Codex 全局设置中添加本地插件来源并安装工作台插件。卸载时在同一目录运行 `node scripts/codex-plugin.mjs uninstall`，会移除插件和来源，保留工作台数据。只用浏览器时可以跳过接入。

## 需要什么

- Node 22.18 以上（用到 Node 自带的 SQLite 和直接运行 `.ts`）。下载：nodejs.org 的长期支持版（LTS）；国内慢可以用 npmmirror.com/mirrors/node/。
- 课程离线版需要与 Node 架构匹配的压缩包，以及操作系统自带的 tar。普通版首次安装需要网络，安装器自动选源。

## 安装

在复制好的 `<工作台位置>/程序` 里：

```bash
node scripts/install.mjs            # 体检（Node、端口、知识库）→ 发现 offline/ 就解包，否则选源装依赖并构建网页 → 建空数据库 → 生成 Codex 插件目录
node scripts/install.mjs --check    # 只体检，不改任何东西（= npm run doctor）
# 可选：--mirror 直接用国内镜像；--registry=<地址> 指定源；--skip-build 已有网页时不重新构建
```

日志写在 `install.log`。装不上先跑 `--check`，把日志给帮你装的人看。

**位置**：默认程序在 `<知识库>/工作台/程序`，数据库在 `<知识库>/工作台/数据/workbench.db`，知识库根目录按“程序文件夹往上两层”算。知识库在 iCloud、OneDrive、网盘这类同步目录里时，程序和数据库要放到知识库外面，这时安装、启动、命令行都要带两个环境变量：

```bash
WORKBENCH_ROOT="<知识库根目录>" WORKBENCH_DB="<工作台位置>/数据/workbench.db" node scripts/install.mjs
```

**端口**：默认 4517。体检会说端口有没有被占；被占了就换一个，启动时加 `PORT=4527`，并写进 `工作台/README.md` 和开机自启的配置里。

## 启动和命令行

```bash
node server/index.ts                 # 网页：http://127.0.0.1:4517（npm start 一样）
node server/cli.ts --help            # Codex 用的命令行：全部命令和参数
node server/cli.ts today             # 今天的情况
```

搭建时先写设置，再从知识库导入（和网页走同一套规则，都记进“最近改动”；不要直接写数据库）。下面的名字都是举例：

```bash
node server/cli.ts settings-set --owner 张总 --business 张记花店 --theme jade --nav simple   # 称呼、店名、配色、导航（simple 简单 / complex 复杂：侧栏三级 / dual 双层 / top 顶部）；装进来的模块自己的设置项用 --set 设置项=值
node server/cli.ts client-add 星禾科技 --label "科技公司 · 年节礼品" --stage 待复购 --next 2026-11-20 --kb 04-客户/企业客户/星禾科技.md
node server/cli.ts client-set 星禾科技 --note "喜欢素雅包装；送礼对象是员工；去年 120 份"
node server/cli.ts project-add "新店开业" --stage 进行中 --due 2026-12-15 --owner "店长小王" --kb 06-项目/新店开业.md \
  --milestone "2026-11-30 装修完工" --milestone "2026-12-15 开业"
node server/cli.ts todo-add "给星禾出两版礼盒方案" --due 2026-11-18 --client 星禾科技 --priority 紧急 --note "来源：06-项目/近期要事.md"
node server/cli.ts todo-add "定开业活动" --project 新店开业 --status 进行中
node server/cli.ts inbox "星禾电话纪要：问年底礼盒能不能 12/10 前到" --kind 材料 --why "在问交期，涉及承诺" --suggest "问老板 12/10 能不能交，默认先答 12/15" --client 星禾科技 --from "00-收件箱/2026-11-10-星禾科技-电话纪要.md"
node server/cli.ts todo-add "出年底礼盒效果图" --owner 小艾 --due 2026-11-15 --client 星禾科技 --source "00-收件箱/2026-11-10-星禾科技-电话纪要.md"
node server/cli.ts apply 清单.json            # 更新进展：一张清单先预演给老板核对；他确认后再加 --yes 一次写入（格式见 --help 里 apply 那一段）
node server/cli.ts capabilities               # 现在有哪些页面、能打开哪些对象、Codex 能读什么、能写什么（装了新模块自动带上）
node server/cli.ts open project "新店开业"     # 给出侧边栏地址（带 ?embed=1）；工作台没在运行会先拉起来。open todos 打开某一页
node server/cli.ts modules --off biz          # 模块开关：收起 / 打开（--on），代码和数据都留着；settings-set --modules 整组设
node server/cli.ts backup                                   # 改功能、换数据前先备份数据库
node server/cli.ts todo-add "给星禾回电话" --due 2026-11-18 --time 15:30   # 填了到期时间，到期前 1 小时提醒；--in 5 = 今天、5 分钟后到期（试提醒用）
node server/cli.ts remind-set --at 8:30 --quiet 22:00-08:00 # 每天几点提醒看汇总（确认页第 4 步的时间）、免打扰时段
node server/cli.ts reminders                                # 最近的提醒、怎么弹的、读没读；remind-check 看这一刻会提醒什么
```

**称呼、店名**：网页文案、给 Codex 的提示词、写回知识库的话里，老板的称呼和店名都从设置读（`settings` 表的 `owner`、`business`；代码在 `server/services/identity.ts`、`src/lib/identity.ts`）。搭建时用上面的 `settings-set` 按知识库写进去（称呼看 `02-关于我/`，店名看 `03-生意/`）；网页“设置 → 基本信息”也能改。没写时用中性说法：“老板”“我的店”。改功能时不要在代码里写死某位老板的称呼或店名。装进来的模块自己的设置项（比如小红书内容中心的账号名）由模块在 `module.json` 的 `settings` 里登记，设置页“基本信息”里自动多出一个输入框，命令行用 `settings-set --set 设置项=值`。

**备份**：都放在数据库旁边的 `备份/`（默认 `<知识库>/工作台/数据/备份/`；程序和数据库放在知识库外面时，就在库外那份数据库旁边，不随知识库同步）。`node server/cli.ts backup` 把数据库存成 `备份/workbench-<日期>T<时分秒>.db`（工作台开着也能备份）；工作台往知识库文件里写之前，原文件先存到 `备份/知识库/<日期时间>-<文件名>`。要回到某个备份：先停掉工作台，把现在的 `workbench.db` 挪开（旁边的 `workbench.db-wal`、`workbench.db-shm` 一起挪），再把那份备份复制回去、改名成 `workbench.db`，然后启动。

客户阶段只能是：新线索、需求确认、方案中、报价中、待签约、交付中、售后、待复购、合作中、维护中、暂停、流失。项目阶段：筹备、进行中、收尾、已完成、暂停。待办状态：待办、进行中、等别人、完成、取消。配色：15 套，编号见 `shared/theme-presets.ts`（jade、wood、default、modern-minimal……；以前的 night 换成 jade + 深色）；浅深用 `--appearance light|dark|system`。写错了命令会说“没办成：……只能是……”。

## 接进 Codex（日常用法）

老板在 Codex 里说，工作台通过一个本地 Codex 插件接进去，页面开在 Codex 右侧面板（地址带 `?embed=1`，不显示导航）。说“把工作台接进 Codex”就在程序文件夹里运行：

```bash
node scripts/codex-plugin.mjs install [--port 4517]   # 生成 Codex插件/ → 加本地插件市场 → 装插件；重复运行 = 重新接一次
node scripts/codex-plugin.mjs status                  # 接上没有、接的是不是这一个、工作台在不在运行
node scripts/codex-plugin.mjs uninstall               # 从 Codex 里拿掉，工作台和数据不动
```

- 插件目录 `Codex插件/`（不进版本库）：`.agents/plugins/marketplace.json`、`plugins/boss-workbench/` 下的 `.codex-plugin/plugin.json`、`.mcp.json`（绝对路径的 node 跑 `server/assistant/mcp.ts`，带知识库位置、数据库位置、端口）、`skills/workbench/SKILL.md`（源头是 `scripts/codex-plugin-skill.md`）。
- 插件只是外壳。工具在 `server/assistant/`：`mcp.ts`（MCP，stdio）、`capabilities.ts`（现在有什么：页面来自 `src/app/nav.ts`，模块的命令和对象来自 `module.json`）、`cli.ts`（`capabilities`、`open` 两条命令，每次新进程现算）、`launch.ts`（认出这一个工作台、没在运行就后台拉起；工作台启动时把实际端口记在 `数据/服务.json`）。所以装了新模块、加了新页面不用重装插件。
- 写入规矩有程序兜底：`workbench_apply` 只收预演过的同一张清单，并且要带老板确认的原话（预演记录在 `数据/预演记录.json`，留 24 小时）。
- 页面里的 AI 助手对话栏（`src/features/assistant`、`server/assistant/runner.ts`）默认关，“设置 → AI 助手”里能打开；关着时按钮和 ⌘J 都不出现。
- 测试用假的 codex 和临时 `CODEX_HOME`（`scripts/codex-plugin.test.mjs`），不碰这台电脑真的 Codex。细则见 Skill 的 `references/接进Codex.md`。

## 提醒和开机自启

**提醒**（`server/reminders/`）：后台服务每 30 秒按规则算一遍，不靠页面开着——待办到期前 1 小时（填了到期时间的）、日程开始前 15 分钟、“下次跟进”是今天的客户（早上）、经营异常新出现、数据源没按时更新，每天看汇总的时间一次。每条只弹一次（记在 `reminders` 表），网页“提醒”页能回看、标已读。

- 页面开着、点过“开启提醒”：浏览器通知，点了打开对应页面。权限只在点按钮时申请（今日页顶上、设置页、提醒页）。
- 页面关着：电脑系统通知。Mac 用系统自带的 `osascript`（显示为“脚本编辑器”发的，点了打不开工作台的页面；第一次要在“系统设置 → 通知 → 脚本编辑器”里允许）；Windows 用系统自带的 PowerShell 弹 Toast（点了打开对应页面），不行退回气泡提示；其他系统只记。
- 设置 → 提醒：总开关、每天看汇总的时间、免打扰（默认 22:00—08:00 不弹，到早上还有效的免打扰结束再弹）、发一条测试提醒。演示模式（有演示日期）下按演示日期算，默认不弹电脑系统通知，设置里可以打开。
- 命令：`reminders`、`remind-check`、`remind-set`、`remind-test`、`remind-read`、`remind-clear --yes`（`node server/cli.ts --help` 里有说明）。

**开机自启**（`scripts/autostart.mjs`）：

```bash
node scripts/install.mjs --autostart on --name <英文短名>   # 打开：马上在后台启动，以后登录自动开
node scripts/install.mjs --autostart status               # 开没开、在不在运行、网页能不能打开、日志在哪
node scripts/install.mjs --autostart off                  # 关掉（后台服务一起停）
```

Mac 写 `~/Library/LaunchAgents/com.boss-workbench.<短名>.plist` 并用 `launchctl bootstrap / bootout gui/<用户号>`；Windows 在程序文件夹生成 `启动工作台.bat`、`启动工作台.vbs`，建任务计划“老板工作台”（登录时隐藏窗口运行），建不了退回“启动”文件夹快捷方式。日志在 `日志/服务.log`。打开后工作台文件夹里会多一个“关掉开机自启”，双击就能关。测试（`npm test`）用临时文件夹当 HOME、假的 launchctl，不碰真的登录项。

## 怎么停、怎么删（给老板的人话，抄进 `工作台/README.md`，路径换成实际的）

- **暂停提醒**：工作台 → 设置 → 提醒，关掉“到点提醒”。关了以后照样记在“提醒”页，只是不弹。只是晚上不想被吵：改“免打扰”时段。
- **关掉开机自启**：双击工作台文件夹里的“关掉开机自启”；或者在程序文件夹里运行 `node scripts/install.mjs --autostart off`。后台服务会一起停，下次开机不会再自动开。想再打开：`node scripts/install.mjs --autostart on`。
- **停后台服务**：开了开机自启的，用上面那条（Mac 上直接结束 node 进程会被系统拉起来）。没开自启、是双击“启动工作台”开的，关掉那个窗口就停了。看现在开没开：`node scripts/install.mjs --autostart status`。
- **日志在哪**：开机自启的后台服务写在程序文件夹的 `日志/服务.log`（出错的在 `服务-错误.log`）；安装过程的日志是程序文件夹的 `install.log`。
- **不想在 Codex 里用工作台了**：在程序文件夹里运行 `node scripts/codex-plugin.mjs uninstall`，再重开 Codex。工作台和数据都不动；想再接：`node scripts/codex-plugin.mjs install`。
- **卸载两个 Skill（老板知识库、老板工作台）**：先关掉开机自启（上面那条），再把 Skill 文件夹挪走：Codex 在 `~/.agents/skills/` 下（Windows 是 `%USERPROFILE%\.agents\skills\`），Claude Code 在 `~/.claude/skills/` 下，`boss-kb` 和 `boss-workbench` 两个文件夹拖进废纸篓（回收站）就行。知识库和工作台的数据一个字不动；不想要了自己删“工作台”文件夹。
- **重装或换电脑前先装 Node**：工作台要 Node.js 22.18 以上。到 Node.js 官网下载 22 版（LTS）的安装包，按默认选项装完，在终端（Windows 是 PowerShell）运行 `node -v`，显示 v22.18 或更高就行。

## 示例数据（--demo）

```bash
node scripts/install.mjs --demo      # 装好后写入示例数据
npm run seed                         # = node server/seed/index.ts --demo --reset：删掉数据库，从零重灌示例数据
node server/seed/index.ts --only biz # 只重灌一个模块（biz、data、crm-follow，或装进来的、自带示例数据的模块的编号）
```

- 不加 `--demo`，种子脚本不会写示例数据；`--only` 只在示例库上能用。已经有老板自己的数据库时，`install.mjs --demo` 会停下，请你先把数据库挪走备份，不会覆盖。
- 示例库的“今天”固定在 2026-10-27（存在数据库 `settings` 的 `demo_today`），网页、命令行都按这一天算。启动时加 `DEMO_TODAY=off` 换回真实日期，`DEMO_TODAY=2026-11-01` 换成别的一天。老板自己的数据库没有这个设置，按真实日期。
- 示例数据是一家虚构的茶社（老板、客户、团队、数字都是编的），写在 `server/seed/`，只有加 `--demo` 才写进数据库；称呼、店名也由种子写进设置。
- 有几处演示要配合示例知识库里的文件：客户档案、`00-收件箱` 里的新材料（装了小红书内容中心的，还有小红书创作 Skill `.agents/skills/xhs-creator/`）。没有示例知识库时，这些地方提示“找不到原文”，不会报错。

## 模块

| 模块 | 网址 | 网页 | 服务端 | 数据库升级文件 |
|---|---|---|---|---|
| 基础版（每个工作台都有，关不掉）：今日、项目（0.11.0 起带类别：`/api/projects` 每个项目多 `category`、`category_from`，口径在 `shared/category.ts`，从 `kb_path` 指的知识库文件现读、不存数据库；有两个以上类别时 `/api/overview` 的 `nav_children.projects` 给导航子入口，项目页用 `?g=<类别>` 筛）、收件箱、知识库、设置（我的资料、配色、导航、模块、提醒、页面里的 AI 助手开关）；日程、待办（tasks）2026-12-01 起可选，能在设置里开关；组件规范给开发看 | `/` `/calendar` `/todos` `/projects` `/inbox` `/kb` `/settings` `/design` | `src/features/today` 等 | `server/services/`、`server/routes.ts` | `001_init.sql` |
| 接进 Codex（本地 Codex 插件；`?embed=1` 侧边栏模式不显示导航，给 Codex 右侧面板用） | 任何页面加 `?embed=1`；命令 `capabilities`、`open` | `src/app/AppShell.tsx`（`useEmbed`） | `server/assistant/`（`mcp.ts` 工具、`capabilities.ts`、`cli.ts`、`launch.ts`）、`scripts/codex-plugin.mjs`、`scripts/codex-check.mjs` | — |
| 页面里的 AI 助手（每页右边的对话栏，调本机 Codex；默认关） | 设置页“AI 助手”打开后 ⌘J | `src/features/assistant` | `server/assistant/`（`runner.ts` 调 Codex、`service.ts`） | `019_ai助手.sql` |
| 公共：提醒（规则、浏览器通知、电脑系统通知） | `/reminders`；设置页“提醒” | `src/features/reminders`、`src/lib/reminders.ts` | `server/reminders/` | `016_reminders.sql` |
| 客户与跟进（大客户：客户列表、跟进看板、关怀与回访、新材料提取、跟进清单、应收款） | `/clients…` | `src/features/clients`、`src/features/crm` | `server/modules/crm` | `002_crm.sql`、`015_crm_*.sql` |
| 经营（汇总 + 每个渠道一页、经营早报、异常） | `/biz`、`/channel/<渠道>` | `src/features/biz` | `server/modules/biz` | `003_biz.sql`、`012_biz_reports.sql` |
| 装进来的模块（模块包，`node scripts/module.mjs add <编号>`）：行业资讯 `news` 在 Skill 的 `modules/` 里；小红书内容中心 `xhs` 是进阶模块，模块包也在 Skill 的 `modules/` 里（2026-11-12 起不在基础模板里） | 模块自己定（`xhs` 是 `/content…`） | `src/features/<编号>` | `server/modules/<编号>`，接口在 `/api/m/<编号>/` | `m-<编号>-*.sql` |
| 数据源与导入（导入文件、对字段、导入记录、导入规则） | `/sources`、`/imports…` | `src/features/data` | `server/modules/data` | `005_data.sql`、`014_data_import*.sql` |
| 公共：日历同步（只读、单向：Mac 日历 / 飞书日历 / 订阅链接，每 10 分钟拉未来两周进 `events`，source = 日历同步、不能改；命令 `calendar-connect`、`calendar-status`、`calendar-sync`、`calendar-off`） | `/calendar` 顶上的来源条；设置页“日历来源” | `src/features/calendar/sync.ts`、`SyncBar.tsx`、`src/features/settings/CalendarSettings.tsx` | `server/calendar/`；Mac 助手 `tools/mac-calendar/`（编好的 工作台日历.app，不在老板电脑上重编）、`scripts/mac-calendar.mjs` | `021_日历同步.sql` |
| 公共：定时任务（模块登记“每天几点跑一次”，没赶上补跑，失败了隔 15 分钟再试） | 命令 `jobs`、`job-run`、`job-set` | — | `server/jobs/` | `020_定时任务.sql` |
| 装进来的模块（Skill 的 `modules/<编号>/`，比如行业资讯 `news`） | 模块自己的地址；接口在 `/api/m/<编号>/` | 模块自己的 `src/features/<编号>` | `server/modules/<编号>`；清单 `server/modules.gen.ts` 等四份 | 模块自己的 `m-<编号>-*.sql` |

**装模块**（2026-10-18）：做好的模块放在 Skill 的 `modules/` 里，在程序文件夹里运行 `node scripts/module.mjs list | add <编号> | update <编号> | remove <编号> | status`。装的时候把代码拷进程序、在 `modules.lock.json` 记下每个文件的指纹、生成四份清单（`shared/modules.gen.ts`、`server/modules.gen.ts`、`src/app/modules.nav.gen.ts`、`src/app/modules.routes.gen.tsx`，不要手改），打开模块开关、重新构建网页；工作台开着也不用重开，刷新页面就有。拿掉时代码和菜单拿掉，数据留着；装好后改过的文件挪进备份。模块包怎么写见 Skill 的 `modules/README.md`。

- 菜单只有一个来源：`src/app/nav.ts`，分三层：分区（今日 / 客户 / 经营 / 内容 / 资料；设置、组件规范从头像菜单进）→ 页面（可以分组）→ 页内 Tab，不嵌第四层。页面登记在 `src/app/router.tsx`。加模块 = `nav.ts` 加一项（写上 `section` 和 `module`）+ `router.tsx` 用 `gate('<id>', …)` 登记 + `shared/modules.ts` 登记模块 id。不用的模块用模块开关收起（`node server/cli.ts modules --off <id>`，或网页“设置 → 模块”）：菜单、手机底栏、搜索里都不出现，空了的分区自动不显示，代码和数据都留着，随时打开；不用改 `nav.ts`。外壳从 `src/app/nav-sections.ts` 的 `useNav()` 取菜单。细则见 `规范/导航与Tab.md`。
- 数据库升级文件（`server/migrations/`）只加不改，程序打开数据库时自动执行没跑过的。
- 让 AI 改这个工作台：先读程序文件夹里的 `AGENTS.md`（`CLAUDE.md` 指向它）：导航怎么加、页面怎么挂、怎么读知识库、改完怎么自检、不要做什么。改动开关默认放开（2026-12-09 起，`server/services/edit-mode.ts`）；老板自己想锁再 `settings-set --edit content`。
- 改界面先读 `规范/README.md` 和另外 6 篇，对照网页里的“组件规范”页（`/design`）；加减模块按 Skill 里的 `references/加减模块.md`。
- 外壳不删不换：导航、顶栏、设置页、基础版页面一直在（页面里的 AI 助手默认关，代码留着），业务模块往里挂。`npm run doctor` 会跑 `scripts/shell-check.mjs`，外壳被拆了就报错。
- 今日页顶上的重点卡（最多 3 张）按设置 `home` 排：`node server/cli.ts settings-set --home projects,inbox`（卡片 id 见 `shared/home.ts`）。
- 检查：`npm run build`（网页）、`npm run lint`、`npm run check:server`（服务端严格类型检查）、`npm test`（提醒规则、开机自启、自动跟进待办、菜单、外壳、接进 Codex 的工具和插件、定时任务、装模块）、`npm run doctor`（含外壳检查、装进来的模块和本机 Codex 检查）。

装进来的模块怎么接进核心（核心不写任何一个模块的名字，只读 `scripts/module.mjs` 生成的四份清单和模块登记的接入点）：

| 模块要什么 | 在 `module.json` 里写 | 核心在哪里接 |
|---|---|---|
| 菜单、页面、接口、定时任务、命令行、Codex 能读能写的命令 | `nav`、`pages`、`server.api / jobs / cli / read / write`、`open` | `src/app/modules.*.gen.*`、`server/modules.gen.ts`、`server/modules-live.ts` |
| 今日页顶上一张重点卡 | `home`（卡片 id、名字、组件文件）+ `server.hooks` 的 `home` 给数 | `shared/home.ts`、`server/services/today.ts` 的 `cards`、`src/features/today/TodayPage.tsx` |
| 今日概况里的一段（命令行 `today`、快照、页头那句话） | `server.hooks` 的 `today` | `server/services/today.ts` 的 `module_today` |
| 自己的设置项（设置页“基本信息”里多一个输入框） | `settings`（key 用 `<编号>_` 开头） | `server/services/today.ts` 的 `module_settings`、`settings-set --set` |
| 用“数据源与导入”往自己的表里导数（对照、规则、记录、撤销都用现成的） | `needs: ["data"]` + `server.hooks` 的 `importTargets` | `server/modules/data/targets.ts` |
| 自带示例数据（只在示例库里写） | `server.hooks` 的 `seed` | `server/seed/index.ts`（`--only <编号>`） |
| 接手以前模板自带时建的表和文件（老工作台升级） | 迁移第一行 `-- 接手：旧文件名.sql`；`replaces.files` | `server/db.ts`、`scripts/module.mjs add`、`scripts/upgrade.mjs` |

| 运行时的菜单项（有几页要看数据才知道）、菜单角标、今日页重点卡上面的一段话（2026-11-24） | `server.hooks` 的 `nav`、`badges`、`note` | `server/services/today.ts` 的 `nav_extra`、`nav_badges`、`module_notes`；`src/app/nav.ts` 的 `withDynamicNav`、`withBadges`；`src/app/nav-sections.ts`；`src/app/nav-icons.ts`；今日页 |

类型都在 `server/module-types.ts`（`ModuleHooks`）；接入点文件启动时就加载（`server/module-hooks.ts`），所以要小。写法和规矩见 Skill 的 `modules/README.md`。

## 和示例数据（--demo）的关系

- 模板和带示例数据的那份工作台是同一套代码；默认端口 4517。普通模板首次下载依赖，课程版包含本平台的离线依赖和网页。
- 经营、客户、数据源三个模块是照着示例里那家茶社做出来的：称呼、店名已经从设置读，但有些用词还是茶社的（茶礼、门店品鉴、礼盒……）。给别的行业的老板搭时，按他的行业改这些说法，改法按 Skill 的 `references/加减模块.md`。
- 经营模块要先有渠道：空库里没有渠道时，渠道页显示“没有这个渠道”。渠道、商品和每天的数，按 Skill 的 `references/需求文档-多平台经营.md` 和 `references/配方-数据导入与对字段.md` 接。

<!-- 由 导出工作台模板.mjs 生成 -->

### 缺的数不当 0（2026-10-15）

退款、推广、新老客这些字段没给的存空（`NULL`），明确填的 0 才是 0（迁移 `018_daily_nullable.sql`，旧数据原样保留）。有渠道或字段没数时，合计和比率先不算，页面显示“—”并一句话说明哪里没数；导入、撤销、示例数据回收都保留空值。导出示例数据时不会带出老板自己的数据。

## 0.4.1 · 对象往来读写（2026-11-29）

补上知识库登记的四处小节叫法和独立往来文件。个人助理模块 0.5.1、CRM 新材料写回共用 `server/services/kb-objects.ts`；写前检查、备份用 `kb-file-changes.ts`。个人助理的文件改动挂在原来的改动卡上，可以撤回；CRM 保留原来的提取确认和撤销入口。独立文件缺失、是链接、越出对象目录、日期排法混乱时不写。详见 Skill 的 `references/对象往来读写.md`。

规则副本原样来自老板知识库 `ef883c1`；文件、目标、完整提交号和 SHA-256 登记在 Skill 根目录 `scripts/kb-rules.json`。核心带 `scripts/kb-mapping.mjs`、`scripts/object-log.mjs` 和 `scripts/status-rules.mjs`；个人助理模块带同一份纯状态规则（含类型声明），可独立安装和测试，不手写另一套换算。`mapping.mjs` 与个人助理都调用 `normalizeStatusMap`；类型库阶段也引用该副本。

维护 Skill 时用根目录的 `node scripts/sync-kb-rules.mjs --check ../boss-kb` 校验固定提交，差异指出文件和行号。更新时显式带 `--ref <提交>`，去掉 `--check` 同步后再跑测试；不读那边未提交的改动。两边一致性测试用同一份 `status-map-cases.json`；工作台独立 checkout 查指纹，相邻有 boss-kb 时另逐行比较当前规则，防止来源变了漏同步。

# 改这个工作台之前先读（写给 AI）

这是老板自己的工作台程序，可以改：加页面、挪菜单、装模块、改功能都行（改动开关默认放开）。这份说明只管一件事：改完还能用、好用。细则都在已有文档里，这里只指路，不重复抄。

- 界面规范：`规范/README.md` 和它链接的 6 篇（改页面前必读，网页里 `/design` 有活的示例）。
- 程序结构、命令、模块接入点：`README.md`（这个文件夹里的）。
- 流程和设计规范在“老板工作台”Skill 的 `references/` 里（Skill 文件夹在 `~/.agents/skills/boss-workbench/`、`~/.codex/skills/boss-workbench/` 或 `~/.claude/skills/boss-workbench/`）：`加减模块.md`、`对象详情设计规范.md`、`立项对焦.md`。下文写 `references/…` 的都指这里；找不到 Skill 就只按本文件和 `规范/` 做。
- 这个工作台自己的情况（地址、端口、装了哪些模块、改动记录）：知识库的 `工作台/README.md`。

## 开工前（3 件事）

1. `node server/cli.ts capabilities`：看现在有哪些页面、模块、命令；最后一行是“放开改”还是“只改内容”。写着“只改内容”说明老板自己锁了，先问他，他说“工作台放开改页面”再动。
2. 跟老板复述一句“要改什么、什么不动”。新做一块业务先走 `references/加减模块.md`（立项对焦 → 需求文档 → 样张）；小改动直接改。
3. `node server/cli.ts backup` 备份数据库。程序在知识库外面时，所有命令照 `工作台/README.md` 写的带上 `WORKBENCH_ROOT`、`WORKBENCH_DB`。

## 导航：只有一个来源 `src/app/nav.ts`

四种导航（简单 `simple`、复杂 `complex`、双层 `dual`、顶部 `top`，老板在“设置”里切，或 `node server/cli.ts settings-set --nav dual`）、手机底栏、搜索都从这一张表生成，页面代码不用跟着改。细则：`规范/导航与Tab.md`。

三层，不嵌第四层：分区 → 页面（可分组）→ 页内 Tab（用 `ViewTabs`，不进菜单）。加入口 = 在 `CORE_NAV` 里追加一项：

```ts
{ key: 'notes', to: '/notes', label: '随手记', icon: NotebookPen, section: '资料', module: 'notes' },
```

| 字段 | 写什么 |
|---|---|
| `key` / `to` / `label` / `icon` | 不重复的编号、地址、菜单上的字、lucide 图标（在文件顶部 import） |
| `section` | 放进哪个分区：今日（显示成“驾驶舱”）/ 我关注的 / 客户 / 经营 / 内容 / 我的助理 / 数据 / 资料 / 系统。空的分区自动不显示。新分区要同时加进 `NavSectionKey` 和 `SECTION_META`，加之前先问老板 |
| `sub` | 二级分组名（不可点的小标题），同分区里挨着的同名项并成一组 |
| `children` | 一个模块有几个子页面时列在这里：`[{ to, label, icon?, end? }]`；这时页内不要再画一排 Tab 重复它。带 `children` 的一项自成一组（组名是它的 `label`）；紧跟在它后面、没写 `sub` 的页面会自动归进“其他”一组，不会混在子页面里。想要别的组名就给后面那几项写 `sub` |
| `badge` + `tone` | 角标：`(o) => 数` 从 `/api/overview` 的数据算；要处理的用 `tone: 'warn'`，单纯数量用 `'quiet'`；已算进别的项写 `countedIn` |
| `module` | 归哪个模块开关（必须是 `shared/modules.ts` 里登记过的 id，`npm test` 会查） |

装了个人助理模块（`pa`）以后菜单有两处是运行时给的，不在 `CORE_NAV` 里：驾驶舱下不再出基础版的“项目”（联系人同理），项目从“我关注的”分区进（模块用 `replaces` 接管了那一项；知识库里的类不叫“项目”的，用 `hides: ['projects']` 只藏不接管；一类都没认出来时原位置是“还没认出项目”，点进去是知识库检测 `/kb-check`）；项目有两个以上类别时，类别是“项目”下面的二级子入口（`children`，地址 `?g=<类别>`，最多列 8 个）；类别名和分区名、别的类撞了（“内容”“产品”），导航上写成“内容项目”“产品项目”，地址里的类别不变。想改这两处，改的是知识库里项目的分组和登记，不是往 `nav.ts` 里补一个“项目”。

外壳取菜单一律用 `src/app/nav-sections.ts` 的 `useNav()`；当前在哪一页用 `resolveNav`（在 `src/app/nav.ts`），不要自己比地址，不要在页面里另外手写菜单。

## 加一个页面（最少 4 步）

1. 页面文件：`src/features/<名字>/<名字>Page.tsx`，默认导出一个组件，用 `PageHeader` + `PageBody` + `Panel`（都在 `src/components/page.tsx`），眉题 `eyebrow` 写所在分区名。取数用 `useApi`（`src/lib/api.ts`，地址不带 `/api`）。照着 `src/features/automations/AutomationsPage.tsx` 写。
2. 路由：`src/app/router.tsx` 里 `const Notes = page(() => import('@/features/notes/NotesPage'))`，在 `...MODULE_ROUTES` 上面加 `{ path: 'notes', element: gate('notes', <Notes />) }`。
3. 模块开关：新的一块在 `shared/modules.ts` 的 `CORE_MODULES` 里加 `{ id: 'notes', name: '随手记' }`（放在 `kb` 前面）；只是给已有模块加一页，就沿用那个模块的 id，跳过这一步；拿不准归谁就新登记一个，不要借用关不掉的基础模块（`today`、`projects`、`inbox`、`kb`、`settings`）。
4. 菜单：按上一节在 `src/app/nav.ts` 加一项，追加在同一分区原有项的后面（“资料”分区排在知识库 `kb` 那一行之后，知识库要保持是这个分区的第一个入口）。

**容易卡住的一处**：这个工作台搭建时一般存过“只打开哪几个模块”，这时新登记的模块默认是收着的，菜单里看不到、直接开地址显示“还没打开”。加完运行 `node server/cli.ts modules --on notes`（把 `notes` 换成你的 id）。

要存数据：新编号的迁移放 `server/migrations/`（只加不改，打开数据库时自动执行）；接口加在 `server/routes.ts` 或模块自己的路由文件；网页和 AI 走同一套规则，所以新增的读写都要有命令（`server/cli.ts`），不直接写 SQL。新建入口、全局搜索、今日页重点卡、让 Codex 也能用，照 `references/加减模块.md` 第 5 步。

### 想以后升级不丢：做成模块包

“把工作台升级到新版”会用新模板盖掉核心文件（`src/app/nav.ts`、`src/app/router.tsx`、`shared/modules.ts` 这些；旧的在备份里，要对着合回来）。你自己新建的文件不会被动。所以：

- 小改动、试一试：直接改核心文件，并在 `工作台/README.md` 的“改动记录”写清改了哪些文件，升级后好合回来。
- 一块完整的新功能：做成模块包，升级时不丢。结构是 `<编号>/module.json` + `<编号>/files/`（里面按程序的路径放 `src/…`、`server/…`、`shared/…`）+ `需求文档.md`。菜单写在 `module.json` 的 `nav`（同样有 `section`、`sub`、`children`，`icon` 写图标名字），页面写在 `pages`，接口、命令、今日页卡片写在 `server` 和 `home`。格式照 Skill 的 `modules/README.md`，最简单的样子看 `modules/news/module.json`。
- 模块包放进知识库的 `工作台/模块包/<编号>/`，在程序文件夹里运行 `node scripts/module.mjs add <编号>`（会拷文件、生成清单、打开开关、重新构建）；改了再 `node scripts/module.mjs update <编号>`。用法看 `node scripts/module.mjs --help`。
- 四份 `*.gen.*` 清单（`src/app/modules.nav.gen.ts` 等）是生成的，不要手改。

## 读老板的知识库：现读，不另存

工作台不存知识库的副本。页面要显示知识库里的东西，每次打开时从文件现读；数据库里只存指向它的路径（`kb_path`）和工作台自己的数据。

- 服务端统一从 `server/services/kb.ts` 读：`readKb(相对路径)`（正文和开头元信息）、`kbTree()`、`searchKb(词)`、`recentKb()`、`kbRegistration()`（知识库登记）。它们带了越界、只读 / 不读文件夹、私密笔记的检查，所以不要自己用 `fs` 拼路径读知识库。
- 网页直接用现成接口：`/kb/tree`、`/kb/file?path=…`、`/kb/recent`；在页面里嵌一段知识库原文用 `src/components/kb-inline.tsx`。
- “我关注的”登记表在知识库根目录 `AGENTS.md` 的登记段（`<!-- boss-kb:registration:start -->` 和 `…end -->` 之间）：每行一类（类型、文件夹、文件怎么认、名称取自、状态字段）。要按类列对象、读某个对象的“现在 / 下一步 / 往来记录”，用 `server/services/kb-objects.ts`（`objectClasses`、`readObjectParts`）；装了个人助理模块（`pa`）时“我关注的”各页和对象详情已经做好了，先看能不能直接用。知识库里新加了一类，是去改登记表（交给 boss-kb），不是在程序里写死文件夹名。
- 知识库在哪由环境变量 `WORKBENCH_ROOT` 定，代码里不写死路径。
- 写在工作台数据库里的（`WORKBENCH_DB`）：待办、日程、收件箱、联系人和项目的工作台字段（阶段、下次跟进、里程碑）、提醒、设置、模块自己的表、最近改动。
- 往知识库写只有三种，都走现成函数、写前自动备份：对象“往来记录”末尾追加一条、新材料放进登记的收件箱位置、往“待确认的发现”追加一条。规矩见 `references/对象往来读写.md`。别的改动先提议，老板确认后交给 boss-kb。

## 设计与易用

- 详情用右侧抽屉（地址栏参数打开，刷新不丢），默认只读；新建用弹窗；删除二次确认。见 `规范/详情与表单.md`。
- 项目、客户、“我关注的”对象的详情不要另做一套：复用 `ObjectDetail`（`src/features/objects/ObjectDetail.tsx`）和 `ObjectDetailTabs`（`src/components/object-detail-tabs.tsx`），在模块的 `server.hooks.objectDetails()` 登记页签和小卡。协议见 `references/对象详情设计规范.md`。
- 空、加载、出错三种样子都要有。空状态写清“怎么填上”：在这里新建，或对 Codex 说哪句话，或去知识库哪里补。缺的数显示“—”或“未填”，不画成 0。
- 只用规范里的共用组件（`规范/组件清单.md`）和颜色令牌（`规范/设计令牌与风格.md`），组件里不写色值；换一套配色、切深色、手机宽度各看一眼。
- 老板的称呼、店名从设置读（`server/services/identity.ts`、`src/lib/identity.ts`），不写死。

## 改完自检（都在程序文件夹里跑）

```bash
npm run build      # 网页能构建（类型错误在这里报）
npm run doctor     # 体检：外壳完整（导航、设置页、基础版页面都在）
npm test           # 可选：这是模板开发用的测试。装了模块包（比如个人助理 pa）的工作台本来就有两三条不过（“四份清单是空的”“菜单每一页都在 router.tsx 登记过”里列的是模块的页面），失败项里没有你新加的页面和模块就不用管；离线包不带测试文件，跑不了就跳过
node server/cli.ts capabilities                 # 新页面、新命令列出来了
node server/cli.ts open <页面 key> --no-start    # 给得出地址
```

然后真的打开看（用浏览器；`curl` 任何地址都返回 200，证明不了页面存在）：工作台开着时刷新页面；动了 `server/` 或 `shared/` 的代码要关掉工作台再开一次。新页面在菜单里点得到、有数据或有空状态、手机宽度不横滚；顺手点一下今日、项目、知识库、设置，确认没带坏别的页。最后在 `工作台/README.md` 的“改动记录”加一行：日期、改了什么、动了哪些文件、怎么回退（没有这个文件就在汇报里写明，不要自己新建）。

## 不要做的事

- 不要把知识库的内容复制一份存进数据库或程序文件夹；不要改、搬知识库里老板原有的文件。
- 不要改别的 Skill（`boss-kb`、`boss-team` 等）和 Skill 文件夹里的模板；只改这个程序文件夹。
- 不要硬编码示例数据（茶社、示例客户、假数字）、某位老板的称呼和店名、绝对路径、端口。
- 不要拆外壳：不另写入口页、不另起服务、不换 `src/main.tsx` 的路由和外壳、不把模板的接口整批关掉、不手改 `*.gen.*`。哪个入口不想要，用模块开关收起（`node server/cli.ts modules --off <id>`）。
- 不要直接改数据库文件或手写 SQL 改数据；改已有迁移文件也不行（只加新的）。
- 不要跳过原有的确认：`--yes`、`--force`、`--confirm`、先预演再写、删除二次确认都留着；报价、合同、收款、对外承诺写入前先给老板看。删数据、盖文件之前先备份、先说清楚。
- 账号、密钥不写进文件；不替老板对外发送、发布、付款。

# Token 消耗口径（核心 0.5.5 / 个人助理 0.7.0）

按助理、项目、对话显示累计、最近 7 天和每日趋势。累计是工作台已经扫描收录的记录，不是账号终身账单；初次扫描默认只取最近 45 天改动过的文件，已收录的历史保留。需要补扫更早文件可临时设置 `PA_SCAN_DAYS=3650` 再执行 `pa-scan`。归档对话的用量参与，不受进展列表的 30 天 / 500 条限制。

Codex 按 `total_token_usage` 的累计差分计数，重复累计行不重算；缓存包含在 input 内，拆为 fresh=input-cached、cached、output。推理已经含在 output，不再额外相加。计数重置时取该条 last_token_usage（缺时用新累计）。不显示金额。Claude Code 从 message.usage 读取 input、cache_creation_input、cache_read_input、output，同一回复 id 去重；来源单列，不混成一条。没有记录不冒充零成本。统计仅用计数、编号、cwd 和已登记标题；不新增对话正文采集或保存。

助理只认花名册的常驻对话，以及派单的明确接收助理。常驻可填 `codex:<编号>`、`claude:<编号>`、Codex 链接或完整标题。派单表在原有列之外支持 `助理`（花名册名字或文件夹编号）、`对话编号`、`项目`（知识库相对路径）。示例：

| 哪天 | 什么事 | 交给谁 | 助理 | 对话编号 | 项目 |
|---|---|---|---|---|---|
| 2026-12-09 | 核对包装样品 | 青禾 | 内容-青禾 | codex:demo-task-1 | 02-项目/年货礼盒.md |

项目优先用派单的明确项目路径，其次匹配项目档案“工作文件夹”与 cwd（包含子目录，最具体目录优先）。同目录对应多个项目、多个助理争同一对话、没有登记或没有 cwd 匹配，一律“没归类”。不按对话标题含项目名或正文猜。一个对话可以各归一个助理和一个项目，两个维度不能相加。

```sh
node server/cli.ts pa-usage --by assistant --json
node server/cli.ts pa-usage --by project --json
node server/cli.ts pa-usage --by project --key '02-项目/年货礼盒.md' --json
node server/cli.ts pa-usage --by session --json
```

接口 `/api/m/pa/usage/scopes` 返回分组、未归类数及每个对话归属原因。`workbench_capabilities` 的 `pa-usage` 说明会随模块安装更新。网页助理卡、助理详情、项目详情头部和进展每行显示同一口径。

项目列表（我关注的与驾驶舱）直接显示累计和最近 7 天，来源分开；详情保留趋势。项目页全部合计含已结束项目，不受筛选影响、不含未归类对话。驾驶舱按 kb_path 精确连接，同路径去重后合计；没有记录显示“—”。我关注的可按 AI 消耗升降序，按各来源总计排序，无记录始终在末尾。

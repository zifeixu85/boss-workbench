# boss-kb 生成夹具

生成来源：boss-kb `b99a4287907fe60875d5b362752e82350ba5d633` 的 `scripts/upgrade.mjs`，2026-11-30。

- `boss-kb-standard-profile.md`：调用 `standardSections()`，逐节原样输出。
- `boss-kb-all-names-profile.md`：调用 `profileSections(plan)`，虚构项目/客户各登记四个基础小节、五种字段、名称去日期开关、可写开关；现在和下一步都映射“当前判断与下一步”。字段值均等于标准名称。
- 输出拼接规则为 `Object.entries(result).map(([title, body]) => "## " + title + "\n\n" + body + "\n").join("\n")`。表头、行序、空格没有再人工编辑。
- 源仓库只读，测试不依赖本机另一个仓库；这些文件是完整生成结果，不包含真实知识库内容。

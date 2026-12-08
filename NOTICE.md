# NOTICE

老板工作台（boss-workbench），属于「老板工作台」开源项目的一部分。
Copyright 2026 A梦 (ameng)（https://ameng.blog）

本项目按 Apache License 2.0 授权，全文见同一文件夹里的 `LICENSE`。转发、修改或二次分发时，请保留这份 NOTICE，写明出处：A梦 · https://ameng.blog · https://github.com/zifeixu85/boss-workbench 。

## 思路来源

借鉴了常见的个人工作台、看板和只读分享的做法，按“老板每天要看什么”重新组织：首页先放今天最要紧的事，客户、生意数据、内容各自一块，手机上只放打过码的只读版。没有照搬任何一家的代码或文字。

老板工作台和老板知识库 Skill（boss-kb）配套：boss-kb 帮老板把资料建成知识库，老板工作台按知识库长出工作台；没有知识库也能先搭空白版，以后再接上。

## 其他

示例里的老板、公司、客户、人名和数字全部虚构，不对应任何真实的人或机构。上线手机版用到的腾讯云开发（CloudBase）是第三方服务，以它的官方说明和收费规则为准。

## 第三方组件

工作台模板（`template/`）里的界面组件（`src/components/ui/`）由 shadcn/ui 生成，按 MIT License 使用（Copyright (c) 2023 shadcn）。模板通过 npm 引用的依赖（React、Radix UI、FullCalendar 的免费插件、Recharts、Hono、读日历订阅链接用的 ical.js〔MPL-2.0，原样引用、未修改〕等）各按其自身许可使用，见各依赖包自带的 LICENSE。

## 公众号排版（模块包 `modules/gzh`）

`modules/gzh/files/shared/gzh/` 里的 16 种公众号排版样式、摸鱼杂志版的 5 种色板、14 种代码配色和渲染代码，搬自 A梦 自己的公众号写作编辑器（同一作者，按本项目的 Apache License 2.0 一起发布）：样式数据和样式规则出自它的编辑器（v0.7.1），渲染代码参照 A梦 工作台里移植成 TypeScript 的版本。搬来时改了：解析换成模板自带的 remark；去掉了个人默认值（作者名、卡片标签、头像）和样式名里的个人名字；不带任何文风样本、示例文章或账号信息。

- 默认样式“摸鱼杂志”（moyu-green）的版式（PART 章节、全文导览、开篇金句卡、圆形编号列表等）受 甲木 × 摸鱼小李 的 gzh-design-skill（https://github.com/isjiamu/gzh-design-skill ，AGPL-3.0）启发，按它的公开效果独立实现，没有复制它的代码、模板或文字。
- 写这个编辑器时参考过 bm.md（https://github.com/miantiao-me/bm.md ）的行为（复制到公众号时图片转 data: 地址、样式写在行内），只参考做法，没有复制它的代码（bm.md 是 AGPL-3.0）。

## 配色预设

`scripts/confirm_ui/themes.json`（以及由它生成的 `scripts/confirm_ui/page/themes.js`、`template/shared/theme-presets.ts`、`template/src/styles/themes.css`）里的 15 套配色，除 Jade（松石）、Wood（原木）是本项目原有的以外，其余 13 套取自 tweakcn：

- 来源：tweakcn（https://github.com/jnsahaj/tweakcn），提交 a3b47b37cba97dd637de517aab52c45ec0f83456（2026-12-01 取）。预设在 `utils/theme-presets.ts`；Default 取自 `config/theme.ts`；阴影按 `utils/shadows.ts` 的公式算出几级。
- 许可：Apache License 2.0（tweakcn 仓库根目录的 LICENSE；仓库没有另附 NOTICE 文件，LICENSE 里也没写具体的版权行）。版权归 tweakcn 的作者和贡献者（仓库所有者 jnsahaj）。
- 用到的预设：Default、Modern Minimal、Amber Minimal、Caffeine、Catppuccin、Nature、Ocean Breeze、Graphite、Clean Slate、Mocha Mousse、Vintage Paper、Soft Pop、Mono（浅色、深色两份都用）。其中 Catppuccin 预设本身改编自 Catppuccin 配色（MIT License，https://github.com/catppuccin/catppuccin）。带别人品牌名的预设（Claude、Vercel、Supabase、Twitter、T3 Chat、Doom 64）没用。
- 改动：用了颜色、圆角、阴影、间距、字距；颜色统一换算成 #rrggbb；字体不加载，只按倾向换成系统字体（等宽的换成系统等宽字体，其余照旧用黑体）；为了让正文、次要文字、按钮文字、写在强调底色上的正文和底色的对比度过 WCAG AA（4.5:1），个别颜色调深或调浅过，每套改了哪几个写在 `themes.json` 该套的 `adjusted` 里。

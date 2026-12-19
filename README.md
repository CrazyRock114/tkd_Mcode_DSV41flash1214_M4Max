# 太极竞技场 TAEGEUK ARENA

依据国技院品势动作标准与 WT 2026 竞赛规则打造的 3D 跆拳道品势与实战教学游戏。纯前端单页应用（Three.js + Vite），进度保存在浏览器 localStorage，无需登录、无后端。

> **非官方声明**：本作是独立教学练习作品，不是国技院（Kukkiwon）或 World Taekwondo（WT）的官方产品。游戏内的段位、考级、每日任务与「游戏内成就证书」均为游戏机制，**不是**官方段位 / 级位证书。3D 动作演示为依据公开资料交叉整理的教学近似，不是官方影像或逐帧标准；黑带品势为原位序列演示。

## 快速开始

环境：Node.js（本机验证 v24.14.1；Vite 7 要求 Node.js 20.19+ 或 22.12+）与 npm。

```bash
npm install          # 安装依赖（仅 three + vite）
npm run dev          # 本地开发服务器 http://127.0.0.1:5173
npm test             # Node 内置测试（node --test），当前 116 项 / 15 个文件
npm run build:check  # 仅构建检查（输出到 /tmp/taekwondo-build-check，不污染工作区）
npm run build        # 生产构建 → dist/
npm run preview      # 本地预览生产构建 http://127.0.0.1:4173
```

## 功能一览

- **道场大厅**：3D 道场首页与训练入口。
- **品势修行**：18 套品势 = 基本动作（`basic`，本作自编入门组合）+ 太极一至八章 + 高丽、金刚、太白、平原、十进、地跆、天拳、汉水、一如。含 3D 教学演示、节奏演武评分、动作要诀与知识卡；核心技法「四阶段要点」（蓄势 / 转体发力 / 击打定格 / 回收复位，30 技，标注「教学要点（非官方原文）」）+ 韩语朗读（浏览器 `speechSynthesis`，点击按钮触发）；17 套官方品势知识卡附国技院官方频道视频**外链**（懒加载缩略图 + 新窗口打开 YouTube，本页不嵌入播放器，无 iframe）。
- **训练考级**：白带 10 级至黑带九段共 19 级（10 级 + 9 段，含中间夹花色带），9 个科目（腿法、步伐、格挡、品势、理论、柔韧、体能、礼仪、实战），全部通过后晋升；考级首页与考核说明页提供四阶段要点讲解。
- **实战竞技**：三局制 / 黄金局 / 考核赛；AI 难度 LV.1–LV.5，LV.1 命中精度 `accuracy=0.48`（游戏参数）；HUD 终局冻结显示「终了 / 比赛结束」；命中连击窗口 1.8 s，连段统计只计腿法技。
- **回放复盘**：由回放事件推导连击 / 连段与出招统计；单场录像写入 sessionStorage 前压缩至 ≤ 300 KB（优先抽稀帧，其次按优先级丢弃事件，不修改原对象，`meta.trimmed` 记录压缩信息并在复盘页显示说明）。
- **规则馆**：WT 竞赛规则（2026-06-01 生效）与 WT Poomsae（2024-09-30）摘要卡片，每条附 `research/` 行号引用与核验日期；判罚情境测验；答对可计入每日任务（同一道题当日只计 1 次）。
- **我的道场**：段位、XP、每日任务（节奏演武 / 实战 / 规则馆答对 3 道不同题；本地时间 0 点重置，每项每日可领一次 XP）、游戏内成就证书（固定标注「游戏内成就 · 非官方段位」，编号 `TKD-段位-晋升次数-签发日期`，不含 XP）、设置（音效、音乐、画质等）。

## 规则与资料出处

- **WT 竞赛规则**：World Taekwondo Competition Rules & Interpretation（版本 `WT 2026-06-01`，2026-06-01 生效），`research/wt_rules_2026-06.pdf` 及文本提取 `research/wt_rules_2026-06.txt`；补充参考 `research/wt_canada_guide_2026-09.pdf` / `.txt`（Taekwondo Canada 指南）。规则卡片与题库中的 `ref` 指向本地文本行号范围，可逐条回查。
- **WT 品势规则**：WT Poomsae Competition Rules & Interpretation（版本 `WT Poomsae 2024-09-30`，2024-09-30 生效），经 Taekwondo Compendium 转载的二手来源；条款号未与官方 PDF 核对，应用内已如实标注。
- **品势动作与术语**：`research/` 下品势研究资料；3D 演示为公开资料交叉整理的教学近似。
- **国技院官方视频外链**：`src/data/kukkiwon-videos.js`，17 条外链于 2026-12-17 用 YouTube oEmbed 接口逐条校验（HTTP 200、`type=video`、频道 `@kukkiwonpr`、标题与品势韩文名一致），原始响应存档于 `verification/kukkiwon-oembed-2026-12-17.json`（17/17 通过，失败项为空）。复验命令：`node scripts/verify-kukkiwon-oembed.mjs --write`（需访问外网）。外链与缩略图需可访问 YouTube / i.ytimg.com；**中国大陆网络可达性未实测**，无法访问不影响页内其他内容。

## 测试与校验

- `npm test` 运行全部 Node 单元测试（`node --test`，15 个文件 116 项）：规则数据与引用、AI 平衡、考级门禁、自动画质、品势动画与骨架、战局规则、回放事件推导与压缩、每日任务（不同题号去重）、证书数据、品势外链与 oEmbed 存档一致性、四阶段要点与朗读降级、部署元数据红线等。
- `node scripts/verify-kukkiwon-oembed.mjs --write` 需外网，未包含在 `npm test` 中。
- 变异检查（故意改坏实现验证断言会变红）在 `/tmp` 副本上执行，脚本不随仓库分发。
- 浏览器层检查（Chrome，本地 `vite preview` / dev server）为人工 + 临时脚本，不随仓库分发；仓库内没有自动化浏览器 E2E。

## 性能与资源预算

最近一次本地构建（2026-12-19，Vite 7.3.8，`npm run build`）；带哈希的资源名随构建变化，重新构建后以新文件为准：

- 产物：`dist/` 总计 1,354,640 B（≈1.35 MB）。JS 共 5 个 chunk，原始大小最大 486,047 B（< 500 kB 告警线），gzip 合计 304,706 B：`index` 167,759 B · `three` 78,436 B · `three-core` 51,477 B · `postprocessing` 4,429 B · `three-addons` 2,605 B；CSS 131,630 B（gzip 26,039 B）；`index.html` 8,098 B（gzip 2.58 kB）；`og-image.png` 187,602 B；`sitemap.xml` 619 B；`llms.txt` 1,090 B；`robots.txt` 95 B。
- 说明：2026-12-19 把 `og:url` / `og:image` / `twitter:image` / `sitemap.xml` / `robots.txt` 的占位域名替换为线上 Vercel 域名后，`index.html` 增加 74 B、`sitemap.xml` 与 `robots.txt` 同步变化；下方 FCP / 首屏负载为 2026-12-18 构建（`index.html` 8,024 B / gzip 2,572 B）的实测值，未在该次元数据替换后重测。
- 未调高 `chunkSizeWarningLimit`（保持 Vite 默认 500 kB 告警线）。
- 首屏请求（无节流实测，1365×768）：6 个同源资源，编码后负载合计 333,317 B（JS gzip 304,706 B + CSS 26,039 B + HTML 2,572 B），浏览器统计总传输 335,417 B（含响应头）。**外部请求 0**；FontFace 0（CSS 无 `@font-face`、无外部字体、无 `@import`）。国技院视频缩略图只在打开对应品势知识卡并滚动到可见区域后才请求 `i.ytimg.com`（1 条）。
- 渲染阻塞资源：HTML + 1 个样式表（约 28.6 kB gzip）；5 个 JS 模块为 `type="module"`（deferred）+ `modulepreload`，不阻塞渲染。
- **FCP 实测（Chrome DevTools 协议 Slow 4G 模拟，本地 `vite preview`）**：
  - 桌面 1365×768、CPU 1×：**1,852 ms**
  - 移动 390×844×2、CPU 4×：**1,872 ms**
  - 均**未达** 1.5 s 目标，如实记录。瓶颈是渲染阻塞的样式表（131.6 kB / gzip 26 KB）在 Slow 4G 下与 5 个 JS 模块共享带宽，CSS 约 1.80–1.82 s 才完成，随后才触发 FCP；无节流本机基线 FCP 为 128 ms（TTFB 9.5 ms，load 426.8 ms）。
  - 未实施的候选优化（仅评估）：内联启动屏关键 CSS 并把主样式表改为异步加载（预计 FCP 可降至 TTFB + 少量解析时间，但需调整构建/启动流程并重新验证，本轮未做）。
- 页面级懒加载评估（未实施）：当前 5 个 chunk 均低于 500 kB 告警线，首屏 JS gzip ≈ 305 kB；若把 `src/ui/*` 各视图改为按路由动态导入，可进一步减少首屏 JS，但需要重构路由挂载（当前为静态导入）并增加视图加载态，本轮不做。
- 局限：以上为本地 `vite preview` + Chrome CDP 模拟数据；真实公网、真机与其它浏览器未测。

## 部署清单（已在 Vercel 上线）

线上地址：**https://tkd-mcode-dsv41flash1214-m4max.vercel.app**（2026-12-19 部署；Vercel 项目 `paul89114-9157s-projects/tkd-mcode-dsv41flash1214-m4max`，已关联 GitHub 仓库 `CrazyRock114/tkd_Mcode_DSV41flash1214_M4Max` 的 `main` 分支；平台构建 Vite 7.3.8 / Node.js 26.x）。

1. 构建：`npm ci && npm test && npm run build`，发布 `dist/` 目录到任意 HTTPS 静态托管。
2. 路由：本作使用 hash 路由（`#/home` 等），服务器无需 rewrite 也能工作。`vercel.json` 中的 `rewrites` 仅匹配无扩展名路径，不会吞掉 `robots.txt`、`llms.txt`、`sitemap.xml`、`og-image.png` 及 `assets/*` 等静态文件（线上已实测，见第 4 条）；其他平台请按等价规则配置。
3. 域名相关元数据：`index.html` 的 `og:url` / `og:image` / `twitter:image`、`public/sitemap.xml` 的 `<loc>`、`public/robots.txt` 的 `Sitemap:` 均已指向上述 Vercel 生产域名。若绑定自定义域名，这三处需同步替换。
4. 静态文件核对（2026-12-19 对线上生产域名逐条 curl 实测）：
   - `/` → 200 `text/html; charset=utf-8`；`/unknown/route` → 200 `text/html`，内容与 `/` 一致（rewrite 生效，静态文件未被吞）。
   - `/robots.txt` → 200 `text/plain`；`/llms.txt` → 200 `text/plain`；`/sitemap.xml` → 200 `application/xml`；`/og-image.png` → 200 `image/png`（187,602 B）。
   - `/assets/index-ck97i6Nc.js` → 200 `application/javascript`（486,047 B），`Cache-Control: public, max-age=31536000, immutable`。
5. 线上响应头（`vercel.json` 配置 + 平台默认）：
   - `X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`、`Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`、`X-Frame-Options: SAMEORIGIN`
   - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://i.ytimg.com; font-src 'self'; connect-src 'self'; media-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'`
   - `/assets/*`：`Cache-Control: public, max-age=31536000, immutable`（带哈希文件名）
   - 平台另自动附加 `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` 与 `Access-Control-Allow-Origin: *`；后者是 Vercel 对静态响应的默认头，不在 `vercel.json` 配置中（配置未设置 CORS 头）。站点为公开静态资源、无凭据接口，接受该默认头。
6. 线上验证状态（2026-12-19）：
   - 已验证：上述线上 curl 结果；GitHub Actions CI 已实际运行；Chrome（1440×900，无节流，单次采样）实际打开线上首页——标题与 3D 场景渲染正常，6 个 hash 路由（`#/home`、`#/poomsae`、`#/train`、`#/sparring`、`#/rules`、`#/profile`）均正常切换并有对应标题，控制台 0 条消息，外部请求 0，真实网络 FCP 2,844 ms。
   - 未验证：线上的具体交互流程（点击开始考核、对练出招、韩语朗读、视频外链打开等）只在本地 `vite preview` 测过，未在公网站点上逐项重跑；线上 Slow 4G 模拟 FCP 未重测（下方性能数据仍为本地 `vite preview` 模拟）；Safari / Firefox / 真机未测。
   - CI 记录：`.github/workflows/ci.yml` 在 2026-12-19 首次推送后自动触发，Unit tests 步骤失败——`test/deploy.test.mjs` 断言了未入库的内部审计文档 `AUDIT_REPORT_2026-12-17.md`（已被 `.gitignore` 排除），已移除该断言并改为断言 robots 的 `Sitemap:` 行；第二次运行（提交 `78df248`）Unit tests 与 Production build check 全部通过（25 s）。

## 项目结构

```
index.html                  单页入口（OG/Twitter 元数据指向线上绝对 URL）
vite.config.js              Vite 构建配置（three 分包；不设 chunkSizeWarningLimit）
vercel.json                 Vercel 部署配置（SPA rewrite + 安全头 + 静态资源缓存；已在线上验证）
LICENSE                     MIT 许可证（原创代码与内容；第三方资料除外）
.gitignore                  排除依赖、构建产物、.vercel / .env*、第三方研究资料与内部文档
public/                     静态资源：robots.txt（含 Sitemap）、llms.txt、sitemap.xml、og-image.png
src/
  main.js                   启动、hash 路由、场景切换、自动画质接入
  styles.css                全局样式（含响应式）
  data/                     品势、段位与考级方案、规则、30 技四阶段要点、官方视频外链数据
  engine/                   Three.js 渲染、角色与骨架、品势动画、道场、后处理、画质策略
  game/                     进度与每日任务、成就证书、实战规则、回放事件推导与压缩、HUD、音频
  ui/                       页面与组件（首页、品势、训练考级、实战、规则馆、我的道场、复盘等）
test/                       node:test 单元测试（*.test.mjs）
scripts/                    校验脚本（verify-kukkiwon-oembed.mjs）
verification/               校验原始存档（kukkiwon-oembed-2026-12-17.json）
research/                   公开仓库仅含 research/wt_rules_2026-06.txt（规则原文测试夹具）；其余第三方研究资料已被 .gitignore 排除，不随仓库分发
preview/                    本地历史预览截图（已被 .gitignore 排除，不随仓库分发）
AUDIT_REPORT_2026-12-17.md / DEV_AGENT_REFERENCE_2026-12-17.md / THIRD_PARTY_REVIEW_NeonExtraSwarm_2026-12-17.md
                            本地内部审计 / 参考 / 评审文档（已被 .gitignore 排除，不随仓库分发）
.github/workflows/ci.yml    CI 工作流（已在 GitHub Actions 实际运行）
```

## 已知限制与未验证项

- **3D 动作**：为公开资料交叉整理的教学近似；黑带品势为原位序列演示；不是官方动作捕捉或逐帧标准，关节细节仍有近似空间。
- **官方视频**：知识卡里的国技院视频是 YouTube 外链（新窗口打开，不嵌入播放器），不是本作动画的同步对照；视频内容未逐帧核对；需可访问 YouTube / i.ytimg.com，中国大陆可达性未实测。
- **韩语朗读**：依赖浏览器 `speechSynthesis`（`ko-KR`）；无语音环境静默降级、不会报错；未真人听测发音质量。
- **游戏机制**：段位、考级、每日任务、成就证书均为游戏内机制，不代表国技院 / WT 官方段位或证书；AI LV.1 的 `accuracy=0.48` 是游戏参数，不是人体测量数据。
- **数据存储**：进度 / 设置 / 每日任务保存在本地浏览器 localStorage，回放保存在 sessionStorage；清除站点数据会丢失；无跨设备同步。
- **回放压缩**：超过 300 KB 时抽稀帧并丢弃部分低优先级事件（`meta.trimmed` 标记；关键得分 / 回合事件保留，部分统计由补偿逻辑补回）。
- **浏览器支持**：需要支持 ES Modules 与 WebGL 的现代浏览器；仅 Chrome（macOS）实测，Safari / Firefox / iOS / Android 真机未验证。
- **性能**：Slow 4G 模拟 FCP 约 1.85–1.87 s（本地 `vite preview` + Chrome CDP），未达 1.5 s 目标；线上真实网络（本机出网、无节流、单次采样）FCP 2,844 ms，同样未达 1.5 s 目标；真机未测。
- **部署与 CI**：已发布到 Vercel（`https://tkd-mcode-dsv41flash1214-m4max.vercel.app`，2026-12-19）；线上做了 curl 级验证（静态文件 / rewrite / 响应头 / 缓存头）与一次 Chrome 冒烟（首页 + 6 个路由渲染、0 控制台消息、0 外部请求、真实网络 FCP 2,844 ms 单次采样），未在线上逐项重跑具体交互流程；GitHub Actions CI 已实际运行（首次失败原因与修正见「部署清单」第 6 条）。
- **测试**：Node 单元测试为主，无自动化浏览器 E2E；变异检查在 `/tmp` 副本执行，脚本未随仓库分发。

## 国际化（i18n）评估（仅评估，未实施）

- **现状**：界面文案为中文硬编码，无 i18n 框架与语言切换；`src/` 下 40 个 js/css 文件中有 30 个含中文（约 1,468 行含中文，含注释）。部分数据已带英 / 韩字段（如 `tech-points.js` 的 `en`、`poomsae.js` 术语的 `en` / `ko`、韩文标题 `lang="ko"`）。
- **范围**：`src/ui/*` 的导航、按钮、提示、toast、aria-label；`src/data/*` 的规则、考级方案、要点等中文数据；`index.html` 元数据、分享图、`sitemap.xml`、README 等站外文本；以及断言中文字面量的单元测试。
- **成本与风险**：
  - 需抽取文案表 + 语言切换 + 缺失回退；跆拳道术语（中 / 韩 / 英）需专业校对，不能直译。
  - 英文等更长文案需要回归移动端（390 宽）布局；现有 CSS 以中文短文案排版。
  - 多处测试断言中文原文（`daily` / `tech-points` / `replay-events` / `rules` / `deploy` 等），需改为 key 断言或同步更新，改造成本不低。
  - 约束：不引入外部字体、不加新依赖；韩文依赖系统字体回退；元数据与分享图需按语言拆分或保持单语。
- **结论**：本轮不实施。若后续要做，建议先做界面骨架 + 设置页语言切换（默认 zh，次选 en），数据层保留中 / 韩术语对照逐步迁移，避免一次性全量替换。

## 许可证

代码与原创内容采用 [MIT License](LICENSE)（`Copyright (c) 2026 石头`）。

- **覆盖范围**：本仓库中的原创源代码、测试、脚本、原创界面文案与教学数据及文档。
- **不覆盖**：`research/` 中的第三方研究资料（World Taekwondo / Taekwondo Canada 规则原文与指南、Kukkiwon 页面、Snapkick 等第三方页面与图表，版权归各自权利人）。例外：`research/wt_rules_2026-06.txt` 因被 `test/rules.test.mjs` 用作条款行号回查夹具而保留在公开仓库中，该文件同样不属于 MIT 许可范围。
- 公开仓库时 `.gitignore` 默认排除 `research/` 其余资料、`preview/`、`node_modules/`、`dist/` 与三份内部审计 / 评审文档。
- **第三方依赖**：three.js（MIT，Copyright © 2010-2025 three.js authors）与 Vite（MIT）；再分发构建产物时请保留其版权与许可声明。
- **商标与非官方声明**：Kukkiwon、World Taekwondo 等名称与标识归各自权利人；本项目为非官方教学游戏，未获其认可或授权。

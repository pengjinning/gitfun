# gitfun

[github trending](https://github.com/trending) 数据有限，gitfun 收集归类整理，更多好玩、好用、有趣的 github repositories，整理成网站，方便浏览。

## 是什么

一个静态站点，**定期同步 GitHub Trending** 并把每次抓取的快照归档下来，这样你不仅能看到今天的热门项目，还能回看任意一天的榜单。

- **三栏浏览**：顶部导航下方一行全宽搜索框；下方左侧是时间窗（今天 / 本周 / 本月）、语言和 topics 快速过滤，中间是列表（顶部排序 + 计数）或项目详情，右侧显示同语言、同 topics 的同类项目
- **项目详情**：topics、README 摘要、许可、issues、主页、最近更新时间（抓取时从 GitHub API 补充）
- **搜索 GitHub**：搜索框左侧切换「本榜 / GitHub」，GitHub 模式下回车搜全站仓库（按 stars 排序，新窗口打开）
- **最近搜索**：右栏空闲时显示最近的 GitHub 搜索 / topic，点击重放、可单条删除或清空（存 localStorage）
- **按 topic 探索**：详情页点任意 topic，右栏实时切换为 GitHub 上带该 topic 的仓库（Search API `topic:xxx`，按 stars 排序）
- **历史归档**：每次同步都保留。首页左栏「日期」组直接点任意一天跳到该日榜单（不用先进归档页），归档页同样能切日期和语言
- **RSS 订阅**：[`/rss.xml`](https://pengjinning.github.io/gitfun/rss.xml)
- 站内搜索 + 按 stars / 涨幅排序，全在客户端完成，页面依然是纯静态
- **登录 + 收藏 + 浏览记录**：手机号短信登录（复用良师宝 / bytedesk 账号体系），收藏跨设备同步，浏览记录本地保存
- **中英双语**：右上角切换 简体中文 / English。仓库描述在抓取时用免费翻译接口译成中文，英文原文保留；UI 文案跟随切换，选择记在 localStorage
- 深色模式自适应

线上地址：<https://pengjinning.github.io/gitfun>

## 技术栈

| 层 | 选型 |
| --- | --- |
| 框架 | [Astro 7](https://astro.build)（静态输出）+ [React 19](https://react.dev) islands |
| 样式 | [Tailwind CSS v4](https://tailwindcss.com)（`@tailwindcss/vite`） |
| 抓取 | Node 脚本 + [cheerio](https://cheerio.js.org) 解析 `github.com/trending` |
| 包管理 | pnpm |
| 部署 | GitHub Actions → GitHub Pages |

## 数据流

```text
GitHub Actions (cron 每 6 小时)
  └─ pnpm crawl
       ├─ 1. 抓取 github.com/trending?since=daily|weekly|monthly[&language=…]
       │     ↓ 失败则回退
       │     GitHub Search API（按创建时间 + stars 近似）
       │     ↓
       │   src/data/trending/<YYYY-MM-DD>/<period>[.<lang>].json
       │
       └─ 2. 对本轮出现的所有仓库去重后调 GitHub REST API 补充元数据
             （topics / README / license / issues / 主页 …）
             ↓ 增量：24h 内抓过的跳过
           src/data/details/<owner>/<name>.json
            ↓ git commit 回仓库（保留历史）
       pnpm build → dist/ → GitHub Pages
```

**榜单数据**有两种来源，归一化成同一个 `Snapshot` 结构（见 [`src/lib/types.ts`](src/lib/types.ts)）。优先级是 **抓取 trending 页面 > Search API**：前者才是真正的 trending（包含「今日新增 stars」），后者只是近似（没有涨幅数据，页面会标注「API 近似数据」）。

**详情数据**（`RepoDetails`）是独立的一层：同一个仓库可能出现在今日 / 本周 / 本月 / 各语言榜单里，但 details 只存一份、按 `owner/name` 复用，所以 36 个快照去重后大约只需 enrich 200 个仓库。带 `GITHUB_TOKEN` 时限额 5000 次/小时（每仓库 2 次请求），绰绰有余；没有 token 时匿名限额只有 60 次/小时，脚本会在剩余额度不足时自动停止，等下次定时任务继续增量补齐。

**翻译**只针对仓库描述（`description`），在 crawl 时完成并写进 details JSON，所以站点依然零客户端请求。接口优先级：Google 非官方端点（`translate.googleapis.com`，免费无 key，质量最好）→ 失败回退 MyMemory（正式免费 API，匿名每天 5000 字符）。任一失败都只让该条保持英文，不影响页面。每次请求 8 秒超时，Google 一旦不通后续直接走 MyMemory。用 `TRANSLATE_PROVIDER=google|mymemory|both` 覆盖默认的 `both`。本地若访问不了 Google 会自动落到 MyMemory；GitHub Actions 的 runner 在海外，走 Google。

**登录与收藏**复用良师宝 / bytedesk 后端，不需要任何服务器改动：
- 登录走 `POST /kaptcha/api/v1/get` → `/auth/v1/send/mobile` → `/auth/v1/login/mobile`，返回 30 天 JWT。`platform` 用 `LIANGSHIBAO`，和良师宝 App 共享账号（良师宝网页用 `BYTEDESK`，是另一个池）。本地 dev 默认连 `127.0.0.1:9003`，生产构建连 `api.weiyuai.cn`，可用 `PUBLIC_API_BASE_URL` 覆盖。
- 收藏走通用的 `/api/liangshibao/v1/sync/upload`，服务端对 key 内容透明，所以直接存 `owner/repo`。**合并规则是带时间戳的 LWW**（`{added:{id:ts}, removed:{id:ts}}`），不是良师宝的取并集——这样在一台设备取消收藏，合并到另一台也是取消状态。未登录时收藏照常，只是不上传。
- 浏览记录仅本地（`gitfun_web_history`，最多 100 条），不占服务端单 key 64KB 配额。
- `/favorites/` 和 `/history/` 通过构建时生成的 `/repo-index.json`（419 个仓库，gzip 55KB）把 ID 解析成卡片，不进 sitemap。

**GitHub 搜索**（关键词 + topic）在浏览器里直接匿名调 `api.github.com/search/repositories?q=topic:xxx`，匿名限额 10 次/分钟；结果在 localStorage 缓存 24 小时（最多 60 个 topic），限流时读 `Retry-After` 显示剩余秒数。

**同类项目**在浏览器里实时计算：同语言 +2 分，每个共享 topic +3 分，再按 topics 的 Jaccard 相似度加权；topics 缺失时退回到描述文本的词重叠。同一 owner 的项目会被轻微降权，避免一个组织霸占整列。

### 目录结构

```text
scripts/fetch-trending.ts   # 抓取入口（CLI）：crawl → enrich → 写索引
src/lib/
  trending.ts               # 抓取器 + Search API 回退
  enrich.ts                 # GitHub REST API 补充元数据 + README 摘要提取
  translate.ts              # 描述翻译：Google 非官方端点 → MyMemory 回退
  translatePass.ts          # 翻译结果写回 details 缓存（增量）
  i18n.ts                   # UI 文案字典（zh / en），Astro 与 React 共用
  useLocale.ts              # 客户端 locale 状态：localStorage + 跨 island 事件
  githubTopic.ts            # 浏览器端 GitHub 搜索：关键词 + topic（匿名、缓存、限流处理）
  recentSearches.ts         # 最近搜索历史（localStorage，最多 12 条）
  auth.ts                   # 登录（图形验证码 → 短信 → JWT）+ KV 同步 API 客户端
  userData.ts               # 收藏（LWW 合并 + 云同步）、浏览记录（本地）、变更订阅
  similar.ts                # 「同类项目」打分（纯函数，构建/客户端共用）
  storage.ts                # 快照 & details 读写、latest.json 索引
  load.ts                   # 构建时用 import.meta.glob 读取 JSON，合并 details
  repoItem.ts               # 传给 island 的仓库类型
src/components/
  RepoExplorer.tsx          # 三栏布局 island（全宽搜索 / 状态 / 过滤 / 选中项）
  FilterSidebar.tsx          # 左栏：时间窗导航、语言 & topics chips
  RepoListRow.tsx            # 中栏列表行
  RepoDetailPanel.tsx       # 中栏详情（选中后原地替换列表）
  SimilarPanel.tsx           # 右栏同类项目
  LocaleToggle.tsx           # 导航右侧 简体中文 / English 切换，同时替换 [data-i18n] 静态文案
  LoginButton.tsx            # 登录弹窗（手机号 + 图形验证码 + 短信码）、账号信息、退出
  FavoriteButton.tsx         # ★ 收藏切换，列表行 / 详情 / 收藏页共用
  UserRepoList.tsx           # /favorites 与 /history 的列表 island
  PeriodPage.astro           # 今日/本周/本月 页面（共用），把时间窗链接传给 island
src/pages/
  index.astro               # / → 今日
  [period]/                 # /daily /weekly /monthly；/lang/<slug> 仍作为深链接保留
  archive/                  # /archive 及 /archive/<date>/<slug>
  favorites.astro           # /favorites 我的收藏
  history.astro             # /history 浏览记录
  repo-index.json.ts        # 全量仓库索引（构建时生成，供上面两页解析 ID）
  rss.xml.ts                # RSS
src/data/
  trending/<date>/*.json    # 每次抓取的快照
  details/<owner>/<name>.json # 仓库元数据缓存（24h 滚动刷新）+ 描述的中文翻译
```

## 本地开发

```bash
pnpm install
pnpm dev          # http://localhost:4321/gitfun
```

### 手动抓取

```bash
pnpm crawl                                   # 全部 period × (全部语言 + 精选语言) + enrich
pnpm crawl --period=daily --language=python  # 只抓某一个
pnpm crawl --no-enrich                       # 只抓榜单，跳过 GitHub API 补充
pnpm crawl --no-translate                    # 跳过描述翻译
pnpm crawl --dry-run                         # 只打印，不写文件
```

环境变量 `GITHUB_TOKEN`：**本地跑 enrich 强烈建议设置**。匿名限额 60 次/小时，只够 enrich 二十来个仓库；脚本会在额度不足时自动停止，不会报错。GitHub Actions 里会自动注入（5000 次/小时）。

### 构建与检查

```bash
pnpm check         # astro check（类型检查）
pnpm build         # 产出 dist/
pnpm preview       # 本地预览构建结果
```

## 定时同步

工作流定义在 [`.github/workflows/sync-trending.yml`](.github/workflows/sync-trending.yml)：

- **触发**：cron `0 */6 * * *`（每 6 小时，UTC）、手动 `workflow_dispatch`、以及推送到 `main` 且改动源码时
- **流程**：`crawl` → 把 `src/data` 的变更提交回仓库（带 `[skip ci]` 防止循环触发）→ `astro check` → `astro build` → 部署 Pages
- **防抖**：`push` 事件只有在最近一次快照超过 6 小时才会真的重新抓取

### 启用 GitHub Pages

仓库 **Settings → Pages → Source** 选择 **GitHub Actions**（而不是「Deploy from a branch」），否则 `deploy-pages` 这一步会失败。第一次推送后工作流会自动跑起来。

## 目标 / Roadmap

见 [TODO.md](TODO.md)。

## License

[MIT](LICENSE)

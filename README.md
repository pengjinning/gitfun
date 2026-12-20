# gitfun

[github trending](https://github.com/trending) 数据有限，gitfun 收集归类整理，更多好玩、好用、有趣的 github repositories，整理成网站，方便浏览。

## 是什么

一个静态站点，**定期同步 GitHub Trending** 并把每次抓取的快照归档下来，这样你不仅能看到今天的热门项目，还能回看任意一天的榜单。

- **今日 / 本周 / 本月** 三个时间窗
- **三栏浏览**：左侧按语言 / topic 快速过滤（纯客户端，作用于当前榜单），中间顶部一行搜索 + 排序 + 计数，下方是列表或项目详情，右侧显示同语言、同 topics 的同类项目
- **项目详情**：topics、README 摘要、许可、issues、主页、最近更新时间（抓取时从 GitHub API 补充）
- **历史归档**：每次同步都保留，按日期浏览
- **RSS 订阅**：[`/rss.xml`](https://pengjinning.github.io/gitfun/rss.xml)
- 站内搜索 + 按 stars / 涨幅排序，全在客户端完成，页面依然是纯静态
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

**同类项目**在浏览器里实时计算：同语言 +2 分，每个共享 topic +3 分，再按 topics 的 Jaccard 相似度加权；topics 缺失时退回到描述文本的词重叠。同一 owner 的项目会被轻微降权，避免一个组织霸占整列。

### 目录结构

```text
scripts/fetch-trending.ts   # 抓取入口（CLI）：crawl → enrich → 写索引
src/lib/
  trending.ts               # 抓取器 + Search API 回退
  enrich.ts                 # GitHub REST API 补充元数据 + README 摘要提取
  similar.ts                # 「同类项目」打分（纯函数，构建/客户端共用）
  storage.ts                # 快照 & details 读写、latest.json 索引
  load.ts                   # 构建时用 import.meta.glob 读取 JSON，合并 details
  repoItem.ts               # 传给 island 的仓库类型
src/components/
  RepoExplorer.tsx          # 三栏布局 island（状态 / 过滤 / 选中项 / 中栏工具条）
  FilterSidebar.tsx          # 左栏：语言 & topic chips
  RepoListRow.tsx            # 中栏列表行
  RepoDetailPanel.tsx       # 中栏详情（选中后原地替换列表）
  SimilarPanel.tsx           # 右栏同类项目
  PeriodPage.astro          # 今日/本周/本月 页面（共用）
  PeriodTabs.astro          # 顶部时间窗 tab
src/pages/
  index.astro               # / → 今日
  [period]/                 # /daily /weekly /monthly；/lang/<slug> 仍作为深链接保留
  archive/                  # /archive 及 /archive/<date>/<slug>
  rss.xml.ts                # RSS
src/data/
  trending/<date>/*.json    # 每次抓取的快照
  details/<owner>/<name>.json # 仓库元数据缓存（24h 滚动刷新）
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

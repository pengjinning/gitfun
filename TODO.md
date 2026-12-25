# TODO

- [x] 使用 astro + react 框架 帮我生成静态网站，用于定期同步 [github trending](https://github.com/trending) 数据
  - [x] Astro 7 + React 19 + Tailwind v4 脚手架
  - [x] 抓取 `github.com/trending`（cheerio）+ Search API 回退
  - [x] 今日 / 本周 / 本月 + 按语言筛选 + 历史归档
  - [x] RSS 订阅
  - [x] GitHub Actions：每 6 小时抓取 → 提交 JSON → 构建部署 Pages
  - [x] 在仓库 Settings → Pages 里把 Source 切到 **GitHub Actions**
  - [x] 首次推送后到 Actions 页面确认工作流跑通 — 已上线 <https://pengjinning.github.io/gitfun/>
  - [x] 页面分三栏，左侧用于快速过滤，中间显示项目列表或项目详情，右侧显示同类项目
    - [x] 抓取时用 GitHub API 补充 topics / README / license 等（增量、24h 缓存、限额保护）
    - [x] 同类项目：同语言 + 共享 topics 打分，topics 缺失时退回描述词重叠
    - [x] 详情在中间栏原地展开，Esc / 返回按钮回到列表，右栏可链式跳转
    - [x] 时间窗（今天/本周/本月）、语言、topics 全部收进左栏；topics 默认展开
    - [x] 去掉页面顶部标题；数据更新时间移到 footer（归档页附带日期上下文）
    - [x] 搜索框移到三列上方、导航下方，全宽
- [x] 希望将gitfun作为 [良师宝](/Users/ningjinpeng/Desktop/Git/Github/private/bytedesk-mobile/liangshibao/web) 的一个子文件夹模块，访问路径为 <https://liangshibao.com/gitfun>，并在 [良师宝](/Users/ningjinpeng/Desktop/Git/Github/private/bytedesk-mobile/liangshibao/web) 上方导航和banner中增加链接，参考其 liangshibao/web/cicd 中脚本在当前gitfun创建cicd文件和脚本，将 gitfun 编译上传到liangshibao服务器
- [x] 是否支持通过免费的翻译接口，将英语翻译成中文，并同时保留原先语言，并在导航右上角支持切换语言。支持简体中文和英语
  - [x] 抓取时翻译描述：Google 非官方端点优先，MyMemory 回退；失败保持英文不影响页面
  - [x] 导航右上角 简体中文 / English 切换，UI 文案跟随，选择存 localStorage
  - [x] 中文模式下详情面板同时显示译文和英文原文；英文模式回到原文
- [x] 底部更新时间显示为：本页数据更新于 2026-12-20 10:58 UTC，能否修改为显示 北京时间 — 已改为 Asia/Shanghai，标注「北京时间」/「Beijing time」，`<time datetime>` 保留 ISO 原值
- [x] 参考 [良师宝](/Users/ningjinpeng/Desktop/Git/Github/private/bytedesk-mobile/liangshibao/web) 中 登录 和 收藏功能，在 gitfun 中增加 登录、收藏、浏览记录等功能，[服务器代码](/Users/ningjinpeng/Desktop/Git/Github/private/bytedesk-main/projects/liangshibao) 测试地址 <http://127.0.0.1:9003> 线上服务器地址: <https://api.weiyuai.cn>
  - [x] 登录：图形验证码 → 短信 → JWT，platform=LIANGSHIBAO，无需改服务器
  - [x] 收藏：owner/repo 存 KV sync，LWW 合并（修掉良师宝并集合并导致取消收藏不同步的问题）
  - [x] 浏览记录：仅本地，最多 100 条
  - [x] /favorites、/history 页面，通过 /repo-index.json 解析
  - [x] 真机走一遍完整登录（需要真实短信）
  - [x] 当在某个仓库详情页面中，点击相应tag，应该在右侧列显示被点击tag相应仓库，github是否支持根据tag拉取仓库列表的接口？
  - [x] GitHub Search API 支持 `topic:xxx`（匿名 10 次/分钟），点 topic 右栏实时切换为该 topic 的仓库，可返回同类项目
  - [x] 顶部导航中没有发现浏览记录菜单 — 已加
- [x] 当前搜索框仅支持搜索本地数据，是否支持搜索github
  - [x] 搜索框左侧「本榜 / GitHub」开关；GitHub 模式回车搜索，结果替换中栏，新窗口打开；复用 topic 搜索的缓存与限流
- [x] 当右侧栏内容为空时，默认显示历史搜索关键词，历史搜索关键词存储到本地浏览器，支持删除，并支持再次点击搜索
  - [x] 记录 GitHub 关键词搜索和 topic 点击，最多 12 条；单条删除、清空；点击重放为 GitHub 搜索
- [x] 切换搜索框左边 本榜和github 时，不要清空搜索框内容 — 已改为共用同一个输入 state
- [x] 从归档页面点击某个标签tag进入归档详情页面，在左侧列，语音中仅显示被选中的标签，应该一同显示所有其他标签，方便快速切换，否则需要翻译到归档页面再切换
  - [x] 归档详情页左栏「语言」改为同日期同时间窗的全部快照链接（12 个），点击直接切换，当前页高亮
- [x] 目前必须切换到归档页面才能切换其他日期，在首页左侧栏时间窗中增加归档日期切换，可以直接点击相应日期，在中间列显示相应日期的项目列表
  - [x] 左栏新增「日期」组（最新 + 各归档日），首页和归档页都有，当前日期高亮，点击直达该日榜单

## 后续

- [ ] 自动推送：公众号、邮箱、X.com 等社媒（README 目标里的第二项）
- [ ] 仓库「归类整理」：给项目打标签（AI / 工具 / 教程……），不只按语言
- [ ] 首页增加「本周涨幅最大」之类的聚合视图
- [ ] 加入 `astro-og-canvas` 生成分享卡片

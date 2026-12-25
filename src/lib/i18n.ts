/**
 * UI string dictionary, shared by Astro pages (via `data-i18n` swapping) and
 * React islands (via `useLocale()`).
 *
 * Only *interface* strings live here. Repo descriptions are translated at
 * crawl time and shipped as data (`descriptionZh`), not looked up here.
 */

export type Locale = "zh" | "en";

export const DEFAULT_LOCALE: Locale = "zh";
export const STORAGE_KEY = "gitfun.locale";

/** Event fired on `window` whenever the locale changes. */
export const LOCALE_EVENT = "gitfun:locale";

const dict = {
  "nav.home": { zh: "首页", en: "Home" },
  "nav.archive": { zh: "归档", en: "Archive" },
  "nav.favorites": { zh: "收藏", en: "Favorites" },
  "nav.history": { zh: "浏览记录", en: "History" },

  "sidebar.period": { zh: "时间窗", en: "Period" },
  "sidebar.dates": { zh: "日期", en: "Dates" },
  "sidebar.latest": { zh: "最新", en: "Latest" },
  "sidebar.yesterday": { zh: "昨天", en: "Yesterday" },
  "sidebar.today": { zh: "今天", en: "Today" },
  "sidebar.language": { zh: "语言", en: "Language" },
  "sidebar.languageHint": { zh: "当前榜单内", en: "in this list" },
  "sidebar.languageArchiveHint": { zh: "同日快照 · 点击切换", en: "same day · click to switch" },
  "sidebar.topics": { zh: "Topics", en: "Topics" },
  "sidebar.all": { zh: "全部", en: "All" },
  "sidebar.clear": { zh: "清除全部过滤", en: "Clear filters" },

  "period.daily": { zh: "今天", en: "Today" },
  "period.weekly": { zh: "本周", en: "This week" },
  "period.monthly": { zh: "本月", en: "This month" },

  "toolbar.search": { zh: "搜索名称、描述、语言或 topic…", en: "Search name, description, language or topic…" },
  "toolbar.searchLabel": { zh: "搜索项目", en: "Search repos" },
  "toolbar.sort": { zh: "排序", en: "Sort" },
  "toolbar.sortRank": { zh: "trending 排名", en: "Trending rank" },
  "toolbar.sortStars": { zh: "总 stars", en: "Total stars" },
  "toolbar.sortDelta": { zh: "涨幅", en: "Delta" },
  "toolbar.count": { zh: "个项目", en: "repos" },
  "toolbar.clear": { zh: "清除过滤", en: "Clear" },
  "toolbar.empty": { zh: "没有匹配的项目。", en: "No matching repos." },
  "toolbar.detailLabel": { zh: "查看 {name} 详情", en: "View {name}" },

  "detail.back": { zh: "返回列表", en: "Back" },
  "detail.stars": { zh: "Stars", en: "Stars" },
  "detail.forks": { zh: "Forks", en: "Forks" },
  "detail.delta": { zh: "涨幅", en: "Delta" },
  "detail.issues": { zh: "Issues", en: "Issues" },
  "detail.license": { zh: "许可", en: "License" },
  "detail.created": { zh: "创建", en: "Created" },
  "detail.pushed": { zh: "更新", en: "Updated" },
  "detail.homepage": { zh: "主页", en: "Homepage" },
  "detail.readme": { zh: "README 摘要", en: "README excerpt" },
  "detail.noDetails": {
    zh: "还没有这个项目的详细信息（topics、README 等）。下一次同步时会补充。",
    en: "No extra details (topics, README…) for this repo yet. They will be added on the next sync.",
  },
  "detail.viewOnGithub": { zh: "在 GitHub 查看", en: "View on GitHub" },
  "detail.today": { zh: "今天", en: "today" },
  "detail.daysAgo": { zh: "{n} 天前", en: "{n}d ago" },
  "detail.monthsAgo": { zh: "{n} 个月前", en: "{n}mo ago" },
  "detail.yearsAgo": { zh: "{n} 年前", en: "{n}y ago" },

  "similar.title": { zh: "同类项目", en: "Similar" },
  "similar.empty": {
    zh: "点击列表中的项目，这里会显示同语言、同 topics 的同类项目。",
    en: "Select a repo to see similar ones by language and shared topics.",
  },
  "similar.none": {
    zh: "当前榜单里没有找到与 {name} 相近的项目。",
    en: "Nothing similar to {name} in this list.",
  },
  "search.modeLocal": { zh: "本榜", en: "This list" },
  "search.modeGithub": { zh: "GitHub", en: "GitHub" },
  "search.modeLabel": { zh: "搜索范围", en: "Search in" },
  "search.githubPlaceholder": { zh: "搜索 GitHub 仓库，回车开始…", en: "Search GitHub repos, Enter to run…" },
  "search.run": { zh: "搜索", en: "Search" },
  "search.githubTitle": { zh: "GitHub 搜索“{q}”", en: 'GitHub search "{q}"' },
  "search.githubTotal": { zh: "共 {n} 个仓库 · 按 stars 排序 · 匿名接口 10 次/分钟", en: "{n} repos · by stars · anonymous API 10/min" },
  "search.tooShort": { zh: "至少输入 2 个字符", en: "At least 2 characters" },
  "search.backToList": { zh: "← 返回榜单", en: "← Back to the list" },
  "recent.title": { zh: "最近搜索", en: "Recent searches" },
  "recent.clear": { zh: "清空", en: "Clear" },
  "recent.remove": { zh: "删除 {q}", en: "Remove {q}" },
  "recent.topicBadge": { zh: "topic", en: "topic" },
  "topic.title": { zh: "topic: {name}", en: "topic: {name}" },
  "topic.total": { zh: "GitHub 上共 {n} 个仓库 · 按 stars 排序", en: "{n} repos on GitHub · by stars" },
  "topic.loading": { zh: "正在从 GitHub 搜索…", en: "Searching GitHub…" },
  "topic.empty": { zh: "GitHub 上没有找到带这个 topic 的仓库。", en: "No repos on GitHub with this topic." },
  "topic.rateLimited": { zh: "GitHub 接口限流，请 {n} 秒后再试。", en: "GitHub rate limit — retry in {n}s." },
  "topic.error": { zh: "加载失败：{msg}", en: "Failed to load: {msg}" },
  "topic.back": { zh: "← 返回同类项目", en: "← Back to similar" },
  "topic.clickHint": { zh: "点击 topic 查看 GitHub 上的相关仓库", en: "Click a topic to see related repos on GitHub" },
  "similar.noTopics": {
    zh: "（该项目还没有 topics 数据，可能影响匹配。）",
    en: "(This repo has no topics yet, which limits matching.)",
  },

  "period.delta.daily": { zh: "stars today", en: "stars today" },
  "period.delta.weekly": { zh: "stars this week", en: "stars this week" },
  "period.delta.monthly": { zh: "stars this month", en: "stars this month" },

  "archive.title": { zh: "历史归档", en: "Archive" },
  "archive.intro": { zh: "每次同步的快照都会保留，按日期倒序排列。", en: "Every sync is kept, newest first." },
  "archive.empty": { zh: "还没有归档数据。", en: "No archives yet." },
  "archive.back": { zh: "← 返回归档", en: "← Back to archive" },
  "archive.snapshotMissing": { zh: "该快照不存在。", en: "This snapshot does not exist." },

  "footer.updated": { zh: "本页数据更新于", en: "This page was updated" },
  "footer.beijing": { zh: "北京时间", en: "Beijing time" },
  "footer.apiBadge": { zh: "API 近似数据", en: "API-approximated" },
  "footer.source": { zh: "数据来源", en: "Data from" },
  "footer.sync": { zh: "由 GitHub Actions 定时同步", en: "synced by GitHub Actions" },
  "footer.rss": { zh: "订阅", en: "Subscribe" },

  "page.emptyFor": { zh: "还没有数据。", en: "No data yet." },

  "auth.login": { zh: "登录", en: "Sign in" },
  "auth.logout": { zh: "退出登录", en: "Sign out" },
  "auth.account": { zh: "账号信息", en: "Account" },
  "auth.phoneLogin": { zh: "手机号登录", en: "Sign in with phone" },
  "auth.phone": { zh: "手机号", en: "Phone" },
  "auth.phonePlaceholder": { zh: "请输入 11 位手机号", en: "11-digit mobile number" },
  "auth.phoneInvalid": { zh: "请输入正确的 11 位手机号", en: "Enter a valid 11-digit mobile number" },
  "auth.captcha": { zh: "图形验证码", en: "Captcha" },
  "auth.captchaPlaceholder": { zh: "输入图中字符", en: "Characters in image" },
  "auth.captchaMissing": { zh: "请输入图形验证码", en: "Enter the captcha" },
  "auth.captchaRefresh": { zh: "刷新", en: "Refresh" },
  "auth.sms": { zh: "短信验证码", en: "SMS code" },
  "auth.smsPlaceholder": { zh: "请输入验证码", en: "Verification code" },
  "auth.smsMissing": { zh: "请输入短信验证码", en: "Enter the SMS code" },
  "auth.send": { zh: "获取验证码", en: "Send code" },
  "auth.resendIn": { zh: "{n}s 后重发", en: "Resend in {n}s" },
  "auth.sending": { zh: "请稍候…", en: "Please wait…" },
  "auth.logoutBusy": { zh: "退出中…", en: "Signing out…" },
  "auth.sendFailed": { zh: "验证码发送失败，请重试", en: "Failed to send code, try again" },
  "auth.sent": { zh: "验证码已发送，请注意查收短信", en: "Code sent, check your messages" },
  "auth.loginFailed": { zh: "登录失败，请稍后重试", en: "Sign-in failed, try again" },
  "auth.network": { zh: "网络异常，请稍后重试", en: "Network error, try again" },
  "auth.captchaFailed": { zh: "获取图形验证码失败", en: "Failed to load captcha" },
  "auth.loginOk": { zh: "登录成功", en: "Signed in" },
  "auth.loginOkSynced": { zh: "登录成功，收藏已同步", en: "Signed in, favorites synced" },
  "auth.loginOkSyncing": { zh: "登录成功，正在同步收藏…", en: "Signed in, syncing favorites…" },
  "auth.loggedOut": { zh: "已退出登录", en: "Signed out" },
  "auth.hint": { zh: "未注册的手机号验证后将自动注册。登录后收藏可在不同设备间同步。", en: "New numbers are registered automatically. Favorites sync across devices once signed in." },
  "auth.syncHint": { zh: "登录后收藏内容可在不同设备间同步", en: "Favorites sync across devices" },
  "auth.user": { zh: "用户", en: "User" },
  "auth.close": { zh: "关闭", en: "Close" },

  "fav.add": { zh: "收藏", en: "Favorite" },
  "fav.remove": { zh: "取消收藏", en: "Unfavorite" },
  "fav.pageTitle": { zh: "我的收藏", en: "My favorites" },
  "fav.intro": { zh: "登录后收藏可在不同设备间同步。", en: "Sign in to sync favorites across devices." },
  "fav.empty": { zh: "还没有收藏。点击项目上的 ★ 即可收藏。", en: "No favorites yet. Click ★ on any repo." },
  "fav.unresolved": { zh: "（暂无信息）", en: "(no info)" },
  "fav.clear": { zh: "清空收藏", en: "Clear all" },

  "history.pageTitle": { zh: "浏览记录", en: "History" },
  "history.intro": { zh: "仅保存在本浏览器，最多 100 条。", en: "Stored in this browser only, up to 100." },
  "history.empty": { zh: "还没有浏览记录。", en: "No history yet." },
  "history.clear": { zh: "清空记录", en: "Clear history" },

  "page.title.daily": { zh: "今日 Trending", en: "Today's Trending" },
  "page.title.weekly": { zh: "本周 Trending", en: "This Week's Trending" },
  "page.title.monthly": { zh: "本月 Trending", en: "This Month's Trending" },
  "page.notFoundTitle": { zh: "页面不存在", en: "Page not found" },
  "page.notFound": { zh: "页面不存在或已被移动。", en: "This page does not exist or has moved." },
  "page.backHome": { zh: "返回首页", en: "Back to home" },
} as const;

export type I18nKey = keyof typeof dict;

/** Simple `{name}` interpolation. */
function fmt(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}

export function t(key: I18nKey, locale: Locale, params?: Record<string, string | number>): string {
  const entry = dict[key];
  return fmt(entry[locale], params);
}

export function allKeys(): I18nKey[] {
  return Object.keys(dict) as I18nKey[];
}

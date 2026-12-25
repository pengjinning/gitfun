import { useEffect, useMemo, useState } from "react";
import { t } from "../lib/i18n";
import type { RepoItem, SimilarItem } from "../lib/repoItem";
import { findSimilar } from "../lib/similar";
import { addRecentSearch } from "../lib/recentSearches";
import { RateLimitedError, searchByTopic, searchGitHub, type TopicResult } from "../lib/githubTopic";
import { useLocale } from "../lib/useLocale";
import type { SortKey } from "./explorer-types";
import { RepoDetailPanel } from "./RepoDetailPanel";
import { RepoListRow } from "./RepoListRow";
import { FilterSidebar } from "./FilterSidebar";
import { GitHubResults } from "./GitHubResults";
import { SimilarPanel } from "./SimilarPanel";

interface Props {
  repos: RepoItem[];
  periodLabel?: string;
  /** Current period key (`daily` | `weekly` | `monthly`). Also drives the "stars today/this week" label. */
  period?: string;
  /** Time-window navigation; each is its own static page. Omit to hide the group (e.g. archive pages). */
  periods?: Array<{ key: string; href: string }>;
  /**
   * Language navigation for archive pages: every snapshot of the same date +
   * period, as links. When provided, the sidebar's language group becomes a
   * link list instead of a client-side filter (a single-language snapshot has
   * nothing to filter on anyway).
   */
  languageLinks?: Array<{ key: string; label: string; href: string }>;
  /** Which entry of `languageLinks` is the current page. */
  currentLanguageKey?: string;
  /** Snapshot dates for the current period (sidebar "日期" group). */
  dates?: Array<{ key: string; href: string; isLatest?: boolean }>;
  /** Date currently shown; null on live pages. */
  currentDate?: string | null;
}

/**
 * Three-column explorer.
 *
 *   left    — search + quick filters (language, topic) derived from the snapshot
 *   centre  — repo list, or the selected repo's detail (in place, no navigation)
 *   right   — repos similar to the selection (same language + shared topics)
 *
 * Everything is client-side: the page is static, and similarity is computed
 * on the fly with the same `findSimilar` used at build time.
 */
export default function RepoExplorer({ repos, periodLabel, period, periods, languageLinks, currentLanguageKey, dates, currentDate }: Props) {
  const [locale] = useLocale();
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState<string | null>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("rank");
  const [selected, setSelected] = useState<string | null>(null);
  /** Topic the user clicked in the detail panel; drives the right column. */
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const [topicResult, setTopicResult] = useState<TopicResult | null>(null);
  const [topicError, setTopicError] = useState<string | null>(null);
  const [topicLoading, setTopicLoading] = useState(false);

  /** Search scope: "local" filters the snapshot as you type; "github" queries the
   *  Search API on Enter (it has a rate limit, so it must not fire per keystroke). */
  const [searchMode, setSearchMode] = useState<"local" | "github">("local");
  const [ghResult, setGhResult] = useState<TopicResult | null>(null);
  const [ghLoading, setGhLoading] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  const [ghSubmitted, setGhSubmitted] = useState<string | null>(null);

  // Languages/topics available in *this* snapshot, for the filter column.
  const { languages, topics } = useMemo(() => {
    const langs = new Map<string, number>();
    const tops = new Map<string, number>();
    for (const r of repos) {
      if (r.language) langs.set(r.language, (langs.get(r.language) ?? 0) + 1);
      for (const t of r.details?.topics ?? []) tops.set(t, (tops.get(t) ?? 0) + 1);
    }
    const byCountDesc = (a: [string, number], b: [string, number]) => b[1] - a[1] || a[0].localeCompare(b[0]);
    return {
      languages: [...langs.entries()].sort(byCountDesc),
      topics: [...tops.entries()].sort(byCountDesc),
    };
  }, [repos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = repos;
    if (language) list = list.filter((r) => r.language === language);
    if (topic) list = list.filter((r) => r.details?.topics.includes(topic));
    if (q) {
      list = list.filter(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          (r.description?.toLowerCase().includes(q) ?? false) ||
          (r.language?.toLowerCase().includes(q) ?? false) ||
          (r.details?.topics ?? []).some((t) => t.includes(q)),
      );
    }
    const sorted = [...list];
    if (sort === "stars") sorted.sort((a, b) => b.totalStars - a.totalStars);
    else if (sort === "delta") sorted.sort((a, b) => (b.starsToday ?? -1) - (a.starsToday ?? -1));
    else sorted.sort((a, b) => a.rank - b.rank);
    return sorted;
  }, [repos, query, language, topic, sort]);

  // Reset a filter that no longer matches anything (e.g. after switching topic).
  useEffect(() => {
    if (topic && !topics.some(([t]) => t === topic)) setTopic(null);
    if (language && !languages.some(([l]) => l === language)) setLanguage(null);
  }, [topic, topics, language, languages]);

  const current = selected ? (repos.find((r) => r.fullName === selected) ?? null) : null;

  // Right column: compare against the whole snapshot, not the filtered view,
  // so similar repos aren't hidden by an active filter.
  const similar = useMemo<SimilarItem[]>(() => {
    if (!current) return [];
    return findSimilar(
      { repo: current, details: current.details },
      repos.map((r) => ({ repo: r, details: r.details })),
      6,
    );
  }, [current, repos]);

  // Fetch GitHub repos for the clicked topic. Cancelled/ignored if the topic
  // changes mid-flight or the detail panel closes.
  useEffect(() => {
    if (!activeTopic || !selected) return;
    let cancelled = false;
    setTopicLoading(true);
    setTopicError(null);
    setTopicResult(null);
    searchByTopic(activeTopic)
      .then((r) => {
        if (!cancelled) {
          setTopicResult(r);
          addRecentSearch(activeTopic, "topic");
        }
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setTopicError(
          e instanceof RateLimitedError
            ? t("topic.rateLimited", locale, { n: e.retryAfterSec })
            : t("topic.error", locale, { msg: e instanceof Error ? e.message : String(e) }),
        );
      })
      .finally(() => {
        if (!cancelled) setTopicLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTopic, selected, locale]);

  // Selecting a different repo clears the topic view (it belongs to that repo's tags).
  useEffect(() => {
    setActiveTopic(null);
    setTopicResult(null);
    setTopicError(null);
  }, [selected]);

  // Keyboard: Escape closes the topic view first, then the detail panel.
  // `activeTopic` must be a dependency so the handler sees the current value.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (activeTopic) setActiveTopic(null);
      else setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeTopic]);

  const clearAll = () => {
    setQuery("");
    setLanguage(null);
    setTopic(null);
  };

  const runGitHubSearch = () => runGitHubSearchFor(query);

  const runGitHubSearchFor = async (raw: string) => {
    const q = raw.trim();
    if (q.length < 2) {
      setGhError(t("search.tooShort", locale));
      return;
    }
    setActiveTopic(null);
    setSelected(null);
    setGhSubmitted(q);
    setGhLoading(true);
    setGhError(null);
    setGhResult(null);
    try {
      const r = await searchGitHub(q);
      setGhResult(r);
      addRecentSearch(q, "query");
    } catch (e: unknown) {
      setGhError(
        e instanceof RateLimitedError
          ? t("topic.rateLimited", locale, { n: e.retryAfterSec })
          : t("topic.error", locale, { msg: e instanceof Error ? e.message : String(e) }),
      );
    } finally {
      setGhLoading(false);
    }
  };

  /** Replay a recent search: switch to GitHub scope and run it. */
  const replayRecent = (q: string) => {
    setSearchMode("github");
    setQuery(q);
    void runGitHubSearchFor(q);
  };

  const exitGitHubSearch = () => {
    setSearchMode("local");
    setGhResult(null);
    setGhError(null);
    setGhSubmitted(null);
  };
  const hasFilters = Boolean(query || language || topic);

  const deltaKey =
    period === "weekly" ? "period.delta.weekly" : period === "monthly" ? "period.delta.monthly" : "period.delta.daily";
  const effectivePeriodLabel = periodLabel ?? t(deltaKey, locale);

  return (
    <div className="space-y-5">
      {/* Search spans the full width above the three columns. It lives in the
          same React tree as the list so it can drive filtering directly. */}
      <div className="mx-auto flex w-full items-center gap-2 sm:w-2/3">
        <div
          role="group"
          aria-label={t("search.modeLabel", locale)}
          className="inline-flex shrink-0 rounded-md border border-zinc-300 p-0.5 text-xs dark:border-zinc-700"
        >
          {(["local", "github"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => (m === "local" ? exitGitHubSearch() : setSearchMode("github"))}
              aria-pressed={searchMode === m}
              className={
                searchMode === m
                  ? "rounded px-2 py-1 font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "rounded px-2 py-1 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }
            >
              {m === "local" ? t("search.modeLocal", locale) : t("search.modeGithub", locale)}
            </button>
          ))}
        </div>

        {searchMode === "local" ? (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("toolbar.search", locale)}
            aria-label={t("toolbar.searchLabel", locale)}
            className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100"
          />
        ) : (
          <>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void runGitHubSearch();
                }
              }}
              placeholder={t("search.githubPlaceholder", locale)}
              aria-label={t("toolbar.searchLabel", locale)}
              className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100"
            />
            <button
              type="button"
              onClick={() => void runGitHubSearch()}
              disabled={ghLoading}
              className="shrink-0 rounded-md bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {ghLoading ? "…" : t("search.run", locale)}
            </button>
          </>
        )}
      </div>

      {searchMode === "github" && !ghSubmitted && ghError && (
        <p role="alert" className="-mt-3 text-center text-xs text-amber-700 dark:text-amber-400">
          {ghError}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[180px_minmax(0,1fr)_280px]">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <FilterSidebar
            locale={locale}
            period={period}
            periods={periods?.map((p) => ({
              ...p,
              label: t(`period.${p.key}` as "period.daily", locale),
            }))}
            language={language}
            onLanguage={setLanguage}
            topic={topic}
            onTopic={setTopic}
            languages={languages}
            languageLinks={languageLinks}
            currentLanguageKey={currentLanguageKey}
            dates={dates}
            currentDate={currentDate}
            topics={topics.slice(0, 40)}
            hasFilters={hasFilters}
            onClear={clearAll}
          />
        </aside>

        <section className="min-w-0" aria-label="项目列表">
          {ghSubmitted ? (
            <GitHubResults
              query={ghSubmitted}
              result={ghResult}
              loading={ghLoading}
              error={ghError}
              locale={locale}
              onBack={exitGitHubSearch}
            />
          ) : current ? (
            <RepoDetailPanel
              repo={current}
              periodLabel={effectivePeriodLabel}
              locale={locale}
              activeTopic={activeTopic}
              onTopicClick={(topic) => setActiveTopic(topic === activeTopic ? null : topic)}
              onBack={() => setSelected(null)}
            />
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <label className="inline-flex h-[34px] items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                  {t("toolbar.sort", locale)}
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortKey)}
                    className="rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    <option value="rank">{t("toolbar.sortRank", locale)}</option>
                    <option value="stars">{t("toolbar.sortStars", locale)}</option>
                    <option value="delta">{t("toolbar.sortDelta", locale)}</option>
                  </select>
                </label>
                <span className="text-xs text-zinc-500 tabular-nums sm:ml-auto">
                  {filtered.length} / {repos.length} {t("toolbar.count", locale)}
                {hasFilters && (
                  <button type="button" onClick={clearAll} className="ml-2 underline hover:text-zinc-900 dark:hover:text-white">
                    {t("toolbar.clear", locale)}
                  </button>
                )}
              </span>
            </div>
            {filtered.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
                {t("toolbar.empty", locale)}
              </p>
            ) : (
              <ol className="space-y-2">
                {filtered.map((r) => (
                  <li key={r.fullName}>
                    <RepoListRow
                      repo={r}
                      periodLabel={effectivePeriodLabel}
                      locale={locale}
                      onSelect={() => setSelected(r.fullName)}
                    />
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </section>

      <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start" aria-label="同类项目">
        <SimilarPanel
          current={current}
          similar={similar}
          locale={locale}
          onSelect={setSelected}
          activeTopic={activeTopic}
          topicResult={topicResult}
          topicLoading={topicLoading}
          topicError={topicError}
          onClearTopic={() => setActiveTopic(null)}
          onRecentPick={replayRecent}
        />
      </aside>
      </div>
    </div>
  );
}

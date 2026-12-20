import { useEffect, useMemo, useState } from "react";
import type { RepoItem, SimilarItem } from "../lib/repoItem";
import { findSimilar } from "../lib/similar";
import type { SortKey } from "./explorer-types";
import { RepoDetailPanel } from "./RepoDetailPanel";
import { RepoListRow } from "./RepoListRow";
import { FilterSidebar } from "./FilterSidebar";
import { SimilarPanel } from "./SimilarPanel";

interface Props {
  repos: RepoItem[];
  periodLabel?: string;
  /** Current period key. Required for the time-window nav in the sidebar. */
  period?: string;
  /** Time-window navigation; each is its own static page. Omit to hide the group (e.g. archive pages). */
  periods?: Array<{ key: string; label: string; href: string }>;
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
export default function RepoExplorer({ repos, periodLabel = "stars today", period, periods }: Props) {  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState<string | null>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("rank");
  const [selected, setSelected] = useState<string | null>(null);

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

  // Keyboard: Escape closes the detail panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const clearAll = () => {
    setQuery("");
    setLanguage(null);
    setTopic(null);
  };
  const hasFilters = Boolean(query || language || topic);

  return (
    <div className="space-y-5">
      {/* Search spans the full width above the three columns. It lives in the
          same React tree as the list so it can drive filtering directly. */}
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="搜索名称、描述、语言或 topic…"
        aria-label="搜索项目"
        className="mx-auto block w-full rounded-md border border-zinc-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 sm:w-2/3 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100"
      />

      <div className="grid gap-6 lg:grid-cols-[180px_minmax(0,1fr)_280px]">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <FilterSidebar
            period={period}
            periods={periods}
            language={language}
            onLanguage={setLanguage}
            topic={topic}
            onTopic={setTopic}
            languages={languages}
            topics={topics.slice(0, 40)}
            hasFilters={hasFilters}
            onClear={clearAll}
          />
        </aside>

        <section className="min-w-0" aria-label="项目列表">
          {current ? (
            <RepoDetailPanel repo={current} periodLabel={periodLabel} onBack={() => setSelected(null)} />
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <label className="inline-flex h-[34px] items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                  排序
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortKey)}
                    className="rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    <option value="rank">trending 排名</option>
                    <option value="stars">总 stars</option>
                    <option value="delta">{periodLabel}</option>
                  </select>
                </label>
                <span className="text-xs text-zinc-500 tabular-nums sm:ml-auto">
                  {filtered.length} / {repos.length} 个项目
                {hasFilters && (
                  <button type="button" onClick={clearAll} className="ml-2 underline hover:text-zinc-900 dark:hover:text-white">
                    清除过滤
                  </button>
                )}
              </span>
            </div>
            {filtered.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
                没有匹配的项目。
              </p>
            ) : (
              <ol className="space-y-2">
                {filtered.map((r) => (
                  <li key={r.fullName}>
                    <RepoListRow
                      repo={r}
                      periodLabel={periodLabel}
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
        <SimilarPanel current={current} similar={similar} onSelect={setSelected} />
      </aside>
      </div>
    </div>
  );
}

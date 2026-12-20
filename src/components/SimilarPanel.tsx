import { t, type Locale } from "../lib/i18n";
import type { TopicResult } from "../lib/githubTopic";
import type { RepoItem, SimilarItem } from "../lib/repoItem";
import { pickDescription } from "./RepoListRow";
import { RecentSearches } from "./RecentSearches";

interface Props {
  current: RepoItem | null;
  similar: SimilarItem[];
  locale: Locale;
  onSelect: (fullName: string) => void;
  /** When set, the panel shows GitHub search results for this topic instead of "similar". */
  activeTopic?: string | null;
  topicResult?: TopicResult | null;
  topicLoading?: boolean;
  topicError?: string | null;
  onClearTopic?: () => void;
  /** Re-run a recent search from the empty state. */
  onRecentPick?: (query: string) => void;
}

/**
 * Right column. Empty until a repo is selected; then lists repos that share
 * its language and topics, with the shared topics shown under each one so the
 * "why is this here" is obvious.
 */
export function SimilarPanel({
  current,
  similar,
  locale,
  onSelect,
  activeTopic = null,
  topicResult = null,
  topicLoading = false,
  topicError = null,
  onClearTopic,
  onRecentPick,
}: Props) {
  // --- Topic mode: results from GitHub, replacing the in-snapshot list ---
  if (activeTopic && current) {
    return (
      <div>
        <button
          type="button"
          onClick={onClearTopic}
          className="mb-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
        >
          {t("topic.back", locale)}
        </button>
        <h3 className="text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">
          {t("topic.title", locale, { name: activeTopic })}
        </h3>
        <p className="mb-2 text-[11px] text-zinc-400">
          {topicResult ? t("topic.total", locale, { n: topicResult.total.toLocaleString() }) : ""}
        </p>
        {topicLoading && <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700">{t("topic.loading", locale)}</p>}
        {topicError && (
          <p className="rounded-lg border border-dashed border-amber-300 p-3 text-xs text-amber-800 dark:border-amber-700 dark:text-amber-300" role="alert">
            {topicError}
          </p>
        )}
        {topicResult && topicResult.repos.length === 0 && (
          <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700">{t("topic.empty", locale)}</p>
        )}
        {topicResult && topicResult.repos.length > 0 && (
          <ul className="space-y-2">
            {topicResult.repos.map((r) => (
              <li key={r.fullName}>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-lg border border-zinc-200 p-3 transition-colors hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/50"
                >
                  <div className="truncate text-sm font-semibold">
                    <span className="text-zinc-500 dark:text-zinc-400">{r.owner}/</span>
                    <span className="text-zinc-900 dark:text-white">{r.name}</span>
                  </div>
                  {r.description && <p className="mt-0.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">{r.description}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-500">
                    {r.language && <span>{r.language}</span>}
                    <span>★ {r.totalStars.toLocaleString()}</span>
                    {r.details && r.details.topics.length > 1 && (
                      <span className="text-zinc-400">{r.details.topics.filter((x) => x !== activeTopic).slice(0, 3).map((x) => `#${x}`).join(" ")}</span>
                    )}
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (!current) {
    return (
      <>
        {onRecentPick && <RecentSearches locale={locale} onPick={onRecentPick} />}
        <div className="mt-2 rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700">
          {t("similar.empty", locale)}
        </div>
      </>
    );
  }

  if (similar.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700">
        {t("similar.none", locale, { name: current.fullName })}
        {current.details === null && <span className="mt-1 block">{t("similar.noTopics", locale)}</span>}
      </div>
    );
  }

  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        {t("similar.title", locale)} <span className="font-normal text-zinc-400">({similar.length})</span>
      </h3>
      <ul className="space-y-2">
        {similar.map((s) => (
          <li key={s.repo.fullName}>
            <button
              type="button"
              onClick={() => onSelect(s.repo.fullName)}
              className="w-full rounded-lg border border-zinc-200 p-3 text-left transition-colors hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/50"
            >
              <div className="truncate text-sm font-semibold">
                <span className="text-zinc-500 dark:text-zinc-400">{s.repo.owner}/</span>
                <span className="text-zinc-900 dark:text-white">{s.repo.name}</span>
              </div>
              {pickDescription(s.repo, locale) && (
                <p className="mt-0.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">{pickDescription(s.repo, locale)}</p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-500">
                {s.repo.language && (
                  <span className="inline-flex items-center gap-1">
                    {s.repo.languageColor && (
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.repo.languageColor }} />
                    )}
                    {s.repo.language}
                  </span>
                )}
                <span>★ {s.repo.totalStars.toLocaleString()}</span>
                {s.repo.starsToday !== null && (
                  <span className="text-emerald-600 dark:text-emerald-400">+{s.repo.starsToday.toLocaleString()}</span>
                )}
              </div>
              {s.sharedTopics.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {s.sharedTopics.slice(0, 4).map((t) => (
                    <span key={t} className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                      {t}
                    </span>
                  ))}
                  {s.sharedTopics.length > 4 && (
                    <span className="px-1 py-0.5 text-[10px] text-zinc-400">+{s.sharedTopics.length - 4}</span>
                  )}
                </div>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

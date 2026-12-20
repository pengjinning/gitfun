import type { TopicResult } from "../lib/githubTopic";
import { t, type Locale } from "../lib/i18n";

interface Props {
  query: string;
  result: TopicResult | null;
  loading: boolean;
  error: string | null;
  locale: Locale;
  onBack: () => void;
}

/**
 * Centre-column results for a GitHub keyword search. These repos are not in
 * the local snapshot, so they open on github.com in a new tab rather than in
 * the detail panel (which has no trending data for them).
 */
export function GitHubResults({ query, result, loading, error, locale, onBack }: Props) {
  return (
    <div>
      <button type="button" onClick={onBack} className="mb-2 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
        {t("search.backToList", locale)}
      </button>
      <h2 className="text-base font-semibold">{t("search.githubTitle", locale, { q: query })}</h2>
      {result && (
        <p className="mb-3 text-[11px] text-zinc-400">{t("search.githubTotal", locale, { n: result.total.toLocaleString() })}</p>
      )}

      {loading && (
        <p className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
          {t("topic.loading", locale)}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-dashed border-amber-300 p-3 text-xs text-amber-800 dark:border-amber-700 dark:text-amber-300">
          {error}
        </p>
      )}
      {result && result.repos.length === 0 && (
        <p className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
          {t("topic.empty", locale)}
        </p>
      )}

      {result && result.repos.length > 0 && (
        <ol className="space-y-2">
          {result.repos.map((r) => (
            <li key={r.fullName}>
              <a
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-white p-3 transition-colors hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/50"
              >
                <div className="w-7 shrink-0 pt-0.5 text-right font-mono text-xs text-zinc-400 tabular-nums">{r.rank}</div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold">
                    <span className="text-zinc-500 dark:text-zinc-400">{r.owner}/</span>
                    <span className="text-zinc-900 dark:text-white">{r.name}</span>
                  </h3>
                  {r.description && <p className="mt-0.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">{r.description}</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                    {r.language && <span>{r.language}</span>}
                    <span>★ {r.totalStars.toLocaleString()}</span>
                    <span>⑂ {r.forks.toLocaleString()}</span>
                    {r.details && r.details.topics.length > 0 && (
                      <span className="text-zinc-400">{r.details.topics.slice(0, 4).map((x) => `#${x}`).join(" ")}</span>
                    )}
                  </div>
                </div>
                <span className="self-center text-zinc-300 dark:text-zinc-600" aria-hidden="true">↗</span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

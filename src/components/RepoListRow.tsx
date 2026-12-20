import { t, type Locale } from "../lib/i18n";
import type { RepoItem } from "../lib/repoItem";
import { FavoriteButton } from "./FavoriteButton";

interface Props {
  repo: RepoItem;
  periodLabel: string;
  locale: Locale;
  onSelect: () => void;
}

/** Show the Chinese description when available and the UI is in Chinese; otherwise the English original. */
export function pickDescription(repo: RepoItem, locale: Locale): string | null {
  if (locale === "zh" && repo.descriptionZh) return repo.descriptionZh;
  return repo.description;
}

/**
 * One row in the centre list. The whole row is a button so it's keyboard
 * reachable; the repo name is a real link so middle-click/open-in-new-tab
 * still goes to GitHub.
 */
export function RepoListRow({ repo, periodLabel, locale, onSelect }: Props) {
  const description = pickDescription(repo, locale);
  return (
    <article className="group flex items-stretch rounded-lg border border-zinc-200 bg-white transition-colors hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/50">
      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-start gap-3 p-3 text-left"
        aria-label={t("toolbar.detailLabel", locale, { name: repo.fullName })}
      >
        <div className="w-7 shrink-0 pt-0.5 text-right font-mono text-xs text-zinc-400 tabular-nums">{repo.rank}</div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">
            <a
              href={repo.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="hover:underline"
            >
              <span className="text-zinc-500 dark:text-zinc-400">{repo.owner}/</span>
              <span className="text-zinc-900 dark:text-white">{repo.name}</span>
            </a>
          </h3>
          {description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400" lang={locale === "zh" && repo.descriptionZh ? "zh-CN" : "en"}>
              {description}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
            {repo.language && (
              <span className="inline-flex items-center gap-1">
                {repo.languageColor && (
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: repo.languageColor }} />
                )}
                {repo.language}
              </span>
            )}
            <span>★ {repo.totalStars.toLocaleString()}</span>
            <span>⑂ {repo.forks.toLocaleString()}</span>
            {repo.starsToday !== null && (
              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                +{repo.starsToday.toLocaleString()} {periodLabel}
              </span>
            )}
            {repo.details && repo.details.topics.length > 0 && (
              <span className="hidden sm:inline text-zinc-400">
                {repo.details.topics.slice(0, 3).map((t) => `#${t}`).join(" ")}
              </span>
            )}
          </div>
        </div>
        <span className="self-center text-zinc-300 opacity-0 transition-opacity group-hover:opacity-100 dark:text-zinc-600" aria-hidden="true">
          ›
        </span>
      </button>
      {/* A sibling of the row <button> (nested buttons are invalid HTML). */}
      <div className="flex items-center pr-3">
        <FavoriteButton repoId={repo.fullName} locale={locale} stopPropagation={false} />
      </div>
    </article>
  );
}

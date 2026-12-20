import { useEffect, useMemo, useState } from "react";
import { getStoredAuth } from "../lib/auth";
import { t, type Locale } from "../lib/i18n";
import type { RepoIndexEntry } from "../lib/load";
import { getHistory, listFavoriteIds, onUserDataChange, type HistoryEntry } from "../lib/userData";
import { useLocale } from "../lib/useLocale";
import { FavoriteButton } from "./FavoriteButton";

type Mode = "favorites" | "history";

interface Props {
  mode: Mode;
}

interface Row {
  id: string;
  at: number;
}

/** Fetch `/repo-index.json` once per page load and cache the promise. */
let indexPromise: Promise<Record<string, RepoIndexEntry>> | null = null;
function loadIndex(): Promise<Record<string, RepoIndexEntry>> {
  if (!indexPromise) {
    indexPromise = fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/repo-index.json`).then((r) => {
      if (!r.ok) throw new Error(`repo-index ${r.status}`);
      return r.json() as Promise<Record<string, RepoIndexEntry>>;
    });
  }
  return indexPromise;
}

/**
 * Lists the user's favourites (`mode="favorites"`) or recently viewed repos
 * (`mode="history"`). IDs come from localStorage; repo details are resolved
 * against `/repo-index.json`. Re-renders when another tab changes the data.
 */
export default function UserRepoList({ mode }: Props) {
  const [locale] = useLocale();
  const [rows, setRows] = useState<Row[]>([]);
  const [index, setIndex] = useState<Record<string, RepoIndexEntry> | null>(null);
  const [error, setError] = useState("");

  const read = () =>
    mode === "favorites"
      ? listFavoriteIds().map((id) => ({ id, at: 0 }))
      : getHistory().map((e: HistoryEntry) => ({ id: e.id, at: e.at }));

  useEffect(() => {
    setRows(read());
    const off = onUserDataChange(() => setRows(read()));
    loadIndex()
      .then(setIndex)
      .catch((e) => setError(e instanceof Error ? e.message : "load failed"));
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const signedIn = useMemo(() => Boolean(getStoredAuth()?.accessToken), [rows]);

  const empty =
    rows.length === 0
      ? mode === "favorites"
        ? t("fav.empty", locale)
        : t("history.empty", locale)
      : null;

  return (
    <div>
      <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
        {mode === "favorites" ? t("fav.intro", locale) : t("history.intro", locale)}
        {mode === "favorites" && !signedIn && <span className="ml-2 text-amber-600 dark:text-amber-400">· {t("auth.login", locale)}</span>}
      </p>

      {error && (
        <p className="mb-4 rounded-md border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-zinc-700">
          无法加载仓库索引：{error}
        </p>
      )}

      {empty && (
        <p className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">{empty}</p>
      )}

      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map(({ id, at }) => {
            const r = index?.[id];
            const [owner, name] = id.split("/");
            const description = locale === "zh" && r?.descriptionZh ? r.descriptionZh : r?.description ?? null;
            return (
              <li
                key={id}
                className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950"
              >
                {mode === "favorites" ? (
                  <FavoriteButton repoId={id} locale={locale} size="md" stopPropagation={false} className="mt-0.5" />
                ) : (
                  <span className="w-9 shrink-0 pt-1.5 text-right font-mono text-xs text-zinc-400 tabular-nums">
                    {at ? new Date(at).toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US", { month: "short", day: "numeric" }) : ""}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold">
                    <a href={r?.url ?? `https://github.com/${id}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      <span className="text-zinc-500 dark:text-zinc-400">{owner}/</span>
                      <span className="text-zinc-900 dark:text-white">{name}</span>
                    </a>
                  </h3>
                  {description ? (
                    <p className="mt-0.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">{description}</p>
                  ) : (
                    <p className="mt-0.5 text-xs text-zinc-400 italic">{t("fav.unresolved", locale)}</p>
                  )}
                  {r && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
                      {r.language && (
                        <span className="inline-flex items-center gap-1">
                          {r.languageColor && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.languageColor }} />}
                          {r.language}
                        </span>
                      )}
                      <span>★ {r.totalStars.toLocaleString()}</span>
                      {r.starsToday !== null && <span className="text-emerald-600 dark:text-emerald-400">+{r.starsToday.toLocaleString()}</span>}
                      <span className="text-zinc-400">
                        #{r.bestRank} · {r.periods.map((p) => t(`period.${p}` as "period.daily", locale)).join(" / ")}
                      </span>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

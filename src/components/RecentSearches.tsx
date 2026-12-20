import { useEffect, useState } from "react";
import { t, type Locale } from "../lib/i18n";
import { clearRecentSearches, getRecentSearches, removeRecentSearch, RECENT_EVENT, type RecentSearch } from "../lib/recentSearches";

interface Props {
  locale: Locale;
  /** Called when the user clicks an entry. For topics this is `topic:<slug>` so it
   *  re-runs as a GitHub keyword search (the right-column topic view needs a
   *  selected repo, which we don't have from the empty state). */
  onPick: (query: string) => void;
}

/**
 * Shown in the right column when nothing else is. Reads from localStorage on
 * mount and after every change (another tab may have added one).
 */
export function RecentSearches({ locale, onPick }: Props) {
  const [items, setItems] = useState<RecentSearch[]>([]);
  useEffect(() => {
    const load = () => setItems(getRecentSearches());
    load();
    // RECENT_EVENT: a search just recorded in this tab (this component stays
    // mounted while the right column is idle, so mount-only reading misses it).
    // storage: another tab changed the list.
    window.addEventListener(RECENT_EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(RECENT_EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, []);

  if (items.length === 0) return null;

  const pick = (it: RecentSearch) => onPick(it.kind === "topic" ? `topic:${it.value}` : it.value);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">{t("recent.title", locale)}</h3>
        <button type="button" onClick={() => { clearRecentSearches(); setItems([]); }} className="text-[11px] text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
          {t("recent.clear", locale)}
        </button>
      </div>
      <ul className="space-y-1">
        {items.map((it) => (
          <li key={`${it.kind}:${it.value}`} className="group flex items-center gap-1">
            <button
              type="button"
              onClick={() => pick(it)}
              className="min-w-0 flex-1 truncate rounded-md border border-zinc-200 px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/50"
              title={it.value}
            >
              {it.kind === "topic" && (
                <span className="mr-1.5 rounded bg-zinc-100 px-1 py-px text-[10px] text-zinc-500 dark:bg-zinc-800">{t("recent.topicBadge", locale)}</span>
              )}
              {it.value}
            </button>
            <button
              type="button"
              onClick={() => { removeRecentSearch(it.value, it.kind); setItems(getRecentSearches()); }}
              aria-label={t("recent.remove", locale, { q: it.value })}
              className="shrink-0 px-1 text-zinc-300 opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100 dark:text-zinc-600"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

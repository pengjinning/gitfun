interface PeriodLink {
  key: string;
  label: string;
  href: string;
}

import { t, type Locale } from "../lib/i18n";

interface DateLink {
  /** `YYYY-MM-DD` */
  key: string;
  href: string;
  /** Shown instead of the date for the newest entry ("最新"). */
  isLatest?: boolean;
}

interface Props {
  locale: Locale;
  /** Currently active period key. Omit to hide the time-window group. */
  period?: string;
  /** The three time windows as navigation links (each is its own static page). */
  periods?: PeriodLink[];
  /** Snapshot dates for the current period, newest first. Each links to that day's archive page (the newest one links to the live page). */
  dates?: DateLink[];
  /** Which date is currently shown; null on the live (latest) pages. */
  currentDate?: string | null;
  language: string | null;
  onLanguage: (v: string | null) => void;
  topic: string | null;
  onTopic: (v: string | null) => void;
  languages: Array<[string, number]>;
  /** When set, the language group renders these as links (archive pages). */
  languageLinks?: Array<{ key: string; label: string; href: string }>;
  currentLanguageKey?: string;
  topics: Array<[string, number]>;
  hasFilters: boolean;
  onClear: () => void;
}

/**
 * Left column, top to bottom:
 *   1. 时间窗 — navigation between the daily / weekly / monthly static pages
 *   2. 日期   — links to each day's archived snapshot for the current period
 *   3. 语言   — client-side filter within the current snapshot (or links on archive pages)
 *   3. Topics — client-side filter, open by default
 *
 * Search and sort live in the centre column so they sit right above the list.
 */
export function FilterSidebar({
  locale,
  period,
  periods,
  dates,
  currentDate = null,
  language,
  onLanguage,
  topic,
  onTopic,
  languages,
  languageLinks,
  currentLanguageKey,
  topics,
  hasFilters,
  onClear,
}: Props) {
  return (
    <div className="space-y-5">
      {periods && period && (
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">{t("sidebar.period", locale)}</p>
          <div className="flex flex-wrap gap-1.5">
            {periods.map((p) => (
              <a
                key={p.key}
                href={p.href}
                aria-current={p.key === period ? "page" : undefined}
                className={
                  p.key === period
                    ? "rounded-full border border-zinc-900 bg-zinc-900 px-2.5 py-0.5 text-xs text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "rounded-full border border-zinc-300 px-2.5 py-0.5 text-xs text-zinc-700 hover:border-zinc-500 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500"
                }
              >
                {p.label}
              </a>
            ))}
          </div>
        </div>
      )}

      {dates && dates.length > 1 && (
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">
            {t("sidebar.dates", locale)} <span className="font-normal text-zinc-400">({dates.length})</span>
          </p>
          <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto pr-1">
            {dates.map((d) => {
              const active = d.isLatest ? currentDate === null : currentDate === d.key;
              const today = new Date().toISOString().slice(0, 10) === d.key;
              return (
                <a
                  key={d.key}
                  href={d.href}
                  aria-current={active ? "page" : undefined}
                  title={d.key}
                  className={
                    active
                      ? "rounded-full border border-zinc-900 bg-zinc-900 px-2.5 py-0.5 font-mono text-[11px] text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "rounded-full border border-zinc-300 px-2.5 py-0.5 font-mono text-[11px] text-zinc-700 hover:border-zinc-500 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500"
                  }
                >
                  {d.isLatest ? t("sidebar.latest", locale) : d.key.slice(5)}
                  {today && !d.isLatest && <span className="ml-1 font-sans text-[10px] text-zinc-400">·{t("sidebar.today", locale)}</span>}
                </a>
              );
            })}
          </div>
        </div>
      )}

      {languageLinks && languageLinks.length > 1 ? (
        <FilterGroup title={t("sidebar.language", locale)} count={languageLinks.length} hint={t("sidebar.languageArchiveHint", locale)}>
          {languageLinks.map((l) => (
            <a
              key={l.key}
              href={l.href}
              aria-current={l.key === currentLanguageKey ? "page" : undefined}
              className={
                l.key === currentLanguageKey
                  ? "rounded-full border border-zinc-900 bg-zinc-900 px-2.5 py-0.5 text-xs text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                  : "rounded-full border border-zinc-300 px-2.5 py-0.5 text-xs text-zinc-700 hover:border-zinc-500 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500"
              }
            >
              {l.key === "all" ? t("sidebar.all", locale) : l.label}
            </a>
          ))}
        </FilterGroup>
      ) : (
        <FilterGroup title={t("sidebar.language", locale)} count={languages.length} hint={t("sidebar.languageHint", locale)}>
          <Chip label={t("sidebar.all", locale)} active={language === null} onClick={() => onLanguage(null)} />
          {languages.map(([l, n]) => (
            <Chip key={l} label={l} count={n} active={language === l} onClick={() => onLanguage(language === l ? null : l)} />
          ))}
        </FilterGroup>
      )}

      {topics.length > 0 && (
        <FilterGroup title={t("sidebar.topics", locale)} count={topics.length}>
          <Chip label={t("sidebar.all", locale)} active={topic === null} onClick={() => onTopic(null)} />
          {topics.map(([t, n]) => (
            <Chip key={t} label={t} count={n} active={topic === t} onClick={() => onTopic(topic === t ? null : t)} />
          ))}
        </FilterGroup>
      )}

      {hasFilters && (
        <button
          type="button"
          onClick={onClear}
          className="w-full rounded-md border border-zinc-300 px-3 py-1.5 text-xs text-zinc-600 hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-zinc-500 dark:hover:text-white"
        >
          {t("sidebar.clear", locale)}
        </button>
      )}
    </div>
  );
}

function FilterGroup({
  title,
  count,
  hint,
  children,
}: {
  title: string;
  count: number;
  /** Small qualifier after the count, e.g. "当前榜单内". */
  hint?: string;
  children: React.ReactNode;
}) {
  const label = (
    <>
      {title} <span className="font-normal text-zinc-400">({count}{hint ? ` · ${hint}` : ""})</span>
    </>
  );
  return (
    <div>
      <p className="mb-2 text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">{label}</p>
      {/* Scrollable so a long topic list doesn't push the clear button off-screen. */}
      <div className="flex max-h-72 flex-wrap gap-1.5 overflow-y-auto pr-1">{children}</div>
    </div>
  );
}

function Chip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        active
          ? "inline-flex items-center gap-1 rounded-full border border-zinc-900 bg-zinc-900 px-2.5 py-0.5 text-xs text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
          : "inline-flex items-center gap-1 rounded-full border border-zinc-300 px-2.5 py-0.5 text-xs text-zinc-700 hover:border-zinc-500 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500"
      }
    >
      {label}
      {count !== undefined && <span className={active ? "text-zinc-300 dark:text-zinc-600" : "text-zinc-400"}>{count}</span>}
    </button>
  );
}

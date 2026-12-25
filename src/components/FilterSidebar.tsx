import { t, type Locale } from "../lib/i18n";
import type { PeriodDateGrid } from "../lib/load";

interface Props {
  locale: Locale;
  /** Currently active period key. */
  period?: string;
  /** Period × date navigation. Omit to hide the group. */
  grid?: PeriodDateGrid;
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
 *   1. 时间窗 — one flat row of chips: 今天 · 昨天 · <older dates> · 本周 · 本月.
 *      A single highlighted chip, so period and date can never disagree.
 *      本周/本月 always point at the live page (archived weekly/monthly
 *      snapshots are reachable from the archive index).
 *   2. 语言   — client-side filter within the current snapshot (or links on archive pages)
 *   3. Topics — client-side filter, open by default
 *
 * Search and sort live in the centre column so they sit right above the list.
 */
export function FilterSidebar({
  locale,
  period,
  grid,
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
      {grid && period && (
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400">{t("sidebar.period", locale)}</p>
          {(() => {
            const activeDate = currentDate ?? grid.dates[0];
            const daily = grid.rows.find((r) => r.period === "daily")!;
            const weekly = grid.rows.find((r) => r.period === "weekly")!;
            const monthly = grid.rows.find((r) => r.period === "monthly")!;
            const chip = (href: string, label: string, active: boolean, title: string, mono = false) => (
              <a
                href={href}
                aria-current={active ? "page" : undefined}
                title={title}
                className={
                  (active
                    ? "rounded-full border border-zinc-900 bg-zinc-900 px-2.5 py-0.5 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "rounded-full border border-zinc-300 px-2.5 py-0.5 text-zinc-700 hover:border-zinc-500 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500") +
                  (mono ? " font-mono text-[11px]" : " text-xs")
                }
              >
                {label}
              </a>
            );
            // One flat list: 今天 · 昨天 · <older daily dates> … 本周 · 本月.
            // "今天" is the newest daily snapshot; a specific past date is its
            // daily archive. 本周/本月 resolve to the *current date's* weekly/
            // monthly archive when one exists (so they work on archive pages
            // too), otherwise to the live page.
            const today = daily.cells.find((c) => c.isLatest);
            const yesterday = daily.cells.filter((c) => !c.isLatest && c.href)[0];
            const older = daily.cells.filter((c) => !c.isLatest && c.href).slice(1);
            const pick = (row: typeof daily) =>
              row.cells.find((c) => c.date === activeDate && c.href) ?? row.cells.find((c) => c.isLatest && c.href);
            return (
              <div className="flex max-h-72 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {today?.href && chip(today.href, t("period.daily", locale), period === "daily" && activeDate === today.date, t("period.daily", locale))}
                {yesterday?.href && chip(yesterday.href, t("sidebar.yesterday", locale), period === "daily" && activeDate === yesterday.date, yesterday.date)}
                {older.map((c) => c.href && chip(c.href, c.date.slice(5), period === "daily" && activeDate === c.date, c.date, true))}
                {pick(weekly) && chip(pick(weekly)!.href!, t("period.weekly", locale), period === "weekly", t("period.weekly", locale))}
                {pick(monthly) && chip(pick(monthly)!.href!, t("period.monthly", locale), period === "monthly", t("period.monthly", locale))}
              </div>
            );
          })()}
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

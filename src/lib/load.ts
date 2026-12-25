/**
 * Build-time data access for Astro pages.
 *
 * Uses `import.meta.glob` so Vite bundles the JSON at build time (no fs reads
 * during `astro build`), which keeps the site fully static and lets Astro
 * statically analyse which pages exist for `getStaticPaths`.
 */

import type { LatestIndex, Period, RepoDetails, Snapshot } from "./types";
import type { RepoItem } from "./repoItem";
import { languageSlug, PERIODS } from "./storage";

const snapshots = import.meta.glob<Snapshot>("../data/trending/*/*.json", {
  eager: true,
  import: "default",
});

const latestIndex = import.meta.glob<LatestIndex>("../data/latest.json", {
  eager: true,
  import: "default",
});

// Enrichment records: src/data/details/<owner>/<name>.json
const detailsFiles = import.meta.glob<RepoDetails>("../data/details/*/*.json", {
  eager: true,
  import: "default",
});

const detailsByFullName = new Map<string, RepoDetails>();
for (const [file, d] of Object.entries(detailsFiles)) {
  // Prefer the key from the JSON itself; fall back to parsing the path.
  const key = d.fullName ?? file.match(/\/([^/]+)\/([^/]+)\.json$/)?.slice(1).join("/");
  if (key) detailsByFullName.set(key.toLowerCase(), d);
}

/** Enrichment record for a repo, or null if it was never enriched. */
export function detailsFor(fullName: string): RepoDetails | null {
  return detailsByFullName.get(fullName.toLowerCase()) ?? null;
}

/** Compact entry in `/repo-index.json`: enough to render a card without loading every snapshot. */
export interface RepoIndexEntry {
  fullName: string;
  url: string;
  description: string | null;
  descriptionZh: string | null;
  language: string | null;
  languageColor: string | null;
  totalStars: number;
  forks: number;
  /** Best (lowest) trending rank across every snapshot it appeared in. */
  bestRank: number;
  /** Newest stars-gained value seen, for the "+N today" badge. */
  starsToday: number | null;
  /** Period keys this repo appeared in. */
  periods: Period[];
}

/**
 * Every repo across every snapshot, deduped by `fullName`. The favourites
 * and history pages resolve stored IDs against this at runtime.
 */
export function buildRepoIndex(): Record<string, RepoIndexEntry> {
  const idx = new Map<string, RepoIndexEntry>();
  for (const s of allSnapshots()) {
    for (const r of s.snapshot.repos) {
      const d = detailsFor(r.fullName);
      const prev = idx.get(r.fullName);
      idx.set(r.fullName, {
        fullName: r.fullName,
        url: r.url,
        description: r.description,
        descriptionZh: prev?.descriptionZh ?? d?.descriptionZh ?? null,
        language: r.language,
        languageColor: r.languageColor,
        totalStars: Math.max(prev?.totalStars ?? 0, r.totalStars),
        forks: Math.max(prev?.forks ?? 0, r.forks),
        bestRank: Math.min(prev?.bestRank ?? Infinity, r.rank),
        starsToday: Math.max(prev?.starsToday ?? 0, r.starsToday ?? 0) || null,
        periods: [...new Set([...(prev?.periods ?? []), s.period])],
      });
    }
  }
  return Object.fromEntries([...idx.entries()].sort((a, b) => a[0].localeCompare(b[0])));
}

/**
 * Merge a snapshot's repos with their enrichment records into the shape the
 * `RepoExplorer` island expects. Keeps the island props small by only
 * copying the fields the UI actually renders.
 */
export function toRepoItems(snapshot: Snapshot | null): RepoItem[] {
  if (!snapshot) return [];
  return snapshot.repos.map((r) => {
    const d = detailsFor(r.fullName);
    return {
      ...r,
      details: d
        ? {
            topics: d.topics,
            openIssues: d.openIssues,
            homepage: d.homepage,
            license: d.license,
            createdAt: d.createdAt,
            pushedAt: d.pushedAt,
            readmeExcerpt: d.readmeExcerpt,
            avatarUrl: d.avatarUrl,
          }
        : null,
      // Chinese translation lives on the details record; `undefined` on old
      // records is normalised to null so the island can rely on `!== null`.
      descriptionZh: d?.descriptionZh ?? null,
    };
  });
}

export interface IndexedSnapshot {
  date: string; // YYYY-MM-DD
  period: Period;
  /** Canonical display name from the snapshot JSON (`Rust`), or null for all-languages. */
  language: string | null;
  /** URL slug derived from the filename (`rust`), or null for all-languages. */
  languageSlug: string | null;
  snapshot: Snapshot;
}

function parseKey(file: string): IndexedSnapshot | null {
  // "../data/trending/2026-12-20/weekly.rust.json"
  const m = file.match(/\/(\d{4}-\d{2}-\d{2})\/([a-z]+)(?:\.([a-z0-9-]+))?\.json$/);
  if (!m) return null;
  const [, date, period, slug] = m;
  if (!PERIODS.includes(period as Period)) return null;
  const snapshot = snapshots[file];
  // The JSON's `language` is the display name; the filename only has a slug.
  const language = snapshot.language ?? slug ?? null;
  return { date, period: period as Period, language, languageSlug: slug ?? null, snapshot };
}

/** All snapshots on disk, newest date first. */
export function allSnapshots(): IndexedSnapshot[] {
  return Object.keys(snapshots)
    .map(parseKey)
    .filter((x): x is IndexedSnapshot => x !== null)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/**
 * The most recent snapshot for a (period, language) pair.
 * `language` may be a display name (`Rust`) or a URL slug (`rust`).
 */
export function latestSnapshot(period: Period, language: string | null): IndexedSnapshot | null {
  return (
    allSnapshots().find(
      (s) => s.period === period && (s.language === language || s.languageSlug === language),
    ) ?? null
  );
}

/** Languages that have a snapshot for a given period (newest date that has one). */
export function languagesFor(period: Period): string[] {
  const all = allSnapshots().filter((s) => s.period === period && s.language !== null);
  const seen = new Set<string>();
  for (const s of all) if (s.language) seen.add(s.language);
  return [...seen].sort((a, b) => a.localeCompare(b));
}

/** Every date that has at least one snapshot for the period, newest first. */
export function datesFor(period: Period): string[] {
  const seen = new Set<string>();
  for (const s of allSnapshots()) if (s.period === period) seen.add(s.date);
  return [...seen].sort((a, b) => (a < b ? 1 : -1));
}

/**
 * One cell of the period × date grid shown in the sidebar.
 * `href` is null when that combination has no snapshot (e.g. a day when
 * only the daily crawl ran); the cell renders as a disabled dot.
 */
export interface GridCell {
  period: Period;
  date: string;
  href: string | null;
  /** The live page for this period (newest date). */
  isLatest: boolean;
}

export interface PeriodDateGrid {
  /** Column headers: every date that has any snapshot, newest first. */
  dates: string[];
  /** Rows in display order. */
  rows: Array<{ period: Period; cells: GridCell[] }>;
}

/**
 * Build the period × date navigation grid. `latest(period)` and
 * `archive(period, date)` resolve the URLs for the live and archived pages.
 */
export function buildPeriodDateGrid(hrefs: {
  latest: (period: Period) => string;
  archive: (period: Period, date: string) => string;
}): PeriodDateGrid {
  const dates = new Set<string>();
  const byPeriod = new Map<Period, Set<string>>();
  for (const s of allSnapshots()) {
    dates.add(s.date);
    if (!byPeriod.has(s.period)) byPeriod.set(s.period, new Set());
    byPeriod.get(s.period)!.add(s.date);
  }
  const dateList = [...dates].sort((a, b) => (a < b ? 1 : -1));
  return {
    dates: dateList,
    rows: PERIODS.map((period) => {
      const have = byPeriod.get(period) ?? new Set<string>();
      const latest = latestDateFor(have);
      return {
        period,
        cells: dateList.map((date) => ({
          period,
          date,
          isLatest: date === latest,
          href: !have.has(date) ? null : date === latest ? hrefs.latest(period) : hrefs.archive(period, date),
        })),
      };
    }),
  };
}

function latestDateFor(set: Set<string>): string | null {
  return set.size ? [...set].sort((a, b) => (a < b ? 1 : -1))[0]! : null;
}

/** Slug for a language as used in URLs. */
export function langSlug(language: string | null): string | null {
  return languageSlug(language);
}

/**
 * Prefix a site-relative path with the configured `base`.
 * `import.meta.env.BASE_URL` may be `/gitfun` or `/gitfun/` depending on how
 * Astro normalises it, so always join through here to avoid `/gitfunarchive/`.
 */
export function withBase(path = ""): string {
  const root = import.meta.env.BASE_URL.replace(/\/$/, "");
  const tail = path.replace(/^\//, "");
  return tail ? `${root}/${tail}` : `${root}/`;
}

export function latest(): LatestIndex | null {
  const keys = Object.keys(latestIndex);
  return keys.length ? latestIndex[keys[0]] : null;
}

export const PERIOD_LABEL: Record<Period, { short: string; delta: string; title: string }> = {
  daily: { short: "今天", delta: "stars today", title: "今日 Trending" },
  weekly: { short: "本周", delta: "stars this week", title: "本周 Trending" },
  monthly: { short: "本月", delta: "stars this month", title: "本月 Trending" },
};

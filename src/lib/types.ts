/**
 * Shared types for GitHub trending data.
 *
 * A `Snapshot` is one successful crawl of github.com/trending for a given
 * period + language at a point in time. Snapshots are stored as JSON under
 * `src/data/` and consumed at build time by Astro pages.
 */

export type Period = "daily" | "weekly" | "monthly";

export interface TrendingRepo {
  /** `owner/name`, e.g. `vercel/next.js` */
  fullName: string;
  owner: string;
  name: string;
  url: string;
  description: string | null;
  /** Primary programming language, e.g. `TypeScript`. `null` when GitHub shows none. */
  language: string | null;
  /** Hex colour GitHub assigns to the language (from the trending page dot). */
  languageColor: string | null;
  totalStars: number;
  forks: number;
  /** Stars gained during the period. `null` when GitHub doesn't show it (e.g. API fallback). */
  starsToday: number | null;
  /** 1-based rank within the snapshot. */
  rank: number;
}

/**
 * Extra metadata fetched from the GitHub REST API after a crawl.
 *
 * Stored separately from snapshots in `src/data/details/<owner>/<name>.json`
 * so it can be reused across every period/language a repo appears in, and
 * refreshed independently. Absent on repos that were never enriched.
 */
export interface RepoDetails {
  fullName: string;
  /** ISO timestamp of when this record was fetched. */
  fetchedAt: string;
  /** GitHub topics (lowercase slugs). Empty when the repo has none. */
  topics: string[];
  openIssues: number;
  homepage: string | null;
  /** SPDX id, e.g. `MIT`, `Apache-2.0`. `null` for no license. */
  license: string | null;
  createdAt: string | null;
  pushedAt: string | null;
  /** First paragraph(s) of the README, stripped of markup. `null` when absent. */
  readmeExcerpt: string | null;
  /** Owner avatar URL, for the detail header. */
  avatarUrl: string | null;
  /**
   * Simplified Chinese translation of the repo description, or `null` when it
   * was never translated (already Chinese, too short, or both providers
   * failed). The English description stays on `TrendingRepo` untouched.
   */
  descriptionZh: string | null;
}

export interface Snapshot {
  /** ISO timestamp of when the crawl ran. */
  fetchedAt: string;
  /** Which trending window this snapshot covers. */
  period: Period;
  /** Language filter, or `null` for the all-languages page. */
  language: string | null;
  /**
   * How the data was obtained.
   * - `scrape`: parsed from github.com/trending (canonical source)
   * - `api`: approximated via the GitHub Search API (fallback when scraping fails)
   */
  source: "scrape" | "api";
  repos: TrendingRepo[];
}

/** Compact summary written to `src/data/latest.json` for the home page and RSS. */
export interface LatestIndex {
  /** ISO timestamp of the newest crawl. */
  updatedAt: string;
  /** Periods that have at least one snapshot. */
  periods: Period[];
  /** All languages seen across all snapshots (display names, sorted). */
  languages: string[];
  /** Date keys (YYYY-MM-DD) that have at least one snapshot, newest first. */
  dates: string[];
}

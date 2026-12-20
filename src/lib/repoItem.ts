/**
 * Repo item as passed from Astro into the island.
 * `TrendingRepo` plus an optional enrichment record merged in.
 */
export interface RepoItem {
  fullName: string;
  owner: string;
  name: string;
  url: string;
  description: string | null;
  /** Simplified Chinese translation of `description`; null when unavailable (UI falls back to English). */
  descriptionZh: string | null;
  language: string | null;
  languageColor: string | null;
  totalStars: number;
  forks: number;
  starsToday: number | null;
  rank: number;
  /** Present only when the crawl enriched this repo. */
  details: {
    topics: string[];
    openIssues: number;
    homepage: string | null;
    license: string | null;
    createdAt: string | null;
    pushedAt: string | null;
    readmeExcerpt: string | null;
    avatarUrl: string | null;
  } | null;
}

export interface SimilarItem {
  repo: RepoItem;
  score: number;
  sharedTopics: string[];
}

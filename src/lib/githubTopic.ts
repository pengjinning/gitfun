/**
 * Search repos on GitHub from the browser — by keyword or by topic.
 *
 * Uses the Search API anonymously: no token, so the limit is 10 requests
 * per minute (per IP) and 60/h for the core API. That's plenty for a user
 * clicking a few tags; results are cached in localStorage for a day so the
 * same topic isn't re-fetched, and a 403/429 with `Retry-After` surfaces as
 * a readable message instead of a silent failure.
 *
 * Results are mapped onto `RepoItem` so the right column can reuse the same
 * card components as the in-snapshot "similar" list. Fields we don't get
 * from search (rank, starsToday, details) are filled with neutral defaults.
 */

import type { RepoItem } from "./repoItem";

export interface TopicResult {
  repos: RepoItem[];
  /** Total repos GitHub reports for this topic (can be large; UI shows it as "~N"). */
  total: number;
}

export class RateLimitedError extends Error {
  constructor(public retryAfterSec: number) {
    super(`rate-limited: retry after ${retryAfterSec}s`);
  }
}

const CACHE_KEY = "gitfun_topic_cache";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const PER_PAGE = 8;
/** Keyword search fills the centre column, so show more. */
const SEARCH_PER_PAGE = 12;
const MAX_CACHE_ENTRIES = 60;

interface CacheEntry {
  at: number;
  data: TopicResult;
}

function readCache(): Record<string, CacheEntry> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}") as Record<string, CacheEntry>;
  } catch {
    return {};
  }
}

function writeCache(cache: Record<string, CacheEntry>): void {
  // Evict oldest entries so the cache doesn't grow without bound.
  const entries = Object.entries(cache).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_CACHE_ENTRIES);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* quota exceeded — cache is best-effort */
  }
}

interface SearchItem {
  full_name: string;
  owner: { login: string; avatar_url?: string };
  name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  topics?: string[];
  created_at?: string;
  pushed_at?: string;
}

/** Validate a topic slug before it goes into a query: GitHub topics are `[a-z0-9-]`. */
export function isValidTopic(topic: string): boolean {
  return /^[a-z0-9-]{1,50}$/.test(topic);
}

/**
 * Free-text keyword search (`q=<terms>`), sorted by stars.
 * The query is trimmed and capped in length; GitHub's own qualifiers
 * (`language:`, `stars:>1000`, …) are passed through untouched so power users
 * can use them. Results are cached per normalised query.
 */
export async function searchGitHub(query: string, fetchImpl: typeof fetch = fetch): Promise<TopicResult> {
  const q = query.trim().replace(/\s+/g, " ").slice(0, 200);
  if (q.length < 2) throw new Error("query too short");
  return runSearch(q, `q:${q.toLowerCase()}`, SEARCH_PER_PAGE, fetchImpl);
}

/** All repos tagged with `topic`, sorted by stars. */
export async function searchByTopic(topic: string, fetchImpl: typeof fetch = fetch): Promise<TopicResult> {
  if (!isValidTopic(topic)) throw new Error(`invalid topic: ${topic}`);
  return runSearch(`topic:${topic}`, `t:${topic}`, PER_PAGE, fetchImpl);
}

async function runSearch(q: string, cacheKey: string, perPage: number, fetchImpl: typeof fetch): Promise<TopicResult> {
  const cache = readCache();
  const hit = cache[cacheKey];
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data;

  const params = new URLSearchParams({ q, sort: "stars", order: "desc", per_page: String(perPage) });
  const res = await fetchImpl(`https://api.github.com/search/repositories?${params}`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "gitfun" },
  });

  if (res.status === 403 || res.status === 429) {
    const ra = res.headers.get("retry-after");
    const remaining = res.headers.get("x-ratelimit-remaining");
    // Secondary rate limits send Retry-After; the primary one just hits 0 remaining.
    const secs = ra ? parseInt(ra, 10) : 60;
    if (remaining === "0" || ra) throw new RateLimitedError(secs);
  }
  if (!res.ok) throw new Error(`github ${res.status}`);

  const data = (await res.json()) as { total_count?: number; items?: SearchItem[] };
  const repos: RepoItem[] = (data.items ?? []).map((it, i) => ({
    fullName: it.full_name,
    owner: it.owner.login,
    name: it.name,
    url: it.html_url,
    description: it.description?.trim() || null,
    descriptionZh: null,
    language: it.language,
    languageColor: null,
    totalStars: it.stargazers_count,
    forks: it.forks_count,
    starsToday: null,
    rank: i + 1,
    details:
      it.topics && it.topics.length > 0
        ? {
            topics: it.topics,
            openIssues: 0,
            homepage: null,
            license: null,
            createdAt: it.created_at ?? null,
            pushedAt: it.pushed_at ?? null,
            readmeExcerpt: null,
            avatarUrl: it.owner.avatar_url ?? null,
          }
        : null,
  }));

  const result: TopicResult = { repos, total: data.total_count ?? repos.length };
  cache[cacheKey] = { at: Date.now(), data: result };
  writeCache(cache);
  return result;
}

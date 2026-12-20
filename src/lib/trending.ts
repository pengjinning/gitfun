/**
 * GitHub trending fetchers.
 *
 * Two sources are implemented and share the same output shape:
 *
 * 1. `scrapeTrending` — parses github.com/trending HTML with cheerio. This is
 *    the canonical source: it matches exactly what users see on the site,
 *    including per-language filtering and "N stars today" deltas.
 *
 * 2. `fetchTrendingViaApi` — approximates trending with the GitHub Search API
 *    (repos created recently, sorted by stars). It is not equivalent to the
 *    trending page but gives a reasonable fallback when scraping is blocked or
 *    the markup changes. Uses `GITHUB_TOKEN` if present to raise rate limits.
 */

import * as cheerio from "cheerio";
import type { Period, Snapshot, TrendingRepo } from "./types";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

/** Parse GitHub's human-readable count ("3,014" → 3014, "1.2k" → 1200). */
export function parseCount(text: string | null | undefined): number {
  if (!text) return 0;
  const cleaned = text.replace(/,/g, "").trim();
  const m = cleaned.match(/^([\d.]+)\s*([kKmM])?$/);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  if (Number.isNaN(n)) return 0;
  const mult = m[2]?.toLowerCase();
  if (mult === "k") return Math.round(n * 1_000);
  if (mult === "m") return Math.round(n * 1_000_000);
  return Math.round(n);
}

/** Parse "351 stars today" → 351. Returns `null` when absent. */
export function parseStarsDelta(text: string | null | undefined): number | null {
  if (!text) return null;
  const m = text.replace(/,/g, "").match(/(\d+)\s+stars?\s+(today|this\s+week|this\s+month)/i);
  return m ? parseInt(m[1], 10) : null;
}

/** Convert a language display name to the value GitHub's trending page expects. */
function languageQueryParam(language: string): string {
  // URLSearchParams encodes the value, so pass the raw lowercase name.
  // GitHub accepts display names verbatim in `?language=` (e.g. `c++`, `c#`).
  return language.toLowerCase();
}

/** Sleep helper for polite pacing between requests. */
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Fetch with a few retries and exponential backoff. Transient network blips
 * ("fetch failed") are common when hitting github.com repeatedly in one run;
 * retrying before falling back to the API keeps us on the canonical source.
 */
async function fetchWithRetry(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  attempts = 3,
): Promise<Response> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetchImpl(url, init);
      // Only retry on rate-limit / server errors, not on 4xx like 404.
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}`);
        if (i < attempts - 1) {
          await sleep(1000 * 2 ** i);
          continue;
        }
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) await sleep(1000 * 2 ** i);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/**
 * Scrape one trending page.
 *
 * Selectors verified against the live markup:
 *   article.Box-row                      one repo row
 *     h2.h3 > a.Link[href]              "/owner/name"
 *     p.col-9                           description (may be absent)
 *     span[itemprop=programmingLanguage] language name
 *     span.repo-language-color[style]   "background-color: #3572A5"
 *     a[href$="/stargazers"]            total stars
 *     a[href$="/forks"]                 forks
 *     span.float-sm-right               "351 stars today"
 */
export async function scrapeTrending(
  period: Period,
  language: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<TrendingRepo[]> {
  const params = new URLSearchParams({ since: period });
  if (language) params.set("language", languageQueryParam(language));

  const url = `https://github.com/trending?${params.toString()}`;
  const res = await fetchWithRetry(
    url,
    {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
    },
    fetchImpl,
  );
  if (!res.ok) {
    throw new Error(`GitHub trending responded ${res.status} for ${url}`);
  }
  const html = await res.text();

  const $ = cheerio.load(html);
  const repos: TrendingRepo[] = [];

  $("article.Box-row").each((_, el) => {
    const row = $(el);
    const anchor = row.find("h2 a").first();
    const href = anchor.attr("href")?.trim();
    if (!href) return;

    const fullName = href.replace(/^\/+/, "").replace(/\/+$/, "");
    const [owner, name] = fullName.split("/");
    if (!owner || !name) return;

    const descriptionText = row.find("p.col-9").first().text().replace(/\s+/g, " ").trim();
    const description = descriptionText || null;

    const langEl = row.find('span[itemprop="programmingLanguage"]').first();
    const languageName = langEl.text().trim() || null;
    const colorStyle = row.find("span.repo-language-color").first().attr("style") ?? "";
    const colorMatch = colorStyle.match(/#[0-9a-fA-F]{3,6}/);

    const stars = parseCount(row.find('a[href$="/stargazers"]').first().text());
    const forks = parseCount(row.find('a[href$="/forks"]').first().text());
    const starsToday = parseStarsDelta(row.find("span.float-sm-right").last().text());

    repos.push({
      fullName,
      owner,
      name,
      url: `https://github.com/${fullName}`,
      description,
      language: languageName,
      languageColor: colorMatch ? colorMatch[0] : null,
      totalStars: stars,
      forks,
      starsToday,
      rank: repos.length + 1,
    });
  });

  if (repos.length === 0) {
    throw new Error(
      `No repositories parsed from ${url}. The trending page markup may have changed or the request was blocked.`,
    );
  }
  return repos;
}

/** Window (days) the Search API uses to approximate each trending period. */
const API_WINDOW_DAYS: Record<Period, number> = { daily: 7, weekly: 30, monthly: 90 };

/**
 * Approximate trending via the GitHub Search API.
 *
 * Finds repos created within the period window, sorted by star count, and
 * optionally filtered by language. `starsToday` is left `null` because the
 * Search API cannot tell us how many stars were gained in a window.
 */
export async function fetchTrendingViaApi(
  period: Period,
  language: string | null,
  limit = 25,
  fetchImpl: typeof fetch = fetch,
): Promise<TrendingRepo[]> {
  const since = new Date(Date.now() - API_WINDOW_DAYS[period] * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const query = [`created:>=${since}`, "fork:false"];
  if (language) query.push(`language:${JSON.stringify(language)}`);

  const params = new URLSearchParams({
    q: query.join(" "),
    sort: "stars",
    order: "desc",
    per_page: String(Math.min(limit, 100)),
  });

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "gitfun-trending",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetchWithRetry(`https://api.github.com/search/repositories?${params}`, { headers }, fetchImpl);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`GitHub Search API responded ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as {
    items?: Array<{
      full_name: string;
      owner: { login: string };
      name: string;
      html_url: string;
      description: string | null;
      language: string | null;
      stargazers_count: number;
      forks_count: number;
    }>;
  };

  return (data.items ?? []).map((item, i) => ({
    fullName: item.full_name,
    owner: item.owner.login,
    name: item.name,
    url: item.html_url,
    description: item.description?.trim() || null,
    language: item.language,
    languageColor: null,
    totalStars: item.stargazers_count,
    forks: item.forks_count,
    starsToday: null,
    rank: i + 1,
  }));
}

export interface FetchResult {
  snapshot: Snapshot;
  /** Any non-fatal problem encountered (scrape failed → API used, etc.). */
  warning?: string;
}

/**
 * Fetch one (period, language) pair: try scraping first, fall back to the API.
 * `fetchedAt` is passed in so every snapshot in a single run shares a timestamp.
 */
export async function fetchSnapshot(
  period: Period,
  language: string | null,
  fetchedAt: string,
  fetchImpl: typeof fetch = fetch,
): Promise<FetchResult> {
  let warning: string | undefined;
  try {
    const repos = await scrapeTrending(period, language, fetchImpl);
    return { snapshot: { fetchedAt, period, language, source: "scrape", repos } };
  } catch (scrapeErr) {
    warning = `scrape failed for ${period}/${language ?? "all"}: ${
      scrapeErr instanceof Error ? scrapeErr.message : String(scrapeErr)
    }`;
  }
  const repos = await fetchTrendingViaApi(period, language, 25, fetchImpl);
  return { snapshot: { fetchedAt, period, language, source: "api", repos }, warning };
}

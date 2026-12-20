/**
 * Enrich crawled repos with metadata from the GitHub REST API.
 *
 * After a crawl we know ~200 distinct repos across all periods/languages.
 * For each one we fetch:
 *   GET /repos/{owner}/{name}        topics, license, issues, dates, avatar
 *   GET /repos/{owner}/{name}/readme README, for a plain-text excerpt
 *
 * Records are cached in `src/data/details/<owner>/<name>.json` and reused
 * across every snapshot a repo appears in. Records younger than
 * {@link DETAILS_TTL_MS} are skipped, so a typical run only enriches repos
 * that are new to the trending lists.
 *
 * Needs `GITHUB_TOKEN` for a usable rate limit (5000/h vs 60/h anonymous).
 * Without it we still try, but stop as soon as the remaining budget gets low
 * rather than burning the limit and failing.
 */

import { detailsAreFresh, loadDetails, saveDetails } from "./storage";
import type { RepoDetails } from "./types";

const API = "https://api.github.com";
const USER_AGENT = "gitfun-trending";

/**
 * Stop before we hit the wall; leave room for the next scheduled run.
 * Expressed as a fraction of the rate limit so it's sensible both for the
 * anonymous 60/h (keeps ~6) and the authenticated 5000/h (keeps ~250).
 */
const MIN_REMAINING_FRACTION = 0.05;
/** Max chars kept from the README. Enough for a summary, small enough to commit. */
const README_EXCERPT_CHARS = 700;

interface RepoApi {
  full_name: string;
  topics?: string[];
  open_issues_count?: number;
  homepage?: string | null;
  license?: { spdx_id?: string | null } | null;
  created_at?: string | null;
  pushed_at?: string | null;
  owner?: { avatar_url?: string } | null;
}

export interface EnrichOptions {
  /** Repo full names to enrich. */
  fullNames: string[];
  /** Skip refetch when the cached record is younger than TTL. Default true. */
  incremental?: boolean;
  fetchImpl?: typeof fetch;
  /** Hook for progress reporting. */
  onProgress?: (done: number, total: number, fullName: string, status: EnrichStatus) => void;
}

export type EnrichStatus = "fetched" | "cached" | "skipped" | "failed";

export interface EnrichResult {
  fetched: number;
  cached: number;
  failed: number;
  /** True when we stopped early because the API budget ran low. */
  rateLimited: boolean;
  failures: Array<{ fullName: string; error: string }>;
}

function authHeaders(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": USER_AGENT,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

function remainingFrom(res: Response): { remaining: number; limit: number } | null {
  const rem = res.headers.get("x-ratelimit-remaining");
  const lim = res.headers.get("x-ratelimit-limit");
  if (rem === null) return null;
  const remaining = parseInt(rem, 10);
  const limit = lim !== null ? parseInt(lim, 10) : 60;
  if (Number.isNaN(remaining)) return null;
  return { remaining, limit: Number.isNaN(limit) ? 60 : limit };
}

/**
 * Headings that begin the *tail* of a README. Reaching one means the
 * summary is over. Deliberately does NOT include "Getting started" /
 * "Installation": many projects put their one-paragraph pitch right under
 * those headings (e.g. next.js), so cutting there would drop the best text.
 */
const CUTOFF_HEADINGS =
  /^(contributing|license|acknowledge?ments?|citation|code of conduct|security policy|support|community|badges?|star history)\b/i;

/** Things that are layout, not prose. Removed as whole blocks before scoring. */
const HTML_BLOCK_RE =
  /<!--[\s\S]*?-->|<(picture|table|thead|tbody|tr|td|th|div|p|section|nav|header|footer|details|summary|picture)\b[^>]*>[\s\S]*?<\/\1\s*>|<br\s*\/?>/gi;

/** A line that is only badges/images/links/HTML with no real prose. */
function isJunkLine(line: string): boolean {
  const t = line.trim();
  if (!t) return true;
  // Only images / html tags left
  if (/^(\s*(!\[[^\]]*\]\([^)]*\)|<[^>]+>|\[[^\]]*\]\([^)]*\)|↗|\||\s)+\s*)$/.test(t)) return true;
  // A bare link with optional arrow / separator
  if (/^\[?([^\]]{0,80})\]?\([^)]*\)\s*[↗→|·]?\s*$/.test(t) && !/[.!?。！？]$/.test(t)) return true;
  // Pure separator
  if (/^(---+|\*\*\*+|===+|\|\s*-+\s*(\|\s*-+\s*)*)$/.test(t)) return true;
  // "About the project" tables that leak as `Name · X · Licenses · Y`
  if(/^(name|licenses?|copyright|official links|research|website|homepage)\s*[·|:]/i.test(t)) return true;
  return false;
}

/** Count real words: Latin words of 3+ letters, or CJK characters (each counts). */
function wordCount(s: string): number {
  const latin = s.match(/[A-Za-z]{3,}/g)?.length ?? 0;
  const cjk = s.match(/[\u4e00-\u9fff\u3400-\u4dbf\u3040-\u30ff]/g)?.length ?? 0;
  return latin + Math.ceil(cjk / 2);
}

/** Remove inline markup but keep readable text. */
function cleanInline(line: string): string {
  return line
    .replace(/<[^>]+>/g, " ") // stray inline html
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links → text
    .replace(/^#+\s*/, "")
    .replace(/^>\s?/, "")
    .replace(/^[-*+]\s+(\[[ x]\]\s+)?/, "")
    .replace(/^\d+\.\s+/, "")
    .replace(/\|/g, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Turn README markdown into a short plain-text excerpt.
 *
 * Works on *blocks* separated by blank lines rather than lines, because real
 * READMEs are full of badge tables and `<picture>` wrappers that only make
 * sense as a unit. Each block is scored and the best few are kept, in order,
 * until the budget is spent. Stops at tail sections like "Contributing".
 *
 * Falls back to a looser pass if the strict scorer keeps nothing (some READMEs
 * are almost entirely HTML), so we still return *something* rather than null.
 */
export function extractReadmeExcerpt(markdown: string): string | null {
  if (!markdown.trim()) return null;
  return strictExcerpt(markdown) ?? looseExcerpt(markdown);
}

function strictExcerpt(markdown: string): string | null {
  const withoutHtml = markdown.replace(HTML_BLOCK_RE, "\n\n");
  const blocks = withoutHtml.split(/\n\s*\n/);

  const kept: string[] = [];
  let budget = README_EXCERPT_CHARS;
  let skippedTitle = false;

  for (const raw of blocks) {
    const lines = raw.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim().length > 0);
    if (lines.length === 0) continue;

    // Stop at sections that are never part of a summary.
    const first = lines[0];
    if (/^#{1,6}\s+/.test(first) && CUTOFF_HEADINGS.test(first.replace(/^#+\s+/, ""))) break;

    // Drop the H1 (project name) — the UI already shows it.
    if (/^#\s+/.test(first) && !skippedTitle) {
      skippedTitle = true;
      continue;
    }

    // Score: prose lines count, link/image-only lines subtract.
    let prose = 0;
    let junk = 0;
    const cleaned: string[] = [];
    for (const l of lines) {
      if (isJunkLine(l)) {
        junk++;
        continue;
      }
      const c = cleanInline(l);
      if (!c || c.length < 2 || isJunkLine(c)) {
        junk++;
        continue;
      }
      // Lines with fewer than two real words (Latin or CJK) are still junk.
      if (wordCount(c) < 2) {
        junk++;
        continue;
      }
      prose++;
      cleaned.push(c);
    }
    if (prose === 0) continue;
    // A block that is more junk than prose (badge rows, link farms) is skipped.
    if (junk > prose) continue;

    const text = cleaned.join(" ").replace(/\s+/g, " ").trim();
    if (text.length < 20) continue;

    const piece = text.length > budget ? text.slice(0, budget).replace(/\s+\S*$/, "") + "…" : text;
    kept.push(piece);
    budget -= piece.length;
    // Two paragraphs is plenty for a summary; a third is usually metadata.
    if (budget <= 0 || kept.length >= 2) break;
  }

  return kept.join("\n\n").trim() || null;
}

/** Last resort: strip markup, return the first paragraph with real words. */
function looseExcerpt(markdown: string): string | null {
  const text = markdown
    .replace(/```[\s\S]*?```/g, "\n\n")
    .replace(HTML_BLOCK_RE, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split("\n")
    .map((l) => l.replace(/^#+\s*/, "").replace(/[*_`~]/g, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const words = (s: string) => wordCount(s);
  const para = text.find((l) => l.length >= 40 && words(l) >= 4 && !/^(npm|yarn|pnpm|pip|cargo|docker|git clone)\b/.test(l));
  if (!para) return null;
  return para.length > README_EXCERPT_CHARS ? para.slice(0, README_EXCERPT_CHARS).replace(/\s+\S*$/, "") + "…" : para;
}

/** Decode the base64 `content` returned by `GET /readme` (handles line wraps). */
export function decodeBase64(content: string): string {
  return Buffer.from(content.replace(/\n/g, ""), "base64").toString("utf8");
}

async function fetchRepo(
  fullName: string,
  fetchImpl: typeof fetch,
): Promise<{ repo: RepoApi; readme: string | null; remaining: { remaining: number; limit: number } | null }> {
  const headers = authHeaders();
  const repoRes = await fetchImpl(`${API}/repos/${fullName}`, { headers });
  if (!repoRes.ok) {
    const body = await repoRes.text().catch(() => "");
    throw Object.assign(new Error(`repo ${repoRes.status}: ${body.slice(0, 120)}`), {
      rateLimited: repoRes.status === 403 || repoRes.status === 429,
    });
  }
  const repo = (await repoRes.json()) as RepoApi;
  const remaining = remainingFrom(repoRes);

  // README is optional; a 404 just means "no readme", not a failure.
  const readmeRes = await fetchImpl(`${API}/repos/${fullName}/readme`, { headers });
  let readme: string | null = null;
  if (readmeRes.ok) {
    const data = (await readmeRes.json()) as { content?: string; encoding?: string };
    if (data.content && data.encoding === "base64") readme = decodeBase64(data.content);
  }

  return { repo, readme, remaining };
}

/**
 * Enrich a set of repos. Never throws for individual failures; they are
 * collected in `failures`. Returns counts so the caller can log a summary.
 */
export async function enrichRepos({
  fullNames,
  incremental = true,
  fetchImpl = fetch,
  onProgress,
}: EnrichOptions): Promise<EnrichResult> {
  const result: EnrichResult = {
    fetched: 0,
    cached: 0,
    failed: 0,
    rateLimited: false,
    failures: [],
  };
  // Dedupe while preserving order.
  const unique = [...new Set(fullNames)];
  const total = unique.length;

  for (const [i, fullName] of unique.entries()) {
    const report = (status: EnrichStatus) => onProgress?.(i + 1, total, fullName, status);

    if (incremental) {
      const cached = await loadDetails(fullName);
      if (detailsAreFresh(cached)) {
        result.cached++;
        report("cached");
        continue;
      }
    }

    try {
      const { repo, readme, remaining } = await fetchRepo(fullName, fetchImpl);
      const details: RepoDetails = {
        fullName,
        fetchedAt: new Date().toISOString(),
        topics: (repo.topics ?? []).map((t) => t.toLowerCase()),
        openIssues: repo.open_issues_count ?? 0,
        homepage: repo.homepage?.trim() || null,
        license: repo.license?.spdx_id && repo.license.spdx_id !== "NOASSERTION" ? repo.license.spdx_id : null,
        createdAt: repo.created_at ?? null,
        pushedAt: repo.pushed_at ?? null,
        readmeExcerpt: readme ? extractReadmeExcerpt(readme) : null,
        avatarUrl: repo.owner?.avatar_url ?? null,
        descriptionZh: null,
      };
      await saveDetails(details);
      result.fetched++;
      report("fetched");

      if (remaining && remaining.remaining <= Math.max(5, remaining.limit * MIN_REMAINING_FRACTION)) {
        result.rateLimited = true;
        report("skipped");
        break;
      }
    } catch (err) {
      result.failed++;
      const msg = err instanceof Error ? err.message : String(err);
      result.failures.push({ fullName, error: msg });
      report("failed");
      // A 403/429 on the repo call means we're out of budget — stop here.
      if ((err as { rateLimited?: boolean }).rateLimited) {
        result.rateLimited = true;
        break;
      }
    }
  }

  return result;
}

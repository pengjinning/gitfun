/**
 * "Similar repos" scoring.
 *
 * Used at build time to fill the right-hand column. Scores a candidate
 * against a target repo using, in order of weight:
 *
 *   1. Shared GitHub topics — strongest signal. Each shared topic adds a
 *      fixed bonus, then the raw overlap is normalised by Jaccard so repos
 *      with 30 topics don't win just by volume.
 *   2. Same primary language — a modest, always-available signal.
 *   3. Description token overlap — fallback when either side has no topics.
 *      Stopwords and very short tokens are ignored.
 *
 * Repos from the same owner get a small penalty so one organisation doesn't
 * fill the whole column. Candidates with a score of 0 are dropped.
 *
 * Pure and dependency-free so it can run identically at build time and in tests.
 */

import type { TrendingRepo } from "./types";

/** Only what the scorer needs; both full `RepoDetails` and slimmed island props satisfy this. */
export interface TopicSource {
  topics: string[];
}

export interface SimilarCandidate<R extends TrendingRepo = TrendingRepo> {
  repo: R;
  details: TopicSource | null;
}

export interface SimilarResult<R extends TrendingRepo = TrendingRepo> {
  repo: R;
  score: number;
  /** Shared topics, for rendering "also tagged: ai, cli". */
  sharedTopics: string[];
}

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "based", "build", "building", "by", "for", "from", "in",
  "is", "it", "library", "of", "on", "simple", "that", "the", "to", "tool", "tools", "using",
  "with", "your", "fast", "open", "source", "framework", "support", "supports",
]);

/** Tokenise a description into lowercase words, dropping stopwords/short tokens. */
export function tokens(text: string | null | undefined): Set<string> {
  if (!text) return new Set();
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9+#]+/)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export interface ScoreWeights {
  /** Bonus per shared topic. Default 3. */
  perTopic: number;
  /** Extra multiplier on topic Jaccard. Default 6. */
  topicJaccard: number;
  /** Bonus when primary language matches. Default 2. */
  language: number;
  /** Multiplier on description-token Jaccard. Default 4. */
  descriptionJaccard: number;
  /** Penalty when both repos share an owner. Default 1.5. */
  sameOwnerPenalty: number;
}

export const DEFAULT_WEIGHTS: ScoreWeights = {
  perTopic: 3,
  topicJaccard: 6,
  language: 2,
  descriptionJaccard: 4,
  sameOwnerPenalty: 1.5,
};

/** Score `candidate` against `target`. Higher is more similar; 0 = unrelated. */
export function scoreSimilarity<R extends TrendingRepo>(
  target: SimilarCandidate<R>,
  candidate: SimilarCandidate<R>,
  weights: ScoreWeights = DEFAULT_WEIGHTS,
): SimilarResult<R> | null {
  if (target.repo.fullName === candidate.repo.fullName) return null;

  const targetTopics = new Set(target.details?.topics ?? []);
  const candTopics = new Set(candidate.details?.topics ?? []);
  const sharedTopics = [...targetTopics].filter((t) => candTopics.has(t));

  let score = 0;
  if (sharedTopics.length > 0) {
    score += sharedTopics.length * weights.perTopic + jaccard(targetTopics, candTopics) * weights.topicJaccard;
  }

  if (target.repo.language && target.repo.language === candidate.repo.language) {
    score += weights.language;
  }

  // Description overlap only matters when topics give us little to work with.
  if (sharedTopics.length === 0) {
    score += jaccard(tokens(target.repo.description), tokens(candidate.repo.description)) * weights.descriptionJaccard;
  }

  if (target.repo.owner === candidate.repo.owner) score -= weights.sameOwnerPenalty;

  return score > 0 ? { repo: candidate.repo, score, sharedTopics } : null;
}

/**
 * Rank `candidates` by similarity to `target`.
 * Returns at most `limit` results, highest score first, with stable
 * ordering for ties (by total stars desc, then name).
 *
 * Generic over the repo type so callers that pass richer items (e.g. the
 * island's `RepoItem`) get those same items back, uncast.
 */
export function findSimilar<R extends TrendingRepo>(
  target: SimilarCandidate<R>,
  candidates: SimilarCandidate<R>[],
  limit = 6,
  weights: ScoreWeights = DEFAULT_WEIGHTS,
): SimilarResult<R>[] {
  return candidates
    .map((c) => scoreSimilarity<R>(target, c, weights))
    .filter((r): r is SimilarResult<R> => r !== null)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.repo.totalStars - a.repo.totalStars ||
        a.repo.fullName.localeCompare(b.repo.fullName),
    )
    .slice(0, limit);
}
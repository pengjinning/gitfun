/**
 * Translate repo descriptions and persist them into the details cache.
 *
 * Runs after enrichment in the crawl. Input is the deduplicated set of
 * `{ fullName, description }` seen across every snapshot in this run, because
 * the description lives on the trending row, not in `RepoDetails`.
 *
 * Incremental: a repo whose details already carry a `descriptionZh` is
 * skipped. Enrichment resets `descriptionZh` to null every 24h when it
 * refreshes a record, which naturally re-queues stale translations.
 *
 * No `GITHUB_TOKEN` is needed. Set `TRANSLATE_PROVIDER=google|mymemory|both`
 * to override provider order (default `both`).
 */

import { loadDetails, saveDetails } from "./storage";
import { translateMany } from "./translate";
import type { RepoDetails } from "./types";

export interface TranslateTarget {
  fullName: string;
  description: string | null;
}

export interface TranslatePassOptions {
  targets: TranslateTarget[];
  /** Skip repos that already have a translation. Default true. */
  incremental?: boolean;
  fetchImpl?: typeof fetch;
  onProgress?: (done: number, total: number, name: string, status: "translated" | "cached" | "skipped" | "failed") => void;
}

export interface TranslatePassResult {
  translated: number;
  cached: number;
  skipped: number;
  failed: number;
  viaGoogle: number;
  viaMyMemory: number;
  /** FullNames whose details file was missing so nothing could be written. */
  missingDetails: string[];
}

/**
 * Translate the descriptions of `targets` and write `descriptionZh` back to
 * each repo's details record. Never throws for individual failures.
 */
export async function translateDescriptions({
  targets,
  incremental = true,
  fetchImpl = fetch,
  onProgress,
}: TranslatePassOptions): Promise<TranslatePassResult> {
  const result: TranslatePassResult = {
    translated: 0,
    cached: 0,
    skipped: 0,
    failed: 0,
    viaGoogle: 0,
    viaMyMemory: 0,
    missingDetails: [],
  };

  // Dedupe by fullName, keeping the first description seen.
  const unique = new Map<string, string | null>();
  for (const t of targets) if (!unique.has(t.fullName)) unique.set(t.fullName, t.description);

  // Load existing details up front so we know what to skip and where to write.
  const details = new Map<string, RepoDetails | null>();
  const queue: Array<{ fullName: string; description: string | null; details: RepoDetails }> = [];
  let done = 0;
  const total = unique.size;

  for (const [fullName, description] of unique) {
    done++;
    const d = await loadDetails(fullName);
    details.set(fullName, d);
    if (!d) {
      result.missingDetails.push(fullName);
      onProgress?.(done, total, fullName, "skipped");
      continue;
    }
    // `undefined` means the record predates translation support → treat as null.
    if (incremental && d.descriptionZh != null) {
      result.cached++;
      onProgress?.(done, total, fullName, "cached");
      continue;
    }
    queue.push({ fullName, description, details: d });
  }

  if (queue.length === 0) return result;

  const { results, stats } = await translateMany(
    queue.map((q) => q.description),
    {
      fetchImpl,
      onProgress: (i, n, via) => {
        const q = queue[i - 1];
        if (q) onProgress?.(i, n, q.fullName, via === "failed" ? "failed" : "translated");
      },
    },
  );
  result.viaGoogle = stats.viaGoogle;
  result.viaMyMemory = stats.viaMyMemory;

  // Write back only records that changed.
  for (const [i, q] of queue.entries()) {
    const zh = results[i];
    if (zh) {
      q.details.descriptionZh = zh;
      await saveDetails(q.details);
      result.translated++;
    } else if (q.description && q.description.trim().length >= 8) {
      // Had something to translate but got nothing back.
      result.failed++;
    } else {
      result.skipped++;
    }
  }
  return result;
}

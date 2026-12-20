#!/usr/bin/env tsx
/**
 * Crawl GitHub trending and persist snapshots to src/data/.
 *
 * Usage:
 *   pnpm crawl                                   # all periods × languages, then enrich
 *   pnpm crawl --dry-run                         # print what would be written, don't touch disk
 *   pnpm crawl --no-enrich                       # skip the GitHub API enrichment pass
 *   pnpm crawl --period=daily --language=python
 *
 * Env:
 *   GITHUB_TOKEN   optional; raises Search API limits for the fallback path and
 *                  is strongly recommended for enrichment (5000 req/h vs 60)
 *
 * Designed to run inside GitHub Actions on a schedule. Exits non-zero if every
 * crawl failed, so the workflow can skip committing garbage.
 */

import { FEATURED_LANGUAGES, PERIODS, rebuildLatestIndex, saveSnapshot } from "../src/lib/storage";
import { enrichRepos } from "../src/lib/enrich";
import { fetchSnapshot } from "../src/lib/trending";
import type { Period } from "../src/lib/types";

interface Args {
  dryRun: boolean;
  /** Skip the GitHub API enrichment pass (topics, README, license…). */
  noEnrich: boolean;
  periods: Period[];
  languages: (string | null)[];
}

function parseArgs(argv: string[]): Args {
  const out: Args = {
    dryRun: false,
    noEnrich: false,
    periods: [...PERIODS],
    languages: [null, ...FEATURED_LANGUAGES],
  };
  for (const arg of argv) {
    if (arg === "--dry-run") out.dryRun = true;
    else if (arg === "--no-enrich") out.noEnrich = true;
    else if (arg.startsWith("--period=")) {
      const p = arg.slice("--period=".length) as Period;
      if (!PERIODS.includes(p)) throw new Error(`Unknown period: ${p}`);
      out.periods = [p];
    } else if (arg.startsWith("--language=")) {
      const value = arg.slice("--language=".length);
      out.languages = [value === "all" ? null : value];
    }
  }
  return out;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const fetchedAt = new Date().toISOString();
  const written: string[] = [];
  const warnings: string[] = [];
  /** Every repo seen this run, for the enrichment pass. */
  const seenRepos = new Set<string>();
  let failures = 0;

  console.log(
    `[fetch] periods=${args.periods.join(",")} languages=${args.languages.map((l) => l ?? "all").join(",")}${args.dryRun ? " (dry run)" : ""}`,
  );

  for (const period of args.periods) {
    for (const language of args.languages) {
      const label = `${period}/${language ?? "all"}`;
      // Be polite: a short pause between crawls keeps us well under any
      // abuse threshold when running all 36 combinations in one go.
      if (written.length > 0 || failures > 0) await new Promise((r) => setTimeout(r, 800));
      try {
        const { snapshot, warning } = await fetchSnapshot(period, language, fetchedAt);
        if (warning) warnings.push(warning);
        for (const r of snapshot.repos) seenRepos.add(r.fullName);
        if (args.dryRun) {
          written.push(`${period}/${language ?? "all"}`);
          console.log(`[fetch] ✓ ${label}: ${snapshot.repos.length} repos via ${snapshot.source} (dry run, not saved)`);
          continue;
        }
        const file = await saveSnapshot(snapshot);
        written.push(file);
        console.log(`[fetch] ✓ ${label}: ${snapshot.repos.length} repos via ${snapshot.source}`);
      } catch (err) {
        failures++;
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`${label}: ${msg}`);
        console.error(`[fetch] ✗ ${label}: ${msg}`);
      }
    }
  }

  if (!args.dryRun && !args.noEnrich && seenRepos.size > 0) {
    console.log(`[enrich] enriching up to ${seenRepos.size} distinct repos via GitHub API…`);
    const hasToken = Boolean(process.env.GITHUB_TOKEN);
    if (!hasToken) console.warn("[enrich] no GITHUB_TOKEN — anonymous limit is 60 req/h; will stop early if needed");
    const r = await enrichRepos({
      fullNames: [...seenRepos],
      onProgress: (done, total, name, status) => {
        if (status === "fetched" || status === "failed") {
          console.log(`[enrich] ${done}/${total} ${status} ${name}`);
        }
      },
    });
    console.log(
      `[enrich] done: ${r.fetched} fetched, ${r.cached} cached, ${r.failed} failed${r.rateLimited ? ", stopped early (rate limit)" : ""}`,
    );
    for (const f of r.failures) warnings.push(`enrich ${f.fullName}: ${f.error}`);
  }

  if (written.length > 0 && !args.dryRun) {
    const index = await rebuildLatestIndex();
    console.log(`[fetch] index rebuilt: ${index.dates.length} dates, ${index.languages.length} languages`);
  }

  if (warnings.length > 0) {
    console.warn("[fetch] warnings:");
    for (const w of warnings) console.warn(`  - ${w}`);
  }

  if (failures > 0 && written.length === 0) {
    throw new Error(`All ${failures} crawl(s) failed; nothing written.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

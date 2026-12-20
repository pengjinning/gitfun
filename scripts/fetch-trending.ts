#!/usr/bin/env tsx
/**
 * Crawl GitHub trending and persist snapshots to src/data/.
 *
 * Usage:
 *   pnpm crawl                                   # all periods × languages, then enrich
 *   pnpm crawl --dry-run                         # print what would be written, don't touch disk
 *   pnpm crawl --no-enrich                       # skip the GitHub API enrichment pass
 *   pnpm crawl --no-translate                    # skip translating descriptions to Chinese
 *   pnpm crawl --period=daily --language=python
 *
 * Env:
 *   GITHUB_TOKEN        optional; raises Search API limits for the fallback path and
 *                       is strongly recommended for enrichment (5000 req/h vs 60)
 *   TRANSLATE_PROVIDER  google | mymemory | both (default both: Google first, MyMemory fallback)
 *
 * Designed to run inside GitHub Actions on a schedule. Exits non-zero if every
 * crawl failed, so the workflow can skip committing garbage.
 */

import { FEATURED_LANGUAGES, PERIODS, rebuildLatestIndex, saveSnapshot } from "../src/lib/storage";
import { enrichRepos } from "../src/lib/enrich";
import { fetchSnapshot } from "../src/lib/trending";
import { translateDescriptions } from "../src/lib/translatePass";
import type { Period } from "../src/lib/types";

interface Args {
  dryRun: boolean;
  /** Skip the GitHub API enrichment pass (topics, README, license…). */
  noEnrich: boolean;
  /** Skip translating descriptions to Chinese. */
  noTranslate: boolean;
  periods: Period[];
  languages: (string | null)[];
}

function parseArgs(argv: string[]): Args {
  const out: Args = {
    dryRun: false,
    noEnrich: false,
    noTranslate: false,
    periods: [...PERIODS],
    languages: [null, ...FEATURED_LANGUAGES],
  };
  for (const arg of argv) {
    if (arg === "--dry-run") out.dryRun = true;
    else if (arg === "--no-enrich") out.noEnrich = true;
    else if (arg === "--no-translate") out.noTranslate = true;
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
  /** Every repo seen this run (fullName → description), for enrich + translate. */
  const seenRepos = new Map<string, string | null>();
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
        for (const r of snapshot.repos) if (!seenRepos.has(r.fullName)) seenRepos.set(r.fullName, r.description);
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
      fullNames: [...seenRepos.keys()],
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

  if (!args.dryRun && !args.noTranslate && seenRepos.size > 0) {
    console.log(`[translate] translating up to ${seenRepos.size} descriptions → zh-CN (provider: ${process.env.TRANSLATE_PROVIDER ?? "both"})…`);
    const t0 = Date.now();
    const r = await translateDescriptions({
      targets: [...seenRepos].map(([fullName, description]) => ({ fullName, description })),
      onProgress: (done, total, name, status) => {
        if (status === "failed") console.log(`[translate] ${done}/${total} failed ${name}`);
      },
    });
    console.log(
      `[translate] done in ${((Date.now() - t0) / 1000).toFixed(1)}s: ${r.translated} translated (google ${r.viaGoogle}, mymemory ${r.viaMyMemory}), ${r.cached} cached, ${r.failed} failed, ${r.skipped} skipped, ${r.missingDetails.length} without details`,
    );
    if (r.missingDetails.length > 0) {
      warnings.push(`translate: ${r.missingDetails.length} repo(s) have no details record yet; they will be translated next run`);
    }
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

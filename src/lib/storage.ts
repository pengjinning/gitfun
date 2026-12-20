/**
 * Storage helpers for trending snapshots.
 *
 * Layout (all JSON, committed to the repo so history is preserved):
 *
 *   src/data/
 *     latest.json                      ← compact index for nav/RSS
 *     trending/
 *       2026-12-20/
 *         daily.json                  ← all languages, daily window
 *         daily.python.json           ← per-language, daily window
 *         weekly.json
 *         monthly.json
 *
 * File names are kebab-cased so they are safe on every filesystem. One file
 * per (date, period, language) tuple; re-running on the same day overwrites it
 * so the snapshot reflects the latest crawl rather than accumulating.
 */

import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { LatestIndex, Period, RepoDetails, Snapshot } from "./types";

const DATA_DIR = path.resolve("src/data");
const TRENDING_DIR = path.join(DATA_DIR, "trending");
const DETAILS_DIR = path.join(DATA_DIR, "details");
const LATEST_FILE = path.join(DATA_DIR, "latest.json");

/** Languages that get their own dedicated crawl + page. */
export const FEATURED_LANGUAGES = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Rust",
  "Go",
  "Java",
  "C++",
  "C",
  "Shell",
  "Swift",
  "Kotlin",
] as const;

export const PERIODS: Period[] = ["daily", "weekly", "monthly"];

/** Convert a display language name to a filesystem-safe slug. */
export function languageSlug(language: string | null): string | null {
  if (!language) return null;
  return language
    .toLowerCase()
    .replace(/\+\+/g, "pp")
    .replace(/[#.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Inverse of {@link languageSlug} for the languages we know about. */
export function slugToLanguage(slug: string): string | null {
  const found = FEATURED_LANGUAGES.find((l) => languageSlug(l) === slug);
  return found ?? null;
}

/** `YYYY-MM-DD` in UTC. Used as the on-disk directory name. */
export function dateKey(iso: string): string {
  return iso.slice(0, 10);
}

function snapshotPath(date: string, period: Period, language: string | null): string {
  const slug = languageSlug(language);
  const name = slug ? `${period}.${slug}.json` : `${period}.json`;
  return path.join(TRENDING_DIR, date, name);
}

export async function readJSON<T>(file: string): Promise<T | null> {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
}

export async function writeJSON(file: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export async function saveSnapshot(snapshot: Snapshot): Promise<string> {
  const file = snapshotPath(dateKey(snapshot.fetchedAt), snapshot.period, snapshot.language);
  await writeJSON(file, snapshot);
  return file;
}

export async function loadSnapshot(
  date: string,
  period: Period,
  language: string | null,
): Promise<Snapshot | null> {
  return readJSON<Snapshot>(snapshotPath(date, period, language));
}

/**
 * Path for a repo's enrichment record. Owner/name are validated GitHub
 * slugs (letters, digits, `-`, `_`, `.`) so they are always path-safe.
 */
export function detailsPath(fullName: string): string {
  const [owner, name] = fullName.split("/");
  return path.join(DETAILS_DIR, owner, `${name}.json`);
}

export async function loadDetails(fullName: string): Promise<RepoDetails | null> {
  return readJSON<RepoDetails>(detailsPath(fullName));
}

export async function saveDetails(details: RepoDetails): Promise<string> {
  const file = detailsPath(details.fullName);
  await writeJSON(file, details);
  return file;
}

/** How long an enrichment record stays fresh before the crawl refetches it. */
export const DETAILS_TTL_MS = 24 * 60 * 60 * 1000;

/** True when `details` exists and is younger than {@link DETAILS_TTL_MS}. */
export function detailsAreFresh(details: RepoDetails | null, now = Date.now()): boolean {
  if (!details) return false;
  const age = now - new Date(details.fetchedAt).getTime();
  return Number.isFinite(age) && age < DETAILS_TTL_MS;
}

/**
 * Walk `src/data/trending/` and rebuild `latest.json`. Called after every
 * crawl so the home page, nav and RSS always know what's available.
 */
export async function rebuildLatestIndex(): Promise<LatestIndex> {
  const dates = new Set<string>();
  const periods = new Set<Period>();
  const languages = new Set<string>();

  if (existsSync(TRENDING_DIR)) {
    for (const date of await readdir(TRENDING_DIR)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const files = await readdir(path.join(TRENDING_DIR, date)).catch(() => [] as string[]);
      if (files.length === 0) continue;
      dates.add(date);
      for (const f of files) {
        const period = f.split(".")[0] as Period;
        if (PERIODS.includes(period)) periods.add(period);
        const m = f.match(/^[a-z]+\.(.+)\.json$/);
        if (m) {
          const lang = slugToLanguage(m[1]);
          if (lang) languages.add(lang);
        }
      }
    }
  }

  const index: LatestIndex = {
    updatedAt: new Date().toISOString(),
    periods: PERIODS.filter((p) => periods.has(p)),
    languages: [...languages].sort((a, b) => a.localeCompare(b)),
    dates: [...dates].sort((a, b) => (a < b ? 1 : -1)),
  };
  await writeJSON(LATEST_FILE, index);
  return index;
}

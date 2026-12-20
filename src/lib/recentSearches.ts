/**
 * Recent searches, kept in the browser.
 *
 * Shown in the right column whenever nothing else is displayed (no repo
 * selected, no topic open). Each entry is a query that was actually run
 * against GitHub — a keyword search or a topic — so clicking one re-runs it.
 */

export type RecentKind = "query" | "topic";

export interface RecentSearch {
  /** The literal query (`"static site generator"`) or topic slug (`"mcp"`). */
  value: string;
  kind: RecentKind;
  at: number;
}

const KEY = "gitfun_recent_searches";
const MAX = 12;
/** Fired on `window` whenever the list changes so mounted views refresh. */
export const RECENT_EVENT = "gitfun:recent";

function read(): RecentSearch[] {
  try {
    const raw = localStorage.getItem(KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (x): x is RecentSearch =>
        x && typeof x.value === "string" && (x.kind === "query" || x.kind === "topic") && typeof x.at === "number",
    );
  } catch {
    return [];
  }
}

function write(items: RecentSearch[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX)));
  } catch {
    /* quota — best effort */
  }
  window.dispatchEvent(new Event(RECENT_EVENT));
}

const same = (a: RecentSearch, b: RecentSearch) => a.kind === b.kind && a.value === b.value;

export function getRecentSearches(): RecentSearch[] {
  return read();
}

/** Add (or bump) an entry to the top. Dedupes by kind+value. */
export function addRecentSearch(value: string, kind: RecentKind): void {
  const v = value.trim();
  if (!v) return;
  const next: RecentSearch = { value: v, kind, at: Date.now() };
  write([next, ...read().filter((x) => !same(x, next))]);
}

export function removeRecentSearch(value: string, kind: RecentKind): void {
  write(read().filter((x) => !(x.kind === kind && x.value === value)));
}

export function clearRecentSearches(): void {
  write([]);
}

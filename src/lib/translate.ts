/**
 * Translate repo descriptions to Simplified Chinese at crawl time.
 *
 * Provider order (`TRANSLATE_PROVIDER` env overrides):
 *   1. google   — unofficial `translate.googleapis.com/translate_a/single`.
 *                 Free, no key, best quality. Not an official API: may change
 *                 or be unreachable from some networks (e.g. mainland China).
 *   2. mymemory — api.mymemory.translated.net, a documented free API used as
 *                 the fallback. Anonymous quota is 5000 chars/day per IP, so
 *                 it mostly helps for small batches or local runs.
 *
 * Any failure leaves a text untranslated (`null`); the UI then shows the
 * English original, so a bad translation day never breaks the page. Every
 * result is sanity-checked: empty output, output equal to the source, or
 * output that is still mostly ASCII is discarded rather than stored.
 */

const GOOGLE_URL = "https://translate.googleapis.com/translate_a/single";
const MYMEMORY_URL = "https://api.mymemory.translated.net/get";

/** MyMemory is one text per call; pause between calls to be polite. */
const MYMEMORY_DELAY_MS = 400;
/** Give up on a provider quickly; a dead endpoint should not stall the crawl. */
const REQUEST_TIMEOUT_MS = 8000;
/** Don't bother translating strings shorter than this. */
const MIN_LENGTH = 8;
/** Descriptions longer than this are truncated before translation to keep requests small. */
const MAX_LENGTH = 500;

/** `fetch` with a hard timeout so an unreachable host fails fast. */
async function fetchWithTimeout(url: string, init: RequestInit, fetchImpl: typeof fetch): Promise<Response> {
  return fetchImpl(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}

export type Provider = "google" | "mymemory";

export interface TranslateOptions {
  /** `both` = Google first, then MyMemory. Default from `TRANSLATE_PROVIDER` env or `both`. */
  provider?: Provider | "both";
  fetchImpl?: typeof fetch;
  onProgress?: (done: number, total: number, via: Provider | "skipped" | "failed") => void;
}

export interface TranslateStats {
  translated: number;
  failed: number;
  skipped: number;
  viaGoogle: number;
  viaMyMemory: number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** True when `s` already contains CJK characters. */
function looksChinese(s: string): boolean {
  return /[\u4e00-\u9fff]/.test(s);
}

/** True when `text` is worth translating: long enough and not already Chinese. */
export function needsTranslation(text: string | null | undefined): text is string {
  if (!text) return false;
  const t = text.trim();
  return t.length >= MIN_LENGTH && !looksChinese(t);
}

/** Clamp a description to a sane request size, cutting on a word boundary. */
function clamp(text: string): string {
  const t = text.trim();
  if (t.length <= MAX_LENGTH) return t;
  return t.slice(0, MAX_LENGTH).replace(/\s+\S*$/, "") + "…";
}

/**
 * Sanity-check a candidate translation against its source: reject empty
 * output, output identical to the source, and output with no CJK that is
 * still overwhelmingly ASCII (the provider returned the original untouched).
 */
function isPlausible(source: string, out: string): boolean {
  const t = out.trim();
  if (!t || t === source.trim()) return false;
  if (looksChinese(t)) return true;
  const ascii = (t.match(/[\x20-\x7e]/g) ?? []).length;
  return ascii / t.length < 0.9;
}

/** Google: returns the translated string, or null on any failure. */
async function googleOne(text: string, fetchImpl: typeof fetch): Promise<string | null> {
  try {
    const params = new URLSearchParams({ client: "gtx", sl: "en", tl: "zh-CN", dt: "t", q: text });
    const res = await fetchWithTimeout(
      `${GOOGLE_URL}?${params}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
          Accept: "application/json, text/plain, */*",
        },
      },
      fetchImpl,
    );
    if (!res.ok) throw new Error(`google ${res.status}`);
    // Shape: [[["译文","src",null,null,10], ...], null, "en", ...]
    const data = (await res.json()) as [Array<[string?, ...unknown[]] | null>, ...unknown[]];
    const segments = Array.isArray(data?.[0]) ? data[0] : null;
    if (!segments) throw new Error("google: unexpected shape");
    const out = segments.map((s) => s?.[0] ?? "").join("");
    return isPlausible(text, out) ? out.trim() : null;
  } catch {
    return null;
  }
}

/** MyMemory: returns the translated string, or null on any failure. */
async function mymemoryOne(text: string, fetchImpl: typeof fetch): Promise<string | null> {
  try {
    const params = new URLSearchParams({ q: text, langpair: "en|zh-CN" });
    const res = await fetchWithTimeout(
      `${MYMEMORY_URL}?${params}`,
      { headers: { Accept: "application/json", "User-Agent": "gitfun-trending" } },
      fetchImpl,
    );
    if (!res.ok) throw new Error(`mymemory ${res.status}`);
    const data = (await res.json()) as {
      responseStatus?: number | string;
      responseData?: { translatedText?: string };
    };
    if (String(data.responseStatus) !== "200") throw new Error(`mymemory status ${data.responseStatus}`);
    const out = data.responseData?.translatedText;
    return out && isPlausible(text, out) ? out.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Translate one text to Simplified Chinese. Tries Google, then MyMemory.
 * Returns `via: null` when both fail or the text didn't need translating.
 */
export async function translateText(
  text: string | null | undefined,
  { provider = defaultProvider(), fetchImpl = fetch }: Omit<TranslateOptions, "onProgress"> = {},
): Promise<{ zh: string | null; via: Provider | null }> {
  if (!needsTranslation(text)) return { zh: null, via: null };
  const src = clamp(text);

  if (provider !== "mymemory") {
    const zh = await googleOne(src, fetchImpl);
    if (zh) return { zh, via: "google" };
  }
  if (provider !== "google") {
    const zh = await mymemoryOne(src, fetchImpl);
    if (zh) return { zh, via: "mymemory" };
  }
  return { zh: null, via: null };
}

/**
 * Translate many texts in order. Returns `null` for texts that could not be
 * (or did not need to be) translated.
 *
 * If Google fails once, the rest of the run goes straight to MyMemory — the
 * endpoint is almost certainly unreachable from this network, so there's no
 * point waiting for a timeout on every item.
 */
export async function translateMany(
  texts: Array<string | null | undefined>,
  opts: TranslateOptions = {},
): Promise<{ results: Array<string | null>; stats: TranslateStats }> {
  const { provider = defaultProvider(), fetchImpl = fetch, onProgress } = opts;
  const results: Array<string | null> = new Array(texts.length).fill(null);
  const stats: TranslateStats = { translated: 0, failed: 0, skipped: 0, viaGoogle: 0, viaMyMemory: 0 };
  let googleDead = false;

  for (const [i, text] of texts.entries()) {
    if (!needsTranslation(text)) {
      stats.skipped++;
      onProgress?.(i + 1, texts.length, "skipped");
      continue;
    }
    const prefer: Provider | "both" =
      googleDead && (provider === "both" || provider === "google") ? "mymemory" : provider;
    const { zh, via } = await translateText(text, { provider: prefer, fetchImpl });

    if (zh) {
      results[i] = zh;
      stats.translated++;
      if (via === "google") stats.viaGoogle++;
      else if (via === "mymemory") stats.viaMyMemory++;
    } else {
      stats.failed++;
    }
    // Only mark Google dead when it was actually tried and produced nothing.
    if (prefer !== "mymemory" && via !== "google") googleDead = true;
    onProgress?.(i + 1, texts.length, zh && via ? via : "failed");
    if (via === "mymemory") await sleep(MYMEMORY_DELAY_MS);
  }
  return { results, stats };
}

function defaultProvider(): Provider | "both" {
  const env = process.env.TRANSLATE_PROVIDER;
  return env === "google" || env === "mymemory" ? env : "both";
}

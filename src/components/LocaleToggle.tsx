import { useEffect, useState } from "react";
import { DEFAULT_LOCALE, t, type Locale } from "../lib/i18n";
import { readLocale, writeLocale } from "../lib/useLocale";

/**
 * 简体中文 / English switch, rendered top-right in the nav.
 *
 * On mount and on every change it also swaps the text of any element marked
 * `data-i18n="key"` — that covers static Astro-rendered strings (nav, footer,
 * archive headings) without needing a second set of pages.
 */
export default function LocaleToggle() {
  // First render uses DEFAULT_LOCALE to match the server HTML; the stored
  // preference is applied in the effect below (otherwise: hydration mismatch).
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);

  useEffect(() => {
    setLocale(readLocale());
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
    document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n as Parameters<typeof t>[0];
      if (!key) return;
      el.textContent = t(key, locale, el.dataset.i18nParams ? JSON.parse(el.dataset.i18nParams) : undefined);
    });
  }, [locale]);

  const switchTo = (next: Locale) => {
    setLocale(next);
    writeLocale(next);
  };

  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex rounded-md border border-zinc-300 p-0.5 text-xs dark:border-zinc-700"
    >
      {(["zh", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => switchTo(l)}
          aria-pressed={locale === l}
          className={
            locale === l
              ? "rounded px-2 py-0.5 font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "rounded px-2 py-0.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }
        >
          {l === "zh" ? "简体中文" : "English"}
        </button>
      ))}
    </div>
  );
}

/**
 * Shared locale state for React islands.
 *
 * There is one `LocaleToggle` island per page, but several islands may need
 * to react to the current locale (the explorer, the toggle itself). Rather
 * than lift state through Astro, every island reads the same `localStorage`
 * key and listens for the `gitfun:locale` event.
 */

import { useEffect, useState } from "react";
import { DEFAULT_LOCALE, LOCALE_EVENT, STORAGE_KEY, type Locale } from "./i18n";

export function readLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  const v = window.localStorage.getItem(STORAGE_KEY);
  return v === "en" || v === "zh" ? v : DEFAULT_LOCALE;
}

/** Write the locale, update `<html lang>`, and notify every listener. */
export function writeLocale(next: Locale): void {
  window.localStorage.setItem(STORAGE_KEY, next);
  document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
  window.dispatchEvent(new CustomEvent(LOCALE_EVENT, { detail: next }));
}

export function useLocale(): [Locale, (l: Locale) => void] {
  const [locale, setLocale] = useState<Locale>(readLocale);
  useEffect(() => {
    const onChange = (e: Event) => setLocale((e as CustomEvent<Locale>).detail);
    window.addEventListener(LOCALE_EVENT, onChange);
    return () => window.removeEventListener(LOCALE_EVENT, onChange);
  }, []);
  return [locale, writeLocale];
}

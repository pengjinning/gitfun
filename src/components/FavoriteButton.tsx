import { useEffect, useState } from "react";
import { t, type Locale } from "../lib/i18n";
import { isFavorite, onUserDataChange, toggleFavorite } from "../lib/userData";

interface Props {
  /** `owner/repo` */
  repoId: string;
  locale: Locale;
  /** `sm` for list rows, `md` for the detail header. */
  size?: "sm" | "md";
  /** Stop the click from bubbling to a parent row/button. */
  stopPropagation?: boolean;
  className?: string;
}

/**
 * Favorite (★) toggle. Works signed-out (local only); when signed in the
 * change is uploaded by `userData.markDirty()`. Re-renders on any favorites
 * change — including from another tab — via `onUserDataChange`.
 */
export function FavoriteButton({ repoId, locale, size = "sm", stopPropagation = true, className = "" }: Props) {
  const [fav, setFav] = useState(() => isFavorite(repoId));

  useEffect(
    () =>
      onUserDataChange(() => {
        setFav(isFavorite(repoId));
      }),
    [repoId],
  );

  const onClick = (e: React.MouseEvent) => {
    if (stopPropagation) {
      e.stopPropagation();
      e.preventDefault();
    }
    setFav(toggleFavorite(repoId));
  };

  const label = fav ? t("fav.remove", locale) : t("fav.add", locale);
  const dims = size === "md" ? "h-9 w-9 text-lg" : "h-7 w-7 text-sm";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={fav}
      aria-label={`${label} ${repoId}`}
      title={label}
      className={`${className} ${dims} inline-flex shrink-0 items-center justify-center rounded-md transition-colors ${
        fav
          ? "text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/30"
          : "text-zinc-400 hover:bg-zinc-100 hover:text-amber-500 dark:hover:bg-zinc-800"
      }`}
    >
      {fav ? "★" : "☆"}
    </button>
  );
}

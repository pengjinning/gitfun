import type { RepoItem, SimilarItem } from "../lib/repoItem";

interface Props {
  current: RepoItem | null;
  similar: SimilarItem[];
  onSelect: (fullName: string) => void;
}

/**
 * Right column. Empty until a repo is selected; then lists repos that share
 * its language and topics, with the shared topics shown under each one so the
 * "why is this here" is obvious.
 */
export function SimilarPanel({ current, similar, onSelect }: Props) {
  if (!current) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700">
        点击列表中的项目，这里会显示同语言、同 topics 的同类项目。
      </div>
    );
  }

  if (similar.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-zinc-300 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700">
        当前榜单里没有找到与 <span className="font-medium text-zinc-700 dark:text-zinc-300">{current.fullName}</span> 相近的项目。
        {current.details === null && <span className="mt-1 block">（该项目还没有 topics 数据，可能影响匹配。）</span>}
      </div>
    );
  }

  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        同类项目 <span className="font-normal text-zinc-400">({similar.length})</span>
      </h3>
      <ul className="space-y-2">
        {similar.map((s) => (
          <li key={s.repo.fullName}>
            <button
              type="button"
              onClick={() => onSelect(s.repo.fullName)}
              className="w-full rounded-lg border border-zinc-200 p-3 text-left transition-colors hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/50"
            >
              <div className="truncate text-sm font-semibold">
                <span className="text-zinc-500 dark:text-zinc-400">{s.repo.owner}/</span>
                <span className="text-zinc-900 dark:text-white">{s.repo.name}</span>
              </div>
              {s.repo.description && (
                <p className="mt-0.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">{s.repo.description}</p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-500">
                {s.repo.language && (
                  <span className="inline-flex items-center gap-1">
                    {s.repo.languageColor && (
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.repo.languageColor }} />
                    )}
                    {s.repo.language}
                  </span>
                )}
                <span>★ {s.repo.totalStars.toLocaleString()}</span>
                {s.repo.starsToday !== null && (
                  <span className="text-emerald-600 dark:text-emerald-400">+{s.repo.starsToday.toLocaleString()}</span>
                )}
              </div>
              {s.sharedTopics.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {s.sharedTopics.slice(0, 4).map((t) => (
                    <span key={t} className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                      {t}
                    </span>
                  ))}
                  {s.sharedTopics.length > 4 && (
                    <span className="px-1 py-0.5 text-[10px] text-zinc-400">+{s.sharedTopics.length - 4}</span>
                  )}
                </div>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

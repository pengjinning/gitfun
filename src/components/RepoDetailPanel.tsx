import type { RepoItem } from "../lib/repoItem";

interface Props {
  repo: RepoItem;
  periodLabel: string;
  onBack: () => void;
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Time-ago like "3 days ago" from an ISO date. */
function timeAgo(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const days = Math.floor(ms / 86_400_000);
  if (days < 1) return "今天";
  if (days < 30) return `${days} 天前`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} 个月前`;
  return `${Math.floor(months / 12)} 年前`;
}

/**
 * Centre column when a repo is selected. Renders in place of the list;
 * "back" returns to the list (Escape works too).
 */
export function RepoDetailPanel({ repo, periodLabel, onBack }: Props) {
  const d = repo.details;
  const created = formatDate(d?.createdAt ?? null);
  const pushed = timeAgo(d?.pushedAt ?? null);

  return (
    <article className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
      >
        ‹ 返回列表 <kbd className="rounded border border-zinc-300 px-1 text-[10px] dark:border-zinc-700">Esc</kbd>
      </button>

      <header className="flex items-start gap-3">
        {d?.avatarUrl && (
          <img src={d.avatarUrl} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-lg" loading="lazy" referrerPolicy="no-referrer" />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">
            <a href={repo.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {repo.owner}/<span className="text-zinc-900 dark:text-white">{repo.name}</span>
            </a>
            <span className="ml-2 align-middle text-xs font-normal text-zinc-400">#{repo.rank}</span>
          </h2>
          {repo.description && <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{repo.description}</p>}
        </div>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Stars" value={repo.totalStars.toLocaleString()} />
        <Stat label="Forks" value={repo.forks.toLocaleString()} />
        {repo.starsToday !== null && (
          <Stat label="涨幅" value={`+${repo.starsToday.toLocaleString()}`} sub={periodLabel} accent />
        )}
        {d && <Stat label="Issues" value={d.openIssues.toLocaleString()} />}
      </div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        {repo.language && (
          <span className="inline-flex items-center gap-1.5">
            {repo.languageColor && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: repo.languageColor }} />}
            {repo.language}
          </span>
        )}
        {d?.license && <span>许可 {d.license}</span>}
        {created && <span>创建 {created}</span>}
        {pushed && <span>更新 {pushed}</span>}
        {d?.homepage && (
          <a href={d.homepage} target="_blank" rel="noopener noreferrer" className="underline hover:text-zinc-900 dark:hover:text-white">
            主页 ↗
          </a>
        )}
      </div>

      {d && d.topics.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {d.topics.map((t) => (
            <span key={t} className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {t}
            </span>
          ))}
        </div>
      )}

      {d?.readmeExcerpt && (
        <section className="mt-5">
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">README 摘要</h3>
          <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{d.readmeExcerpt}</p>
        </section>
      )}

      {!d && (
        <p className="mt-5 rounded-md border border-dashed border-zinc-300 px-3 py-2 text-xs text-zinc-500 dark:border-zinc-700">
          还没有这个项目的详细信息（topics、README 等）。下一次同步时会补充。
        </p>
      )}

      <div className="mt-5 flex gap-2">
        <a
          href={repo.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          在 GitHub 查看 ↗
        </a>
      </div>
    </article>
  );
}

function Stat({ label, value, sub, accent = false }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-md border border-zinc-200 px-3 py-2 dark:border-zinc-800">
      <div className="text-[10px] uppercase tracking-wide text-zinc-500">{label}</div>
      <div className={`text-sm font-semibold tabular-nums ${accent ? "text-emerald-600 dark:text-emerald-400" : ""}`}>
        {value}
        {sub && <span className="ml-1 text-[10px] font-normal text-zinc-400">{sub}</span>}
      </div>
    </div>
  );
}

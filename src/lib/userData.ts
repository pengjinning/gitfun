/**
 * gitfun — 收藏与浏览记录（浏览器端）。
 *
 * 收藏：本地优先 + 登录后云同步。
 *   - 未登录：收藏照常，存在 localStorage，只是不上传。
 *   - 登录后：下载云端 → 合并 → 回传。
 *   - 合并规则是**带时间戳的 last-write-wins**，而不是良师宝的「取并集」：
 *       favorites = { added: {id: ts}, removed: {id: ts} }
 *       某项目当前是否收藏 = added[id] 存在 且 (removed[id] 不存在 或 added[id] > removed[id])
 *     这样在一台设备上取消收藏，合并到另一台设备后也是取消状态——
 *     良师宝的并集合并做不到这点（本地删掉，下次合并又加回来）。
 *   - 存储格式是 JSON（不是 LIST），因为需要时间戳。
 *
 * 浏览记录：仅本地。记录打开详情的仓库，最多 100 条，最新在前。
 *   不走云同步（价值低，且服务端单 key 上限 64KB）。
 */

import { getStoredAuth, syncQuery, syncUpload, type SyncItem, type SyncRemoteItem } from './auth'

// ===== keys =====

/** 云端 + 本地共用的 key。前缀 `gitfun_web_` 与良师宝的 key 隔离。 */
export const FAVORITES_KEY = 'gitfun_web_favorites_repos'
/** 仅本地。 */
export const HISTORY_KEY = 'gitfun_web_history'

const UPLOAD_DEBOUNCE_MS = 3_000
const HISTORY_MAX = 100

// ===== 类型 =====

/** `id` 是 `owner/repo`，`ts` 是毫秒时间戳。 */
export interface FavoritesData {
  added: Record<string, number>
  removed: Record<string, number>
}

export interface HistoryEntry {
  id: string
  at: number
}

// ===== 通用本地读写 =====

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* localStorage 不可用时静默失败 */
  }
}

// ===== 收藏 =====

export function getFavorites(): FavoritesData {
  const d = readJson<FavoritesData>(FAVORITES_KEY, { added: {}, removed: {} })
  return { added: d.added ?? {}, removed: d.removed ?? {} }
}

/** 当前应视为「已收藏」的 id 列表（按加入时间倒序）。 */
export function listFavoriteIds(): string[] {
  const { added, removed } = getFavorites()
  return Object.entries(added)
    .filter(([id, ts]) => removed[id] === undefined || ts > removed[id]!)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
}

export function isFavorite(id: string): boolean {
  const { added, removed } = getFavorites()
  const a = added[id]
  if (a === undefined) return false
  const r = removed[id]
  return r === undefined || a > r
}

/** 返回操作后是否处于收藏状态。 */
export function toggleFavorite(id: string): boolean {
  const now = Date.now()
  const d = getFavorites()
  const next = isFavorite(id)
  if (next) {
    d.removed[id] = now
  } else {
    d.added[id] = now
    delete d.removed[id]
  }
  writeJson(FAVORITES_KEY, d)
  markDirty()
  emitChange()
  return !next
}

/**
 * 把远端数据合并进本地。每条 id 取 added/removed 中**较新的那一边**，
 * 这是 LWW 的关键：谁的最新操作更晚，谁赢。
 */
export function mergeFavorites(remoteRaw: string): boolean {
  let remote: Partial<FavoritesData>
  try {
    remote = JSON.parse(remoteRaw)
  } catch {
    return false
  }
  if (!remote || typeof remote !== 'object') return false
  const local = getFavorites()
  const next: FavoritesData = { added: { ...local.added }, removed: { ...local.removed } }
  let changed = false

  for (const side of ['added', 'removed'] as const) {
    const r = remote[side]
    if (!r || typeof r !== 'object') continue
    for (const [id, ts] of Object.entries(r)) {
      if (typeof ts !== 'number') continue
      const l = local[side][id]
      // 本地这一侧没有，或远端这一侧更新 → 采用远端
      if (l === undefined || ts > l) {
        if (next[side][id] !== ts) {
          next[side][id] = ts
          changed = true
        }
      }
    }
  }
  if (changed) {
    writeJson(FAVORITES_KEY, next)
    emitChange()
  }
  return changed
}

function exportItems(): SyncItem[] {
  const d = getFavorites()
  const hasAny = Object.keys(d.added).length > 0 || Object.keys(d.removed).length > 0
  if (!hasAny) return [] // 空值不上传，避免清掉云端
  return [{ key: FAVORITES_KEY, type: 'JSON', value: JSON.stringify(d), updatedAt: Date.now() }]
}

// ===== 同步 =====

function isLoggedIn(): boolean {
  return Boolean(getStoredAuth()?.accessToken)
}

/** 立即上传（未登录 / 空数据时无操作）。 */
export async function uploadNow(): Promise<void> {
  const auth = getStoredAuth()
  if (!auth) return
  try {
    const items = exportItems()
    if (items.length === 0) return
    await syncUpload(auth.accessToken, items)
  } catch {
    /* 失败不打扰，下次变更 / 登录时重试 */
  }
}

let uploadTimer: ReturnType<typeof setTimeout> | null = null

/** 本地收藏变更后调用（未登录时空操作）：防抖上传。 */
export function markDirty(): void {
  if (!isLoggedIn()) return
  if (uploadTimer) clearTimeout(uploadTimer)
  uploadTimer = setTimeout(() => {
    uploadTimer = null
    void uploadNow()
  }, UPLOAD_DEBOUNCE_MS)
}

export function cancelPendingUpload(): void {
  if (uploadTimer) {
    clearTimeout(uploadTimer)
    uploadTimer = null
  }
}

/**
 * 登录成功 / 启动恢复登录态后调用：下载合并 → 回传 → 通知页面。
 * 返回本次是否真的和云端通信成功（false = 网络失败或被拒），供 toast 区分。
 */
export async function syncNow(): Promise<boolean> {
  const auth = getStoredAuth()
  if (!auth) return false
  let reached = false
  try {
    const remote = await syncQuery(auth.accessToken)
    reached = true
    for (const item of remote) {
      if (item.key !== FAVORITES_KEY) continue
      mergeFavorites(item.value)
    }
  } catch {
    /* 网络失败不影响本地使用 */
  }
  await uploadNow()
  emitMerged()
  return reached
}

// ===== 浏览记录（仅本地） =====

export function getHistory(): HistoryEntry[] {
  const d = readJson<{ items: HistoryEntry[] }>(HISTORY_KEY, { items: [] })
  return Array.isArray(d.items) ? d.items.filter((e) => e && typeof e.id === 'string') : []
}

export function recordView(id: string): void {
  if (!id) return
  const items = getHistory().filter((e) => e.id !== id)
  items.unshift({ id, at: Date.now() })
  writeJson(HISTORY_KEY, { items: items.slice(0, HISTORY_MAX) })
  emitChange()
}

export function clearHistory(): void {
  writeJson(HISTORY_KEY, { items: [] })
  emitChange()
}

// ===== 变更订阅（跨组件刷新） =====

type Listener = () => void
const listeners = new Set<Listener>()

export function onUserDataChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function emitChange(): void {
  for (const l of Array.from(listeners)) {
    try {
      l()
    } catch {
      /* 单个监听异常不影响其他 */
    }
  }
}

function emitMerged(): void {
  emitChange()
}

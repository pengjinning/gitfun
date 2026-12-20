/**
 * gitfun — 登录 + 用户数据同步 API（浏览器端）。
 *
 * 完全复用良师宝 / bytedesk 的后端：
 * - 登录：手机号 + 短信验证码 + 图形验证码（WEB 渠道必须真实图形验证码）
 *   POST /kaptcha/api/v1/get → /auth/v1/send/mobile → /auth/v1/login/mobile
 *   未注册的手机号会自动注册。
 * - 登出：POST /api/v1/user/logout
 * - 数据同步：/api/liangshibao/v1/sync/query | upload
 *   按用户隔离的 key-value 存储，服务端对 key 内容透明，所以收藏仓库
 *   / 浏览记录都可以用它存，不需要改服务器。
 *
 * 服务端按 `platform` 划分用户池。这里用 LIANGSHIBAO，与良师宝 App 共享
 * 同一账号体系（良师宝网页用的是 BYTEDESK，是另一个池）。
 */

/** 服务端平台标识。 */
export const PLATFORM = 'LIANGSHIBAO'
/** 服务端渠道：WEB（图形验证码需真实校验，Flutter 渠道可跳过）。 */
export const CHANNEL = 'WEB'
/** 国家码：中国大陆。 */
export const COUNTRY = '86'
/** 验证码用途（服务端 AuthTypeEnum，须含 "mobile"）。 */
const CODE_TYPE_MOBILE_LOGIN = 'MOBILE_LOGIN'

const PROD_BASE_URL = 'https://api.weiyuai.cn'
const DEV_BASE_URL = 'http://127.0.0.1:9003'

/** 登录态 localStorage key。 */
export const AUTH_STORAGE_KEY = 'gitfun_web_auth'

// ===== 类型 =====

export interface AuthUser {
  uid: string
  mobile: string
  nickname: string
  avatar: string
}

export interface AuthData {
  accessToken: string
  user: AuthUser
  loginAt: number
}

export interface ApiResult {
  code: number
  message: string
  data: unknown
  /** Raw HTTP status. The server usually answers business errors as HTTP 200 + code≠200,
   * but an expired/revoked token comes back as a real HTTP 401. */
  status: number
}

export type SyncValueType = 'LIST' | 'JSON' | 'STRING'

export interface SyncItem {
  key: string
  type: SyncValueType
  value: string
  updatedAt?: number
}

export interface SyncRemoteItem {
  key: string
  type: string
  value: string
  clientUpdatedAt?: number
  serverUpdatedAt?: number
}

// ===== 环境解析 =====

function isLanHost(host: string): boolean {
  if (host === '127.0.0.1' || host === 'localhost') return true
  return /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)
}

/**
 * API 基地址。显式覆盖用 PUBLIC_API_BASE_URL（支持 host[:port] 或完整 URL）。
 * 默认：生产构建 → 线上，本地 dev → 测试服务器。
 */
export function getApiBaseUrl(): string {
  const override = import.meta.env.PUBLIC_API_BASE_URL as string | undefined
  if (override && override.trim()) {
    const v = override.trim().replace(/\/+$/, '')
    if (/^https?:\/\//.test(v)) return v
    return `${isLanHost(v.split(':')[0]!) ? 'http' : 'https'}://${v}`
  }
  return import.meta.env.PROD ? PROD_BASE_URL : DEV_BASE_URL
}

// ===== 基础请求 =====

const REQUEST_TIMEOUT = 10_000

/**
 * 服务端的错误通常还是 HTTP 200，只是 body.code != 200，
 * 所以永远看 `code`，不要看 `res.ok`。
 */
async function requestJson(path: string, init: RequestInit = {}, accessToken?: string): Promise<ApiResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  }
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)
  try {
    const res = await fetch(`${getApiBaseUrl()}${path}`, { ...init, headers, signal: controller.signal })
    const body = (await res.json().catch(() => ({}))) as { code?: unknown; message?: unknown; data?: unknown }
    return {
      code: typeof body.code === 'number' ? body.code : -1,
      message: `${body.message ?? ''}`,
      data: body.data,
      status: res.status,
    }
  } finally {
    clearTimeout(timer)
  }
}

// ===== 图形验证码 =====

export interface CaptchaResult {
  captchaUid: string
  captchaImage: string
}

export async function getCaptcha(): Promise<CaptchaResult> {
  const result = await requestJson('/kaptcha/api/v1/get')
  if (result.code !== 200) throw new Error(result.message || '获取图形验证码失败')
  const data = result.data as { captchaUid?: string; captchaImage?: string } | undefined
  if (!data?.captchaUid || !data.captchaImage) throw new Error('图形验证码响应无效')
  return { captchaUid: data.captchaUid, captchaImage: data.captchaImage }
}

// ===== 认证 =====

export async function sendMobileCode(mobile: string, captchaUid: string, captchaCode: string): Promise<ApiResult> {
  return requestJson('/auth/v1/send/mobile', {
    method: 'POST',
    body: JSON.stringify({
      mobile,
      type: CODE_TYPE_MOBILE_LOGIN,
      country: COUNTRY,
      captchaUid,
      captchaCode,
      platform: PLATFORM,
      channel: CHANNEL,
    }),
  })
}

function parseAuth(data: unknown): AuthData | null {
  if (!data || typeof data !== 'object') return null
  const raw = data as Record<string, unknown>
  const accessToken = `${raw.accessToken ?? raw.access_token ?? ''}`
  if (!accessToken) return null
  const u = (raw.user ?? {}) as Record<string, unknown>
  return {
    accessToken,
    user: {
      uid: `${u.uid ?? ''}`,
      mobile: `${u.mobile ?? ''}`,
      nickname: `${u.nickname ?? u.username ?? ''}`,
      avatar: `${u.avatar ?? ''}`,
    },
    loginAt: Date.now(),
  }
}

export interface LoginResult {
  result: ApiResult
  auth: AuthData | null
}

/** 手机号验证码登录（未注册自动注册）。 */
export async function loginMobile(mobile: string, code: string, captchaUid: string, captchaCode: string): Promise<LoginResult> {
  const result = await requestJson('/auth/v1/login/mobile', {
    method: 'POST',
    body: JSON.stringify({
      mobile,
      code,
      country: COUNTRY,
      captchaUid,
      captchaCode,
      platform: PLATFORM,
      channel: CHANNEL,
    }),
  })
  if (result.code !== 200) return { result, auth: null }
  const auth = parseAuth(result.data)
  if (!auth) return { result: { code: -1, message: '登录响应无效', data: null, status: 200 }, auth: null }
  return { result, auth }
}

/** 登出（尽力而为，失败不阻断本地清理）。 */
export async function logoutRemote(accessToken?: string): Promise<void> {
  if (!accessToken) return
  try {
    await requestJson('/api/v1/user/logout', { method: 'POST', body: JSON.stringify({ channel: CHANNEL }) }, accessToken)
  } catch {
    /* ignore */
  }
}

// ===== 登录态本地存取 =====

export function getStoredAuth(): AuthData | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthData
    return parsed?.accessToken ? parsed : null
  } catch {
    return null
  }
}

export function saveAuth(auth: AuthData): void {
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth))
  } catch {
    /* localStorage 不可用时静默失败 */
  }
}

export function clearAuth(): void {
  try {
    localStorage.removeItem(AUTH_STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

// ===== 数据同步 =====

/**
 * A 401 from the sync API on *page load* means the stored token has expired
 * (web sessions last 30 days) or was revoked — clear it so the user sees the
 * sign-in button instead of a permanently broken "signed in" state.
 *
 * We deliberately do NOT do this for a sync that happens right after a
 * successful login: that token is seconds old, so a 401 there points at the
 * sync endpoint (or a server-side issue), not at the session. Revoking the
 * fresh session would make "login succeeded" instantly undo itself.
 */
/** A sync 401 within this window after login is not treated as an expired session. */
const FRESH_SESSION_GRACE_MS = 60_000

/** `loginAt` of the stored session (persisted, so it survives a reload). */
function storedLoginAt(): number {
  const auth = getStoredAuth()
  return auth?.loginAt ?? 0
}

function handleUnauthorized(status: number): void {
  if (status !== 401) return
  if (Date.now() - storedLoginAt() < FRESH_SESSION_GRACE_MS) return
  clearAuth()
  window.dispatchEvent(new Event('gitfun:auth'))
}

/** 拉取云端快照。未登录 / 401 返回空数组（旧会话的 401 会清除本地登录态）。 */
export async function syncQuery(accessToken: string): Promise<SyncRemoteItem[]> {
  const result = await requestJson('/api/liangshibao/v1/sync/query', { method: 'GET' }, accessToken)
  handleUnauthorized(result.status)
  // A rejected token is an error, not "no data" — callers use the throw to
  // tell the user sync did not happen instead of claiming it succeeded.
  if (result.status === 401) throw new Error('sync: unauthorized')
  if (result.code !== 200 || !Array.isArray(result.data)) return []
  return (result.data as SyncRemoteItem[]).filter((i) => i && typeof i.key === 'string' && typeof i.value === 'string')
}

/** 上传同步快照（服务端按 key 覆盖，幂等）。401 会清除本地登录态。 */
export async function syncUpload(accessToken: string, items: SyncItem[]): Promise<ApiResult> {
  const result = await requestJson(
    '/api/liangshibao/v1/sync/upload',
    { method: 'POST', body: JSON.stringify({ items }) },
    accessToken,
  )
  handleUnauthorized(result.status)
  return result
}

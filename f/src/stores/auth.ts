/**
 * 文件：src/stores/auth.ts
 * 分块：状态层 / 认证状态
 *
 * token 由 /login 返回（有效期 7 天），存入 localStorage；
 * 用户信息优先用登录时填写的用户名，进入主界面前再用 /me 校验并补全。
 * 401 表示令牌失效，需引导重新登录；503 表示鉴权服务暂时不可用，仅提示重试。
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getMe, logout as logoutApi } from '@/api/auth'
import type { ApiResult } from '@/types/api'
import type { AuthUser } from '@/types/auth'

const TOKEN_KEY = 'demo.auth.token'
const USER_KEY = 'demo.auth.user'

function readStorage(key: string): string {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* 隐私模式等场景可能不可写，忽略 */
  }
}

function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch {
    /* 忽略 */
  }
}

function readUser(): AuthUser | null {
  const raw = readStorage(USER_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<AuthUser> | null
    if (parsed && typeof parsed.username === 'string' && parsed.username) {
      return {
        id: typeof parsed.id === 'number' ? parsed.id : undefined,
        username: parsed.username,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : undefined,
      }
    }
  } catch {
    /* 缓存被污染，按无用户处理 */
  }
  return null
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string>(readStorage(TOKEN_KEY))
  const user = ref<AuthUser | null>(readUser())

  const isLoggedIn = computed(() => Boolean(token.value))

  /** 从登录响应体中提取 token（后端已回传 token 字段） */
  function extractToken(body: unknown): string {
    if (!body || typeof body !== 'object') return ''
    const record = body as Record<string, unknown>
    const candidate = record.token ?? record.access_token
    return typeof candidate === 'string' ? candidate : ''
  }

  function setUser(next: AuthUser): void {
    user.value = next
    writeStorage(USER_KEY, JSON.stringify(next))
  }

  function setSession(username: string, body: unknown): void {
    setUser({ username })
    const next = extractToken(body)
    if (next) {
      token.value = next
      writeStorage(TOKEN_KEY, next)
    }
  }

  function clearSession(): void {
    token.value = ''
    user.value = null
    removeStorage(TOKEN_KEY)
    removeStorage(USER_KEY)
  }

  /**
   * 校验登录态并补全用户信息。
   * 401 时自动清理本地会话；其它错误保留会话，由调用方决定是否提示。
   */
  async function fetchMe(): Promise<ApiResult> {
    const result = await getMe()
    if (result.ok && result.data && typeof result.data === 'object') {
      const data = result.data as { id?: number; username?: string; created_at?: string }
      if (typeof data.username === 'string') {
        setUser({
          id: data.id,
          username: data.username,
          createdAt: data.created_at,
        })
      }
    } else if (result.status === 401) {
      clearSession()
    }
    return result
  }

  /** 登出当前设备；成功或令牌本已失效时清理本地会话 */
  async function logout(): Promise<ApiResult> {
    const result = await logoutApi()
    if (result.ok || result.status === 401) clearSession()
    return result
  }

  return {
    token,
    user,
    isLoggedIn,
    extractToken,
    setSession,
    setUser,
    clearSession,
    fetchMe,
    logout,
  }
})
/**
 * 文件：src/stores/auth.ts
 * 分块：状态层 / 认证状态
 *
 * 现状：后端 login.py 只把 token 写进 Redis，响应体不回传 token。
 * extractToken() 已兼容 token / access_token 两种字段，后端补齐后自动生效。
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { AuthUser } from '@/types/auth'

const TOKEN_KEY = 'demo.auth.token'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string>(readToken())
  const user = ref<AuthUser | null>(null)

  const isLoggedIn = computed(() => Boolean(token.value))

  function readToken(): string {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || ''
    } catch {
      return ''
    }
  }

  /** 从登录响应体中提取 token（当前后端不返回，取不到就是空串） */
  function extractToken(body: unknown): string {
    if (!body || typeof body !== 'object') return ''
    const record = body as Record<string, unknown>
    const candidate = record.token ?? record.access_token
    return typeof candidate === 'string' ? candidate : ''
  }

  function setSession(username: string, body: unknown) {
    user.value = { username }
    const next = extractToken(body)
    if (next) {
      token.value = next
      try {
        sessionStorage.setItem(TOKEN_KEY, next)
      } catch {
        /* 无痕模式下可能不可写，忽略 */
      }
    }
  }

  function clearSession() {
    token.value = ''
    user.value = null
    try {
      sessionStorage.removeItem(TOKEN_KEY)
    } catch {
      /* 忽略 */
    }
  }

  return { token, user, isLoggedIn, extractToken, setSession, clearSession }
})
/**
 * 文件：src/utils/http.ts
 * 分块：工具层 / HTTP 客户端
 *
 * 职责：axios 实例 + 拦截器。所有请求的唯一出口。
 * 设计要点：
 *  1. 永不 throw —— 统一返回 ApiResult，调用方只需判断 result.ok。
 *  2. 无论成功失败，status / data / raw 都原样保留，供弹窗展示真实响应码。
 *  3. token 注入、超时、baseURL 都在这里处理，页面层不感知。
 */
import axios, { type AxiosRequestConfig } from 'axios'
import { env } from '@/utils/env'
import type { ApiResult, NetworkCode } from '@/types/api'

/** 全局 token 读取钩子，由 auth store 注册，避免工具层依赖 store 造成循环引用 */
let tokenProvider: () => string | null = () => null

export function setTokenProvider(provider: () => string | null): void {
  tokenProvider = provider
}

const instance = axios.create({
  baseURL: env.apiBase,
  timeout: env.requestTimeout,
  headers: { Accept: 'application/json' },
  // 由我们自己解析响应体，保证失败分支也能拿到原始文本
  validateStatus: () => true,
})

/** 请求拦截：注入 Bearer Token */
instance.interceptors.request.use((config) => {
  const token = tokenProvider()
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`)
  }
  return config
})

function safeStringify(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function normalizeError(error: unknown): NetworkCode {
  if (axios.isCancel(error)) return 'ABORTED'
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return 'TIMEOUT'
    if (!error.response) return 'NETWORK'
  }
  return 'UNKNOWN'
}

/**
 * 发送请求，返回归一化结果。
 * @example const r = await request<{msg: string}>({ url: '/login', method: 'POST', data: form })
 */
export async function request<T = unknown>(config: AxiosRequestConfig): Promise<ApiResult<T>> {
  const startedAt = performance.now()

  try {
    const response = await instance.request<T>(config)
    const elapsedMs = Math.round(performance.now() - startedAt)
    const status = response.status

    return {
      status,
      data: response.data ?? null,
      raw: safeStringify(response.data),
      ok: status >= 200 && status < 300,
      networkCode: null,
      elapsedMs,
    }
  } catch (error) {
    const elapsedMs = Math.round(performance.now() - startedAt)
    const networkCode = normalizeError(error)

    return {
      status: 0,
      data: null,
      raw: error instanceof Error ? error.message : String(error),
      ok: false,
      networkCode,
      elapsedMs,
    }
  }
}

export function get<T = unknown>(url: string, params?: Record<string, unknown>) {
  return request<T>({ url, method: 'GET', params })
}

export function post<T = unknown>(url: string, data?: unknown) {
  return request<T>({ url, method: 'POST', data })
}
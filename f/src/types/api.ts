/**
 * 文件：src/types/api.ts
 * 分块：类型层 / 接口契约
 * 职责：描述后端响应的结构。与 README.md 的接口文档一一对应。
 */

/** 后端通用错误响应（FastAPI HTTPException） */
export interface ApiError {
  detail: string | ValidationItem[]
}

/** FastAPI 422 校验错误项 */
export interface ValidationItem {
  type: string
  loc: (string | number)[]
  msg: string
  input?: unknown
  ctx?: Record<string, unknown>
}

/** 注册 / 登录 / 登出等通用消息响应 */
export interface AuthMessage {
  msg: string
  /** 仅 /login 返回 */
  token?: string
}

/** 请求归一化结果：无论成功失败都返回该结构，永不 throw */
export interface ApiResult<T = unknown> {
  /** HTTP 状态码；0 表示未拿到响应（网络/超时） */
  status: number
  /** 已解析的响应体 */
  data: T | ApiError | null
  /** 原始响应文本，便于排查 */
  raw: string
  /** 是否 2xx */
  ok: boolean
  /** 网络异常分类，仅 status === 0 时有值 */
  networkCode: NetworkCode | null
  /** 耗时毫秒 */
  elapsedMs: number
}

export type NetworkCode = 'TIMEOUT' | 'NETWORK' | 'ABORTED' | 'UNKNOWN'
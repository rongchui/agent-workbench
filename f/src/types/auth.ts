/**
 * 文件：src/types/auth.ts
 * 分块：类型层 / 认证业务
 */

export interface LoginPayload {
  username: string
  password: string
}

export type RegisterPayload = LoginPayload

/** 当前登录用户（来自登录响应或 /me） */
export interface AuthUser {
  id?: number
  username: string
  createdAt?: string
}

/** GET /me 的成功响应 */
export interface MeResponse {
  id: number
  username: string
  created_at: string
}

/**
 * /login 与 /load 返回的单条会话历史。
 * role: human = 用户消息，ai = 模型回答；msg 为消息内容；created_at 为时间字符串。
 * /login 当前只返回最新 10 条且不带 id；/load 的每页记录带 id。
 */
export interface ServerHistoryItem {
  id?: number
  role: string
  msg: string
  created_at: string
}

/** POST /login 的成功响应（history 为最新 10 条，按 id 升序） */
export interface LoginResponse {
  msg: string
  token: string
  history: ServerHistoryItem[]
}
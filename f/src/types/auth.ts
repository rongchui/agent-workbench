/**
 * 文件：src/types/auth.ts
 * 分块：类型层 / 认证业务
 */

export interface LoginPayload {
  username: string
  password: string
}

export type RegisterPayload = LoginPayload

/** 登录用户信息（当前后端不回传，先占位） */
export interface AuthUser {
  username: string
  token?: string
}
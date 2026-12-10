/**
 * 文件：src/api/auth.ts
 * 分块：API 层 / 认证接口
 *
 * 只描述「后端有哪些接口、要什么参数」，不含任何界面逻辑。
 * 新增业务模块时，在 src/api/ 下按领域建文件，不要堆在同一个文件里。
 */
import { post } from '@/utils/http'
import type { AuthMessage } from '@/types/api'
import type { LoginPayload, RegisterPayload } from '@/types/auth'

/**
 * 注册：POST /register
 * 成功 201 {"msg":"注册成功，用户信息已写入"}
 * 失败 400 用户名已存在 / 409 抢注 / 422 校验 / 500 数据库
 */
export function register(payload: RegisterPayload) {
  return post<AuthMessage>('/register', payload)
}

/**
 * 登录：POST /login
 * 成功 200 {"msg":"登录成功！欢迎{username}"}
 * 失败 400 用户名或密码错误 / 422 校验 / 500 Redis 异常
 */
export function login(payload: LoginPayload) {
  return post<AuthMessage>('/login', payload)
}
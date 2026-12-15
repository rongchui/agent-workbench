/**
 * 文件：src/api/auth.ts
 * 分块：API 层 / 认证接口
 *
 * 只描述「后端有哪些接口、要什么参数」，不含任何界面逻辑。
 * 新增业务模块时，在 src/api/ 下按领域建文件，不要堆在同一个文件里。
 */
import { get, post } from '@/utils/http'
import type { AuthMessage } from '@/types/api'
import type { LoginPayload, LoginResponse, MeResponse, RegisterPayload } from '@/types/auth'

/**
 * 注册：POST /register
 * 成功 201 {"msg":"注册成功，用户信息已写入"}
 * 失败 400 抢注 / 409 用户名已存在 / 422 校验 / 500 数据库
 */
export function register(payload: RegisterPayload) {
  return post<AuthMessage>('/register', payload)
}

/**
 * 登录：POST /login
 * 成功 200 {"msg": "...", "token": "<uuid>", "history": [{"id","role","msg","created_at"}]}
 * history 是该用户的全部会话历史（按 id 升序），无记录时为空数组 []
 * 失败 400 用户名或密码错误 / 422 校验 / 500 数据库 / 503 鉴权服务不可用
 */
export function login(payload: LoginPayload) {
  return post<LoginResponse>('/login', payload)
}

/**
 * 当前用户：GET /me（需鉴权）
 * 成功 200 {"id","username","created_at"}
 * 失败 401 未登录/令牌失效 / 500 / 503 鉴权服务不可用
 */
export function getMe() {
  return get<MeResponse>('/me')
}

/**
 * 登出当前设备：POST /logout（需鉴权）
 * 成功 200 {"msg":"已退出登录"}
 * 失败 401 / 503
 */
export function logout() {
  return post<AuthMessage>('/logout')
}

/**
 * 登出全部设备：POST /logout-all（需鉴权）
 * 成功 200 {"msg":"已退出全部 {n} 个登录会话"}
 * 失败 401 / 503
 */
export function logoutAll() {
  return post<AuthMessage>('/logout-all')
}
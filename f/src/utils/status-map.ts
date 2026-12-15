/**
 * 文件：src/utils/status-map.ts
 * 分块：工具层 / 状态码契约（唯一转换点）
 * 依据：README.md「3. 状态码解析」+ 后端实测行为
 *
 * 约定：全项目只有这里解释 HTTP 状态码语义。
 * 新增业务错误码时改这里，不要在各页面写 if (status === 400)。
 */
import type { ApiError, ValidationItem } from '@/types/api'
import type { FeedbackLevel, FeedbackView } from '@/types/feedback'

interface StatusMeta {
  level: FeedbackLevel
  title: string
}

export const STATUS_MAP: Record<number, StatusMeta> = {
  200: { level: 'success', title: '请求成功' },
  201: { level: 'success', title: '资源创建成功' },
  400: { level: 'warning', title: '客户端参数错误' },
  401: { level: 'warning', title: '未登录或登录凭证过期' },
  403: { level: 'warning', title: '已登录，但未拥有访问权限' },
  404: { level: 'warning', title: '资源不存在' },
  409: { level: 'warning', title: '资源冲突' },
  422: { level: 'warning', title: '格式校验未通过' },
  500: { level: 'error', title: '服务器内部异常' },
  503: { level: 'warning', title: '依赖服务暂时不可用' },
}

/** 字段英文名 -> 中文标签，用于翻译 422 的 loc */
const FIELD_LABELS: Record<string, string> = {
  username: '用户名',
  password: '密码',
  message: '消息',
}

/** 网络异常提示语 */
export const NETWORK_HINTS: Record<string, string> = {
  TIMEOUT: '请求超时，后端可能正在处理长任务或服务未启动。',
  NETWORK: '无法连接后端：请确认服务已启动，且接口地址配置正确。',
  ABORTED: '请求已被主动取消。',
  UNKNOWN: '请求未正常完成，请稍后重试。',
}

/** 把 FastAPI 422 的 detail 数组压成一行中文 */
export function describeValidation(detail: ValidationItem[]): string {
  return detail
    .map((item) => {
      const loc = Array.isArray(item.loc) ? item.loc : []
      const field = loc.length ? String(loc[loc.length - 1]) : ''
      const label = FIELD_LABELS[field] || field || '参数'
      return `${label}：${item.msg || '格式不合法'}`
    })
    .join('；')
}

/**
 * 归纳一次响应，产出界面可直接使用的展示模型。
 * @param status HTTP 状态码，0 表示未收到响应
 * @param data 已解析的响应体
 * @param networkCode 网络异常分类
 */
export function describeResponse(
  status: number,
  data: unknown,
  networkCode?: string | null,
): FeedbackView {
  if (status === 0) {
    const code = networkCode && NETWORK_HINTS[networkCode] ? networkCode : 'UNKNOWN'
    return {
      ok: false,
      level: 'error',
      title: '网络请求异常',
      status: 0,
      message: NETWORK_HINTS[code],
      detail: data,
    }
  }

  const meta: StatusMeta = STATUS_MAP[status] ?? {
    level: status >= 500 ? 'error' : status >= 400 ? 'warning' : 'info',
    title: `HTTP ${status}`,
  }

  let message = ''
  if (data && typeof data === 'object') {
    const body = data as Partial<ApiError> & { msg?: string }
    if (body.detail !== undefined) {
      message = Array.isArray(body.detail)
        ? describeValidation(body.detail)
        : String(body.detail)
    } else if (body.msg !== undefined) {
      message = String(body.msg)
    }
  } else if (typeof data === 'string' && data) {
    message = data
  }

  if (!message) {
    message = status >= 200 && status < 300 ? '操作已完成' : '未返回可读的错误信息'
  }

  return {
    ok: status >= 200 && status < 300,
    level: meta.level,
    title: meta.title,
    status,
    message,
    detail: data,
  }
}
/**
 * 文件：src/types/feedback.ts
 * 分块：类型层 / 反馈展示
 */

/** 状态码等级，决定弹窗配色 */
export type FeedbackLevel = 'success' | 'warning' | 'error' | 'info'

/** StatusMap 产出的展示模型，供弹窗直接消费 */
export interface FeedbackView {
  ok: boolean
  level: FeedbackLevel
  title: string
  status: number
  message: string
  detail: unknown
}

/** 请求上下文与弹窗行为配置 */
export interface FeedbackMeta {
  method?: string
  endpoint?: string
  elapsedMs?: number
  /** 底部主按钮文案，默认「知道了」 */
  confirmText?: string
  /** 是否允许点遮罩 / Esc / 关闭按钮关闭；默认 true。结果确认窗口设为 false，只能点主按钮 */
  dismissible?: boolean
  /** 是否展示请求上下文和原始响应体，默认 true */
  showDetails?: boolean
  /** 点击主按钮后的回调（例如登录成功后跳转） */
  onConfirm?: () => void
}
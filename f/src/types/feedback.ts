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

/** 请求上下文，用于弹窗副标题 */
export interface FeedbackMeta {
  method?: string
  endpoint?: string
  elapsedMs?: number
}
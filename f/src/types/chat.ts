/**
 * 文件：src/types/chat.ts
 * 分块：类型层 / 聊天业务
 */

export type ChatRole = 'user' | 'assistant'

/** done=正常结束；streaming=接收中；error=中断/失败；aborted=用户停止 */
export type ChatMessageStatus = 'done' | 'streaming' | 'error' | 'aborted'

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  status: ChatMessageStatus
  /** 错误或中断说明，正常消息为空 */
  error?: string
  /** SSE app_error 的错误码：model_unavailable / empty_reply / stream_error / storage_error */
  errorCode?: string
  createdAt: number
}

export interface ChatSession {
  id: string
  title: string
  /** 置顶主会话固定为 true，始终排在会话列表最前 */
  pinned: boolean
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
}

/** SSE event: token 的 data 结构 */
export interface ChatTokenPayload {
  text: string
}

/** SSE event: app_error 的 data 结构 */
export interface ChatAppErrorPayload {
  /** 错误码：model_unavailable / empty_reply / stream_error / storage_error（回答已生成但入库失败） */
  code: string
  detail: string
}
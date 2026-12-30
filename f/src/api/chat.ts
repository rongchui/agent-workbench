/**
 * 文件：src/api/chat.ts
 * 分块：API 层 / 流式聊天
 *
 * 为什么不用 axios：浏览器端拿不到 axios 的 ReadableStream，无法逐段渲染 SSE。
 * 这里用 fetch + ReadableStream 手动解析，事件语义见 README「6. 流式聊天」：
 *   event: token      data={"text": "..."}
 *   event: done       data={}                                  回答正常结束
 *   event: app_error  data={"code": "错误码", "detail": "..."}  回答失败或中途中断，不再发 done
 * 错误码：model_unavailable / empty_reply / stream_error
 *
 * HTTP 200 只表示鉴权和参数校验通过；模型调用、超时、中途中断都以 app_error 事件返回，
 * 不会改变 HTTP 状态码。HTTP 失败只剩 401 / 422 / 503。
 *
 * 聊天根地址走 VITE_CHAT_API_BASE（留空 = 同源），
 * 将来聊天服务独立部署到新端口时只改环境变量。
 */
import { env } from '@/utils/env'
import { request } from '@/utils/http'
import { createSseParser, type SseEvent } from '@/utils/sse'
import type { NetworkCode } from '@/types/api'
import type { ServerHistoryItem } from '@/types/auth'
import type { ChatAppErrorPayload, ChatTokenPayload } from '@/types/chat'

export const CHAT_ENDPOINT = '/main_chat'
export const LOAD_ENDPOINT = '/load'

export interface ChatStreamOptions {
  signal?: AbortSignal
  onToken?: (text: string) => void
  onDone?: () => void
  /** detail 为展示文案，code 为后端错误码（可能为空串） */
  onAppError?: (detail: string, code: string) => void
}

export interface ChatStreamResult {
  /** 是否拿到 2xx 响应 */
  ok: boolean
  status: number
  data: unknown
  raw: string
  networkCode: NetworkCode | null
  elapsedMs: number
  /** 收到 done 事件，回答正常结束 */
  completed: boolean
  appError: string | null
  /** app_error 的 code，仅收到 app_error 时有值 */
  appErrorCode: string | null
  /** 被 AbortController 主动停止 */
  aborted: boolean
  /** 连接断开且未收到 done（按中断处理） */
  interrupted: boolean
}

/**
 * 分页加载更早的聊天历史（README「7. 分页加载历史」）。
 * 请求方法 POST，start_num 走查询参数（不是请求体）；响应按 id 降序、每页最多 6 条。
 * 返回 ApiResult（不 throw）：失败时由调用方按状态码弹窗，401 时清理登录态。
 */
export function loadChatHistory(startNum: number) {
  return request<ServerHistoryItem[]>({
    url: LOAD_ENDPOINT,
    method: 'POST',
    params: { start_num: startNum },
    baseURL: env.chatBase,
  })
}

function resolveUrl(): string {
  const base = env.chatBase.replace(/\/+$/, '')
  return `${base}${CHAT_ENDPOINT}`
}

function parseJson(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export async function streamMainChat(
  message: string,
  token: string,
  options: ChatStreamOptions = {},
): Promise<ChatStreamResult> {
  const startedAt = performance.now()
  const result: ChatStreamResult = {
    ok: false,
    status: 0,
    data: null,
    raw: '',
    networkCode: null,
    elapsedMs: 0,
    completed: false,
    appError: null,
    appErrorCode: null,
    aborted: false,
    interrupted: false,
  }

  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  let finished = false

  try {
    const response = await fetch(resolveUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ message }),
      signal: options.signal,
    })

    result.status = response.status

    if (!response.ok) {
      const text = await response.text()
      result.raw = text
      result.data = parseJson(text)
      result.elapsedMs = Math.round(performance.now() - startedAt)
      return result
    }

    result.ok = true

    if (!response.body) {
      result.ok = false
      result.networkCode = 'UNKNOWN'
      result.raw = '响应没有可读取的数据流'
      result.elapsedMs = Math.round(performance.now() - startedAt)
      return result
    }

    reader = response.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let rawText = ''

    const handleEvent = (evt: SseEvent): void => {
      if (finished) return
      const payload = parseJson(evt.data)

      if (evt.event === 'token') {
        const text = (payload as Partial<ChatTokenPayload> | null)?.text
        if (typeof text === 'string' && text) options.onToken?.(text)
        return
      }

      if (evt.event === 'done') {
        finished = true
        result.completed = true
        options.onDone?.()
        return
      }

      if (evt.event === 'app_error') {
        finished = true
        const errorPayload = (payload ?? {}) as Partial<ChatAppErrorPayload>
        const detail = errorPayload.detail
        const code = errorPayload.code
        result.appError = typeof detail === 'string' && detail ? detail : '回答中断，请重试'
        result.appErrorCode = typeof code === 'string' && code ? code : null
        options.onAppError?.(result.appError, result.appErrorCode ?? '')
      }
    }

    const parser = createSseParser(handleEvent)

    while (!finished) {
      const { value, done } = await reader.read()
      if (done) break
      const text = decoder.decode(value, { stream: true })
      rawText += text
      parser.push(text)
    }

    if (!finished) {
      const tail = decoder.decode()
      if (tail) {
        rawText += tail
        parser.push(tail)
      }
      parser.end()
    }

    result.raw = rawText
    result.elapsedMs = Math.round(performance.now() - startedAt)
    if (!result.completed && !result.appError) result.interrupted = true
    return result
  } catch (error) {
    result.elapsedMs = Math.round(performance.now() - startedAt)
    const name = (error as { name?: string } | null)?.name

    if (name === 'AbortError' || options.signal?.aborted) {
      result.aborted = true
    } else {
      result.ok = false
      result.status = 0
      result.networkCode = error instanceof TypeError ? 'NETWORK' : 'UNKNOWN'
      result.raw = error instanceof Error ? error.message : String(error)
    }
    return result
  } finally {
    if (finished && reader) {
      try {
        await reader.cancel()
      } catch {
        /* 流已经关闭 */
      }
    }
    try {
      reader?.releaseLock()
    } catch {
      /* 已释放 */
    }
  }
}
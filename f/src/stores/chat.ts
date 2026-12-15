/**
 * 文件：src/stores/chat.ts
 * 分块：状态层 / 聊天会话与流式消息
 *
 * 约定：
 *  - 主会话（id=main）永远存在、置顶且排在最前；
 *  - 会话历史保存在 localStorage（按用户名隔离），后端当前不持久化聊天记录；
 *  - 同一时间只允许一个流式回答，停止/切换会话时中止当前流并保留已显示文字。
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { CHAT_ENDPOINT, streamMainChat } from '@/api/chat'
import { useAuthStore } from '@/stores/auth'
import { useFeedbackStore } from '@/stores/feedback'
import { describeResponse } from '@/utils/status-map'
import { mapServerHistory } from '@/utils/chat-history'
import type { ChatMessage, ChatSession } from '@/types/chat'

export const MAIN_SESSION_ID = 'main'
const STORAGE_PREFIX = 'demo.chat.v1:'

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function createMainSession(): ChatSession {
  const now = Date.now()
  return {
    id: MAIN_SESSION_ID,
    title: '主会话',
    pinned: true,
    messages: [],
    createdAt: now,
    updatedAt: now,
  }
}

function makeTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return '新会话'
  return clean.length > 18 ? `${clean.slice(0, 18)}…` : clean
}

function isSessionShape(value: unknown): value is ChatSession {
  if (!value || typeof value !== 'object') return false
  const s = value as Partial<ChatSession>
  return typeof s.id === 'string' && typeof s.title === 'string' && Array.isArray(s.messages)
}

/** 读取本地缓存时清洗消息；上次未结束的流按中断处理 */
function normalizeMessage(raw: unknown): ChatMessage | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Partial<ChatMessage>
  if (typeof m.id !== 'string' || typeof m.content !== 'string') return null
  if (m.role !== 'user' && m.role !== 'assistant') return null

  const wasStreaming = m.status === 'streaming'
  const status: ChatMessage['status'] = wasStreaming
    ? 'aborted'
    : m.status === 'error' || m.status === 'aborted'
      ? m.status
      : 'done'

  return {
    id: m.id,
    role: m.role,
    content: m.content,
    status,
    error: typeof m.error === 'string' && m.error ? m.error : wasStreaming ? '连接已中断' : undefined,
    errorCode: typeof m.errorCode === 'string' && m.errorCode ? m.errorCode : undefined,
    createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
  }
}

export const useChatStore = defineStore('chat', () => {
  const auth = useAuthStore()
  const feedback = useFeedbackStore()

  const sessions = ref<ChatSession[]>([createMainSession()])
  const activeId = ref<string>(MAIN_SESSION_ID)
  const sending = ref(false)

  let controller: AbortController | null = null
  let storageKey = ''

  /** 置顶会话在最前，其余按最近更新排序 */
  const orderedSessions = computed<ChatSession[]>(() =>
    [...sessions.value].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return b.updatedAt - a.updatedAt
    }),
  )

  const activeSession = computed<ChatSession>(
    () => sessions.value.find((s) => s.id === activeId.value) ?? sessions.value[0],
  )

  const isMainActive = computed(() => activeSession.value?.id === MAIN_SESSION_ID)

  function persist(): void {
    if (!storageKey) return
    try {
      localStorage.setItem(storageKey, JSON.stringify({ sessions: sessions.value, activeId: activeId.value }))
    } catch {
      /* 存储不可用时忽略，聊天仍可继续 */
    }
  }

  /** 按用户名加载本地会话；同一用户重复调用直接跳过 */
  function hydrate(username: string): void {
    if (!username) return
    const key = `${STORAGE_PREFIX}${username}`
    if (key === storageKey) return
    if (sending.value) abortStream()

    storageKey = key
    let restored: { sessions?: unknown; activeId?: unknown } | null = null
    try {
      const raw = localStorage.getItem(key)
      restored = raw ? (JSON.parse(raw) as { sessions?: unknown; activeId?: unknown }) : null
    } catch {
      restored = null
    }

    const list: ChatSession[] = []
    const seen = new Set<string>()
    const rawList = Array.isArray(restored?.sessions) ? restored.sessions : []

    for (const item of rawList) {
      if (!isSessionShape(item) || seen.has(item.id)) continue
      seen.add(item.id)
      const messages = item.messages
        .map(normalizeMessage)
        .filter((m): m is ChatMessage => m !== null)
      list.push({
        id: item.id,
        title: item.title || '新会话',
        pinned: item.id === MAIN_SESSION_ID,
        messages,
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      })
    }

    let main = list.find((s) => s.id === MAIN_SESSION_ID)
    if (!main) {
      main = createMainSession()
      list.unshift(main)
    }
    main.pinned = true
    main.title = '主会话'

    sessions.value = list
    const wanted = typeof restored?.activeId === 'string' ? restored.activeId : ''
    activeId.value = list.some((s) => s.id === wanted) ? wanted : MAIN_SESSION_ID
  }

  /**
   * 登录成功后把 /login 返回的 history 写入置顶主会话并渲染。
   *
   * 后端返回的是该用户的全部会话历史（按 id 升序，role: human/ai），
   * 当前后端不区分 session_id，因此以服务端为准替换主会话的消息；
   * 本地其它会话保持不变（仅主会话与服务端历史同步）。
   * rawHistory 不是数组（旧响应未带 history）时不做任何改动。
   */
  function applyServerHistory(username: string, rawHistory: unknown): void {
    if (!username || !Array.isArray(rawHistory)) return

    hydrate(username)
    if (sending.value) abortStream()

    const messages = mapServerHistory(rawHistory)
    let main = sessions.value.find((s) => s.id === MAIN_SESSION_ID)
    if (!main) {
      main = createMainSession()
      sessions.value.unshift(main)
    }

    main.messages = messages
    main.title = '主会话'
    main.pinned = true
    main.updatedAt = Date.now()
    activeId.value = MAIN_SESSION_ID
    persist()
  }

  /** 清空当前内存会话（不删除本地历史缓存） */
  function reset(): void {
    abortStream()
    sessions.value = [createMainSession()]
    activeId.value = MAIN_SESSION_ID
    storageKey = ''
  }

  function abortStream(): void {
    if (controller) {
      const current = controller
      controller = null
      current.abort()
    }
    sending.value = false
  }

  /** 新建会话；已有空白会话时直接切过去，避免产生多个空会话 */
  function createSession(): string {
    const empty = sessions.value.find((s) => !s.pinned && s.messages.length === 0)
    if (empty) {
      activeId.value = empty.id
      persist()
      return empty.id
    }

    if (sending.value) abortStream()

    const now = Date.now()
    const session: ChatSession = {
      id: `s-${createId()}`,
      title: '新会话',
      pinned: false,
      messages: [],
      createdAt: now,
      updatedAt: now,
    }
    sessions.value.push(session)
    activeId.value = session.id
    persist()
    return session.id
  }

  function selectSession(id: string): void {
    if (!sessions.value.some((s) => s.id === id) || id === activeId.value) return
    if (sending.value) abortStream()
    activeId.value = id
    persist()
  }

  function stop(): void {
    abortStream()
  }

  /**
   * 发送一条消息并消费 SSE 流。
   * 返回本次请求的原始结果，供页面按状态码做跳转等副作用。
   */
  async function send(raw: string) {
    const text = raw.trim()
    if (!text || sending.value || !auth.token) return null

    const session = activeSession.value
    if (!session) return null

    const now = Date.now()
    session.messages.push({
      id: createId(),
      role: 'user',
      content: text,
      status: 'done',
      createdAt: now,
    })
    session.messages.push({
      id: createId(),
      role: 'assistant',
      content: '',
      status: 'streaming',
      createdAt: now,
    })

    // 从响应式数组里重新取消息，确保后续增量修改能触发视图更新
    const assistant = session.messages[session.messages.length - 1]

    if (!session.pinned && session.messages.filter((m) => m.role === 'user').length === 1) {
      session.title = makeTitle(text)
    }
    session.updatedAt = now
    persist()

    const ctrl = new AbortController()
    controller = ctrl
    sending.value = true

    const result = await streamMainChat(text, auth.token, {
      signal: ctrl.signal,
      onToken: (chunk) => {
        assistant.content += chunk
        session.updatedAt = Date.now()
      },
      onDone: () => {
        assistant.status = 'done'
        session.updatedAt = Date.now()
        persist()
      },
      onAppError: (detail, code) => {
        // 保留已显示的文字（README 约定）；code 为 model_unavailable / empty_reply / stream_error
        assistant.status = 'error'
        assistant.error = detail
        assistant.errorCode = code || undefined
        session.updatedAt = Date.now()
        persist()
      },
    })

    if (result.aborted) {
      assistant.status = 'aborted'
      assistant.error = '已停止生成'
      if (!assistant.content) assistant.content = ''
    } else if (!result.ok) {
      const view = describeResponse(result.status, result.data, result.networkCode)
      assistant.status = 'error'
      assistant.error = view.message
      feedback.show(view, {
        method: 'POST',
        endpoint: CHAT_ENDPOINT,
        elapsedMs: result.elapsedMs,
      })
      // 401 表示令牌失效：清理本地会话，页面监听到未登录后跳转登录页
      if (result.status === 401) auth.clearSession()
    } else if (result.appError) {
      if (assistant.status === 'streaming') {
        assistant.status = 'error'
        assistant.error = result.appError
        assistant.errorCode = result.appErrorCode ?? undefined
      }
    } else if (result.interrupted) {
      assistant.status = 'error'
      assistant.error = '连接中断，回答可能不完整，请重试'
    } else if (result.completed) {
      assistant.status = 'done'
    }

    if (assistant.status === 'streaming') assistant.status = 'done'

    session.updatedAt = Date.now()
    if (controller === ctrl) {
      controller = null
      sending.value = false
    }
    persist()
    return result
  }

  return {
    sessions,
    activeId,
    sending,
    orderedSessions,
    activeSession,
    isMainActive,
    hydrate,
    applyServerHistory,
    reset,
    createSession,
    selectSession,
    send,
    stop,
  }
})
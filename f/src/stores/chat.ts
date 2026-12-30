/**
 * 文件：src/stores/chat.ts
 * 分块：状态层 / 聊天会话与流式消息
 *
 * 约定：
 *  - 主会话（id=main）永远存在、置顶且排在最前；
 *  - 会话历史保存在 localStorage（按用户名隔离）；
 *  - 同一时间只允许一个流式回答，停止/切换会话时中止当前流并保留已显示文字；
 *  - 登录后主会话展示最新 10 条历史，向上滑动时通过 POST /load 每次加载 6 条更早记录。
 */
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { CHAT_ENDPOINT, LOAD_ENDPOINT, loadChatHistory, streamMainChat } from '@/api/chat'
import { useAuthStore } from '@/stores/auth'
import { useFeedbackStore } from '@/stores/feedback'
import { describeResponse } from '@/utils/status-map'
import { mapServerHistory } from '@/utils/chat-history'
import type { ServerHistoryItem } from '@/types/auth'
import type { ChatMessage, ChatSession } from '@/types/chat'

export const MAIN_SESSION_ID = 'main'
const STORAGE_PREFIX = 'demo.chat.v1:'
const HISTORY_PAGE_SIZE = 6
const HISTORY_INITIAL_OFFSET = 11
const LOGIN_HISTORY_LIMIT = 10

interface HistoryPaging {
  /** 下一次 /load 的 start_num：初始 11，成功加载后 +6，新回答入库后同步 +2 */
  nextStartNum: number
  /** 是否可能还有更早的服务端历史 */
  hasMore: boolean
}

/** 用于跨页去重：role + 内容 + 解析后的时间戳 */
function messageKey(message: ChatMessage): string {
  return `${message.role}|${message.content}|${message.createdAt}`
}

function normalizePaging(raw: unknown, fallbackHasMore: boolean): HistoryPaging {
  if (raw && typeof raw === 'object') {
    const record = raw as Partial<HistoryPaging>
    const nextStartNum =
      typeof record.nextStartNum === 'number' && Number.isFinite(record.nextStartNum)
        ? Math.max(0, Math.floor(record.nextStartNum))
        : HISTORY_INITIAL_OFFSET
    return {
      nextStartNum,
      hasMore: typeof record.hasMore === 'boolean' ? record.hasMore : fallbackHasMore,
    }
  }
  return { nextStartNum: HISTORY_INITIAL_OFFSET, hasMore: fallbackHasMore }
}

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
  const loadingHistory = ref(false)
  const historyPaging = ref<HistoryPaging>({
    nextStartNum: HISTORY_INITIAL_OFFSET,
    hasMore: false,
  })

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

  /** 只有主会话对应服务端历史，才显示「加载更早消息」 */
  const hasMoreHistory = computed(
    () => activeId.value === MAIN_SESSION_ID && historyPaging.value.hasMore,
  )

  function persist(): void {
    if (!storageKey) return
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          sessions: sessions.value,
          activeId: activeId.value,
          paging: historyPaging.value,
        }),
      )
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
    let restored: { sessions?: unknown; activeId?: unknown; paging?: unknown } | null = null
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

    // 恢复分页游标；旧缓存没有 paging 时，按主会话条数推断是否可能还有更早历史
    const mainCount = main.messages.length
    historyPaging.value = normalizePaging(restored?.paging, mainCount >= LOGIN_HISTORY_LIMIT)
    loadingHistory.value = false
  }

  /**
   * 登录成功后把 /login 返回的 history 写入置顶主会话并渲染。
   *
   * 当前后端 /login 只返回最新 10 条历史（按 id 升序，role: human/ai，且不返回 id），
   * 更早记录通过 historyPaging（POST /load）继续向上加载；后端不区分 session_id，
   * 因此以服务端为准替换主会话的消息，本地其它会话保持不变。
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
    historyPaging.value = {
      nextStartNum: HISTORY_INITIAL_OFFSET,
      hasMore: messages.length >= LOGIN_HISTORY_LIMIT,
    }
    loadingHistory.value = false
    persist()
  }

  /** 清空当前内存会话（不删除本地历史缓存） */
  function reset(): void {
    abortStream()
    sessions.value = [createMainSession()]
    activeId.value = MAIN_SESSION_ID
    storageKey = ''
    loadingHistory.value = false
    historyPaging.value = { nextStartNum: HISTORY_INITIAL_OFFSET, hasMore: false }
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

    // 正常完成时后端会新增 human/ai 两条记录；把分页游标同步后移 2，
    // 保证之后 /load 的 offset 仍对齐到登录时那 10 条之前，避免重复。
    if (result.completed) historyPaging.value.nextStartNum += 2

    session.updatedAt = Date.now()
    if (controller === ctrl) {
      controller = null
      sending.value = false
    }
    persist()
    return result
  }

  /**
   * 向上加载更早的历史消息（POST /load?start_num=...）。
   * 首次 start_num=11，之后每次成功 +6；响应按 id 降序，前端反转后拼接到最前面。
   * 只有主会话可加载；失败时弹窗展示状态码，游标不前移；401 清理登录态。
   */
  async function loadOlderHistory() {
    if (loadingHistory.value || sending.value || !auth.token) return null
    if (activeId.value !== MAIN_SESSION_ID) return null
    if (!historyPaging.value.hasMore) return null

    const session = sessions.value.find((s) => s.id === MAIN_SESSION_ID)
    if (!session) return null

    const startNum = historyPaging.value.nextStartNum
    loadingHistory.value = true

    const result = await loadChatHistory(startNum)
    loadingHistory.value = false

    if (!result.ok) {
      const view = describeResponse(result.status, result.data, result.networkCode)
      feedback.show(view, {
        method: 'POST',
        endpoint: LOAD_ENDPOINT,
        elapsedMs: result.elapsedMs,
      })
      if (result.status === 401) auth.clearSession()
      return result
    }

    // 请求期间可能退出登录/切换用户：原 session 已不在当前列表中则不再写入
    if (!sessions.value.includes(session)) return result

    const rawItems: ServerHistoryItem[] = Array.isArray(result.data) ? result.data : []
    // 后端按 id 降序返回本页（最新在前），反转成时间升序后再插到现有消息前面
    const older = mapServerHistory(rawItems).reverse()

    const existingIds = new Set(session.messages.map((m) => m.id))
    const existingKeys = new Set(session.messages.map(messageKey))
    const uniqueOlder = older.filter(
      (m) => !existingIds.has(m.id) && !existingKeys.has(messageKey(m)),
    )

    if (uniqueOlder.length) {
      session.messages.unshift(...uniqueOlder)
      session.updatedAt = Date.now()
    }

    historyPaging.value = {
      nextStartNum: startNum + HISTORY_PAGE_SIZE,
      // 不足 6 条说明已到最早；恰好 6 条时保留 hasMore，下次可能返回 []
      hasMore: rawItems.length === HISTORY_PAGE_SIZE,
    }
    persist()
    return result
  }

  return {
    sessions,
    activeId,
    sending,
    loadingHistory,
    historyPaging,
    hasMoreHistory,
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
    loadOlderHistory,
  }
})
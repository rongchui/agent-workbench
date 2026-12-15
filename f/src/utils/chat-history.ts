/**
 * 文件：src/utils/chat-history.ts
 * 分块：工具层 / 登录历史映射
 * 职责：把 /login 返回的 history（role: human / ai）映射为界面的 ChatMessage。
 *
 * 兼容处理：
 *  - role 同时接受 human/user 与 ai/assistant；
 *  - created_at 兼容 ISO（2024-01-01T00:00:00）与空格分隔（2024-01-01 00:00:00）；
 *  - 缺失或非法条目直接跳过，不让脏数据阻断整个历史渲染。
 */
import type { ServerHistoryItem } from '@/types/auth'
import type { ChatMessage } from '@/types/chat'

function toTimestamp(value: unknown): number {
  if (typeof value !== 'string' || !value) return Date.now()
  const normalized = value.includes('T') ? value : value.replace(' ', 'T')
  const ts = Date.parse(normalized)
  return Number.isFinite(ts) ? ts : Date.now()
}

function mapRole(role: unknown): ChatMessage['role'] | null {
  if (role === 'human' || role === 'user') return 'user'
  if (role === 'ai' || role === 'assistant') return 'assistant'
  return null
}

/** 映射登录返回的 history；非数组返回空数组 */
export function mapServerHistory(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return []

  const messages: ChatMessage[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const entry = item as Partial<ServerHistoryItem>
    const role = mapRole(entry.role)
    if (!role || typeof entry.msg !== 'string') continue

    const rawId =
      entry.id !== undefined && entry.id !== null
        ? String(entry.id)
        : `${Date.now()}-${messages.length}`

    messages.push({
      id: `history-${rawId}`,
      role,
      content: entry.msg,
      status: 'done',
      createdAt: toTimestamp(entry.created_at),
    })
  }
  return messages
}
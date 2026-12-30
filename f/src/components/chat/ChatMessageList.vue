<!--
  文件：src/components/chat/ChatMessageList.vue
  分块：组件层 / 消息列表
  职责：渲染消息气泡、空会话欢迎语与建议问题；新消息到达或流式内容增长时自动滚动到底部。
-->
<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import ChatMessageItem from './ChatMessageItem.vue'
import type { ChatMessage } from '@/types/chat'

const props = defineProps<{
  messages: ChatMessage[]
  username: string
  greeting: string
  pinned: boolean
  /** 主会话是否还有更早的服务端历史可加载 */
  hasMoreHistory: boolean
  /** 正在请求 /load，防止重复触发 */
  loadingHistory: boolean
}>()

const emit = defineEmits<{
  pick: [text: string]
  loadHistory: []
}>()

const scroller = ref<HTMLElement | null>(null)
/** 距离顶部多少像素内触发加载更早消息 */
const LOAD_THRESHOLD = 48
/** 上一次滚动位置：只有用户向上滚动（scrollTop 变小）才触发加载，避免自动滚到底部时误触发 */
let lastScrollTop = 0

const suggestions = [
  '你好，介绍一下你能做什么',
  '帮我把今天的待办排个优先级',
  '写一段简短的周报',
]

function scrollToBottom(): void {
  const el = scroller.value
  if (el) el.scrollTop = el.scrollHeight
}

/** 用户向上滑动到顶部附近时请求更早的历史（store 内还有并发/越界保护） */
function onScroll(): void {
  const el = scroller.value
  if (!el) return

  const current = el.scrollTop
  const movingUp = current < lastScrollTop
  lastScrollTop = current

  if (!movingUp || !props.hasMoreHistory || props.loadingHistory) return
  if (current <= LOAD_THRESHOLD) emit('loadHistory')
}

watch(
  () => {
    const first = props.messages[0]
    const last = props.messages[props.messages.length - 1]
    return [
      props.messages.length,
      first?.id ?? '',
      last?.id ?? '',
      last?.content.length ?? 0,
      last?.status ?? '',
    ] as const
  },
  async (next, prev) => {
    const el = scroller.value
    if (!el) return

    const [count, firstId, lastId] = next
    if (prev) {
      const [prevCount, prevFirstId, prevLastId] = prev
      // 顶部插入了更早消息：保持当前阅读位置，不跳到底部
      if (count > prevCount && lastId === prevLastId && firstId !== prevFirstId) {
        const prevHeight = el.scrollHeight
        const prevTop = el.scrollTop
        await nextTick()
        const behavior = el.style.scrollBehavior
        el.style.scrollBehavior = 'auto'
        el.scrollTop = el.scrollHeight - prevHeight + prevTop
        el.style.scrollBehavior = behavior
        lastScrollTop = el.scrollTop
        return
      }
    }

    await nextTick()
    scrollToBottom()
  },
)

onMounted(scrollToBottom)
</script>

<template>
  <div ref="scroller" class="messages" @scroll.passive="onScroll">
    <!-- 服务端历史分页：主会话向上滑动/点击加载更早消息 -->
    <div v-if="messages.length > 0" class="messages__history">
      <button
        v-if="hasMoreHistory"
        type="button"
        class="messages__load"
        :disabled="loadingHistory"
        @click="emit('loadHistory')"
      >
        {{ loadingHistory ? '正在加载更早消息…' : '向上滑动或点击加载更早消息' }}
      </button>
      <p v-else class="messages__end">没有更多消息了</p>
    </div>

    <!-- 空会话：问候语 + 建议问题 -->
    <div v-if="messages.length === 0" class="welcome">
      <div class="welcome__avatar" aria-hidden="true">◆</div>
      <h2 class="welcome__title">{{ greeting }}，{{ username }}</h2>
      <p class="welcome__desc">
        我是 Agent Workbench 的主智能体，可以回答问题、梳理思路，
        也可以调度项目经理并行推进多个任务。有什么想聊的，直接告诉我。
      </p>

      <div class="welcome__chips">
        <button
          v-for="item in suggestions"
          :key="item"
          type="button"
          class="chip"
          @click="emit('pick', item)"
        >
          {{ item }}
        </button>
      </div>

      <p class="welcome__hint">
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 17v5" />
          <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
        </svg>
        {{ pinned ? '主会话已置顶，随时回来继续聊' : '当前会话已按账号保存在本地，随时回来继续聊' }}
      </p>
    </div>

    <!-- 消息列表 -->
    <div v-else class="messages__inner">
      <ChatMessageItem v-for="message in messages" :key="message.id" :message="message" />
    </div>
  </div>
</template>

<style scoped>
.messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 24px;
  scroll-behavior: smooth;
}

.messages__history {
  max-width: 820px;
  min-height: 26px;
  margin: 0 auto 14px;
  display: flex;
  justify-content: center;
  align-items: center;
}

.messages__load {
  padding: 6px 14px;
  border: 1px solid var(--c-border);
  border-radius: var(--r-pill);
  background: var(--c-surface);
  color: var(--c-text-muted);
  font-size: 12px;
  cursor: pointer;
  transition: border-color var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
}
.messages__load:hover:not(:disabled) {
  border-color: var(--c-brand);
  color: var(--c-brand);
  background: var(--c-brand-soft);
}
.messages__load:disabled {
  cursor: progress;
  opacity: .7;
}

.messages__end {
  font-size: 12px;
  color: var(--c-text-faint);
}

.messages__inner {
  max-width: 820px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.welcome {
  max-width: 620px;
  min-height: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 24px 0;
  text-align: center;
}

.welcome__avatar {
  width: 56px;
  height: 56px;
  border-radius: 18px;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, var(--c-brand), var(--c-accent));
  color: #fff;
  font-size: 24px;
  box-shadow: 0 10px 24px rgba(79, 70, 229, .25);
}

.welcome__title { font-size: 24px; font-weight: 700; letter-spacing: -.01em; }

.welcome__desc {
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--c-text-muted);
}

.welcome__chips {
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.chip {
  padding: 8px 14px;
  border: 1px solid var(--c-border);
  border-radius: var(--r-pill);
  background: var(--c-surface);
  color: var(--c-text);
  font-size: 12.5px;
  cursor: pointer;
  transition: border-color var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
}
.chip:hover { border-color: var(--c-brand); color: var(--c-brand); background: var(--c-brand-soft); }

.welcome__hint {
  margin-top: 6px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--c-text-faint);
}

@media (max-width: 860px) {
  .messages {
    padding: 16px 14px;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }

  .welcome {
    padding: 16px 4px;
    gap: 12px;
  }

  .welcome__title { font-size: 20px; }

  .welcome__desc { font-size: 13px; }

  .chip { padding: 8px 12px; }
}
</style>
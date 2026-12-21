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
}>()

const emit = defineEmits<{ pick: [text: string] }>()

const scroller = ref<HTMLElement | null>(null)

const suggestions = [
  '你好，介绍一下你能做什么',
  '帮我把今天的待办排个优先级',
  '写一段简短的周报',
]

function scrollToBottom(): void {
  const el = scroller.value
  if (el) el.scrollTop = el.scrollHeight
}

watch(
  () => {
    const last = props.messages[props.messages.length - 1]
    return [props.messages.length, last?.content.length ?? 0, last?.status ?? '']
  },
  async () => {
    await nextTick()
    scrollToBottom()
  },
)

onMounted(scrollToBottom)
</script>

<template>
  <div ref="scroller" class="messages">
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
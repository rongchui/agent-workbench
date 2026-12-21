<!--
  文件：src/components/chat/ChatMessageItem.vue
  分块：组件层 / 单条消息气泡
  职责：渲染用户与主智能体的消息；主智能体回答按轻量 Markdown 渲染，
        流式输出时显示光标/思考动画，错误或停止时保留已显示文字并给出说明。
-->
<script setup lang="ts">
import { computed } from 'vue'
import { renderMarkdown } from '@/utils/markdown'
import type { ChatMessage } from '@/types/chat'

const props = defineProps<{ message: ChatMessage }>()

const isUser = computed(() => props.message.role === 'user')

const timeText = computed(() => {
  const date = new Date(props.message.createdAt)
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
})

const streaming = computed(() => props.message.status === 'streaming')

/** 先转义再生成标签，内容来自模型也安全；用户气泡不走 Markdown */
const renderedHtml = computed(() => (isUser.value ? '' : renderMarkdown(props.message.content)))
</script>

<template>
  <article class="msg" :class="isUser ? 'msg--user' : 'msg--bot'">
    <div class="msg__avatar" :class="isUser ? 'msg__avatar--user' : 'msg__avatar--bot'" aria-hidden="true">
      {{ isUser ? '我' : '◆' }}
    </div>

    <div class="msg__body">
      <div class="msg__meta">
        <span class="msg__name">{{ isUser ? '我' : '主智能体' }}</span>
        <span class="msg__time">{{ timeText }}</span>
      </div>

      <div class="msg__bubble">
        <span v-if="streaming && !message.content" class="msg__thinking">
          正在思考
          <span class="msg__dots" aria-hidden="true"><i /><i /><i /></span>
        </span>

        <template v-else-if="isUser">
          <span class="msg__text">{{ message.content }}</span>
        </template>

        <template v-else>
          <div
            class="msg__text msg__text--rich"
            :class="{ 'is-streaming': streaming }"
            v-html="renderedHtml"
          />
        </template>
      </div>

      <p v-if="message.error" class="msg__error">
        <span class="msg__error-mark" aria-hidden="true">!</span>
        <span>
          {{ message.error }}<span v-if="message.errorCode" class="msg__error-code">{{ message.errorCode }}</span>
        </span>
      </p>
    </div>
  </article>
</template>

<style scoped>
.msg {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.msg--user { flex-direction: row-reverse; }

.msg__avatar {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  user-select: none;
}
.msg__avatar--bot { background: linear-gradient(135deg, var(--c-brand), var(--c-accent)); }
.msg__avatar--user { background: var(--c-text); }

.msg__body {
  max-width: min(78%, 660px);
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.msg--user .msg__body { align-items: flex-end; }

.msg__meta {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 0 2px;
  font-size: 11px;
  color: var(--c-text-faint);
}
.msg--user .msg__meta { flex-direction: row-reverse; }

.msg__name { font-weight: 600; color: var(--c-text-muted); }

.msg__bubble {
  padding: 10px 14px;
  border-radius: 4px 16px 16px 16px;
  border: 1px solid var(--c-border);
  background: var(--c-surface);
  box-shadow: 0 1px 2px rgba(17, 24, 39, .04);
  font-size: 14px;
  line-height: 1.65;
  color: var(--c-text);
}
.msg--user .msg__bubble {
  border-radius: 16px 4px 16px 16px;
  border-color: transparent;
  background: var(--c-brand);
  color: #fff;
  box-shadow: none;
}

.msg__text { white-space: pre-wrap; word-break: break-word; }

.msg__text--rich { white-space: normal; }

.msg__text--rich.is-streaming::after {
  content: '▍';
  margin-left: 2px;
  color: var(--c-brand);
  animation: caret-blink 1s steps(2, start) infinite;
}

.msg__bubble :deep(p) { margin: 0 0 .6em; }
.msg__bubble :deep(p:last-child) { margin-bottom: 0; }
.msg__bubble :deep(h3),
.msg__bubble :deep(h4),
.msg__bubble :deep(h5),
.msg__bubble :deep(h6) {
  margin: .2em 0 .5em;
  font-size: 1.02em;
  font-weight: 700;
}
.msg__bubble :deep(ul),
.msg__bubble :deep(ol) {
  margin: .3em 0 .6em;
  padding-left: 1.3em;
}
.msg__bubble :deep(li) { margin: .15em 0; }
.msg__bubble :deep(strong) { font-weight: 700; }
.msg__bubble :deep(code) {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--c-surface-2);
  font-family: var(--font-mono);
  font-size: .9em;
}
.msg__bubble :deep(pre) {
  margin: .5em 0;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--c-surface-2);
  overflow-x: auto;
}
.msg__bubble :deep(pre code) { padding: 0; background: transparent; }
.msg__bubble :deep(hr) {
  margin: .7em 0;
  border: 0;
  border-top: 1px solid var(--c-border);
}

.msg__thinking {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--c-text-muted);
}

.msg__dots { display: inline-flex; gap: 3px; }
.msg__dots i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--c-text-faint);
  animation: dot-bounce 1.2s infinite ease-in-out;
}
.msg__dots i:nth-child(2) { animation-delay: .15s; }
.msg__dots i:nth-child(3) { animation-delay: .3s; }

.msg__error {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--c-error);
}

.msg__error-mark {
  flex: none;
  width: 14px;
  height: 14px;
  margin-top: 1px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--c-error-soft);
  font-size: 10px;
  font-weight: 700;
}

.msg__error-code {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: var(--r-pill);
  background: var(--c-error-soft);
  font-family: var(--font-mono);
  font-size: 10.5px;
  vertical-align: 1px;
}

@media (max-width: 860px) {
  .msg { gap: 8px; }

  .msg__avatar {
    width: 32px;
    height: 32px;
    font-size: 12px;
  }

  .msg__body { max-width: 84%; }

  .msg__bubble {
    padding: 9px 12px;
    overflow-wrap: anywhere;
  }

  .msg__bubble :deep(code) { overflow-wrap: anywhere; }

  .msg__meta { font-size: 10.5px; }
}

@keyframes caret-blink { to { visibility: hidden; } }

@keyframes dot-bounce {
  0%, 80%, 100% { transform: translateY(0); opacity: .5; }
  40% { transform: translateY(-3px); opacity: 1; }
}
</style>
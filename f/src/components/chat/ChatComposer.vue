<!--
  文件：src/components/chat/ChatComposer.vue
  分块：组件层 / 消息输入框
  职责：自动增高的多行输入框；Enter 发送、Shift+Enter 换行；生成中可停止。
-->
<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'

const props = defineProps<{ sending: boolean }>()

const emit = defineEmits<{
  send: [text: string]
  stop: []
}>()

const MAX_HEIGHT = 160

const text = ref('')
const textarea = ref<HTMLTextAreaElement | null>(null)

function resize(): void {
  const el = textarea.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`
}

watch(text, () => {
  void nextTick(resize)
})

function submit(): void {
  const value = text.value.trim()
  if (!value || props.sending) return
  emit('send', value)
  text.value = ''
  void nextTick(resize)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    submit()
  }
}
</script>

<template>
  <div class="composer-wrap">
    <form class="composer" @submit.prevent="submit">
      <textarea
        ref="textarea"
        v-model="text"
        class="composer__input"
        rows="1"
        placeholder="给主智能体发送消息…"
        aria-label="消息内容"
        enterkeyhint="send"
        @keydown="onKeydown"
      />

      <div class="composer__actions">
        <button v-if="sending" type="button" class="composer__stop" @click="emit('stop')">
          <span class="composer__stop-square" aria-hidden="true" />
          停止
        </button>

        <button
          type="submit"
          class="composer__send"
          :disabled="sending || !text.trim()"
          aria-label="发送消息"
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
          发送
        </button>
      </div>
    </form>

    <p class="composer__hint composer__hint--desktop">Enter 发送 · Shift + Enter 换行 · 回答由 AI 生成，请仔细甄别</p>
    <p class="composer__hint composer__hint--mobile">回答由 AI 生成，请仔细甄别</p>
  </div>
</template>

<style scoped>
.composer-wrap {
  max-width: 820px;
  margin: 0 auto;
}

.composer {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 10px 10px 10px 14px;
  border: 1px solid var(--c-border-strong);
  border-radius: 16px;
  background: var(--c-surface);
  box-shadow: 0 4px 16px rgba(17, 24, 39, .06);
  transition: border-color var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease);
}
.composer:focus-within {
  border-color: var(--c-brand);
  box-shadow: 0 0 0 3px rgba(79, 70, 229, .12);
}

.composer__input {
  flex: 1;
  min-width: 0;
  min-height: 24px;
  max-height: 160px;
  padding: 8px 0;
  border: 0;
  outline: none;
  background: transparent;
  resize: none;
  font: inherit;
  font-size: 14.5px;
  line-height: 1.6;
  color: var(--c-text);
}
.composer__input::placeholder { color: var(--c-text-faint); }

.composer__actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.composer__send {
  height: 36px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  border-radius: 10px;
  background: var(--c-brand);
  color: #fff;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--dur-fast) var(--ease);
}
.composer__send:hover:not(:disabled) { background: var(--c-brand-strong); }
.composer__send:disabled { opacity: .45; cursor: not-allowed; }

.composer__stop {
  height: 36px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 1px solid rgba(220, 38, 38, .2);
  border-radius: 10px;
  background: var(--c-error-soft);
  color: var(--c-error);
  font-size: 13px;
  cursor: pointer;
}

.composer__stop-square {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: currentColor;
}

.composer__hint {
  margin-top: 8px;
  text-align: center;
  font-size: 11.5px;
  color: var(--c-text-faint);
}

/* 手机端只显示简短提示，桌面端保持原提示与渲染不变 */
.composer__hint--mobile { display: none; }

@media (max-width: 860px) {
  .composer {
    gap: 8px;
    padding: 8px 8px 8px 12px;
    border-radius: 14px;
  }

  .composer__input {
    max-height: 120px;
    font-size: 16px;
  }

  .composer__send,
  .composer__stop {
    height: 40px;
  }

  .composer__send { padding: 0 12px; }

  .composer__hint { margin-top: 6px; }

  .composer__hint--desktop { display: none; }

  .composer__hint--mobile { display: block; }
}

/* iOS Safari 在输入框字号小于 16px 时会自动放大页面，触屏设备统一用 16px */
@media (hover: none) and (pointer: coarse) {
  .composer__input { font-size: 16px; }
}
</style>
<!--
  文件：src/components/common/FeedbackModal.vue
  分块：组件层 / 响应码弹窗
  职责：展示一次接口响应的状态码、文案、请求上下文与原始响应体。
  产品硬性要求：所有接口响应都通过它展示，不使用 alert / confirm / prompt 等浏览器原生弹窗。
  认证结果可设为「确定窗口」：dismissible=false、showDetails=false、confirmText="确定"，
  点击确定后执行调用方注入的 onConfirm。
-->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useFeedbackStore } from '@/stores/feedback'
import BaseButton from '@/components/ui/BaseButton.vue'

const store = useFeedbackStore()
const confirmRef = ref<InstanceType<typeof BaseButton> | null>(null)

const view = computed(() => store.view)
const meta = computed(() => store.meta)

const dismissible = computed(() => meta.value.dismissible !== false)
const showDetails = computed(() => meta.value.showDetails !== false)

const codeText = computed(() => {
  const status = view.value?.status ?? 0
  return status === 0 ? 'NO RESPONSE' : String(status)
})

const rawText = computed(() => {
  const detail = view.value?.detail
  if (detail === null || detail === undefined) return '（空响应体）'
  if (typeof detail === 'string') return detail
  try {
    return JSON.stringify(detail, null, 2)
  } catch {
    return String(detail)
  }
})

const metaText = computed(() => {
  const parts: string[] = []
  if (meta.value.method && meta.value.endpoint) {
    parts.push(`${meta.value.method} ${meta.value.endpoint}`)
  }
  if (typeof meta.value.elapsedMs === 'number') parts.push(`${meta.value.elapsedMs} ms`)
  if (view.value?.status === 0) parts.push('未收到 HTTP 响应')
  return parts.join('  ·  ')
})

/** 遮罩 / Esc / 右上角 × 关闭；结果确认窗口不允许这样关闭 */
function close(): void {
  if (!dismissible.value) return
  store.close()
}

/** 底部主按钮：先关闭，再执行调用方回调 */
function confirm(): void {
  const callback = meta.value.onConfirm
  store.close()
  callback?.()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') close()
}

let previousBodyOverflow = ''

function lockBodyScroll(locked: boolean): void {
  if (locked) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = previousBodyOverflow
  }
}

watch(
  () => store.visible,
  async (open) => {
    if (open) {
      lockBodyScroll(true)
      document.addEventListener('keydown', onKeydown)
      await nextTick()
      confirmRef.value?.$el?.focus?.()
    } else {
      lockBodyScroll(false)
      document.removeEventListener('keydown', onKeydown)
    }
  },
)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  lockBodyScroll(false)
})
</script>

<template>
  <div
    v-if="store.visible && view"
    class="modal"
    :data-level="view.level"
    role="dialog"
    aria-modal="true"
    aria-labelledby="feedback-title"
    @click.self="close"
  >
    <div class="modal__dialog">
      <header class="modal__header">
        <span class="modal__code">{{ codeText }}</span>
        <h3 id="feedback-title" class="modal__title">{{ view.title }}</h3>
        <button
          v-if="dismissible"
          type="button"
          class="modal__close"
          aria-label="关闭"
          @click="close"
        >×</button>
      </header>

      <div class="modal__body">
        <p class="modal__message">{{ view.message }}</p>

        <template v-if="showDetails">
          <p class="modal__meta">{{ metaText }}</p>
          <p class="modal__raw-label">原始响应体</p>
          <pre class="modal__raw">{{ rawText }}</pre>
        </template>
      </div>

      <footer class="modal__footer">
        <BaseButton ref="confirmRef" variant="ghost" size="sm" @click="confirm">
          {{ meta.confirmText || '知道了' }}
        </BaseButton>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.modal {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: var(--sp-4);
  background: rgba(17, 24, 39, .45);
  backdrop-filter: blur(2px);
  animation: modal-in var(--dur) var(--ease);
}

.modal__dialog {
  width: 100%;
  max-width: 460px;
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  background: var(--c-surface);
  border-radius: var(--r-md);
  box-shadow: var(--shadow-modal);
  overflow: hidden;
}

.modal__header {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-4) var(--sp-5);
  border-bottom: 1px solid var(--c-border);
  background: var(--c-info-soft);
}

.modal[data-level="success"] .modal__header { background: var(--c-success-soft); }
.modal[data-level="warning"] .modal__header { background: var(--c-warning-soft); }
.modal[data-level="error"] .modal__header { background: var(--c-error-soft); }

.modal__code {
  flex: none;
  min-width: 56px;
  padding: 2px var(--sp-2);
  border-radius: var(--r-pill);
  background: var(--c-info);
  color: #fff;
  font-family: var(--font-mono);
  font-size: 15px;
  font-weight: 700;
  text-align: center;
}

.modal[data-level="success"] .modal__code { background: var(--c-success); }
.modal[data-level="warning"] .modal__code { background: var(--c-warning); }
.modal[data-level="error"] .modal__code { background: var(--c-error); }

.modal__title { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; }

.modal__close {
  flex: none;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--c-text-muted);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}
.modal__close:hover { background: rgba(17, 24, 39, .06); color: var(--c-text); }

.modal__body {
  padding: var(--sp-4) var(--sp-5);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

.modal__message { font-size: 14px; color: var(--c-text); word-break: break-word; }

.modal__meta { font-size: 12px; color: var(--c-text-faint); font-family: var(--font-mono); }

.modal__raw-label { font-size: 12px; font-weight: 600; color: var(--c-text-muted); }

.modal__raw {
  margin: 0;
  padding: var(--sp-3);
  border: 1px solid var(--c-border);
  border-radius: var(--r-sm);
  background: var(--c-surface-2);
  font-family: var(--font-mono);
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 220px;
  overflow: auto;
}

.modal__footer {
  display: flex;
  justify-content: flex-end;
  padding: var(--sp-3) var(--sp-5) var(--sp-4);
  border-top: 1px solid var(--c-border);
}

/* 仅手机窄屏调整弹窗尺寸与内边距，桌面端保持原样 */
@media (max-width: 600px) {
  .modal { padding: 12px; }

  .modal__dialog {
    max-width: 100%;
    max-height: calc(100vh - 24px);
    max-height: calc(100dvh - 24px);
  }

  .modal__header { padding: 14px 16px; }

  .modal__body { padding: 14px 16px; }

  .modal__footer { padding: 10px 16px 14px; }

  .modal__code { min-width: 52px; font-size: 14px; }

  .modal__raw {
    max-height: 180px;
    font-size: 12px;
  }
}

@keyframes modal-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
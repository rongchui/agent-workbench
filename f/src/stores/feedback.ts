/**
 * 文件：src/stores/feedback.ts
 * 分块：状态层 / 反馈中枢
 *
 * 为什么用 store 而不是直接调用组件：
 *   任何地方（页面、拦截器、路由守卫）都能触发弹窗，但页面模板只需要挂一个 <FeedbackModal />。
 *   弹窗实例全局唯一，避免多个弹窗叠加。
 */
import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { FeedbackMeta, FeedbackView } from '@/types/feedback'

export const useFeedbackStore = defineStore('feedback', () => {
  const visible = ref(false)
  const view = ref<FeedbackView | null>(null)
  const meta = ref<FeedbackMeta>({})

  /** 展示一次响应结果 */
  function show(next: FeedbackView, nextMeta: FeedbackMeta = {}) {
    view.value = next
    meta.value = nextMeta
    visible.value = true
  }

  function close() {
    visible.value = false
  }

  return { visible, view, meta, show, close }
})
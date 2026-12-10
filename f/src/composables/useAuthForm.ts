/**
 * 文件：src/composables/useAuthForm.ts
 * 分块：组合式函数 / 认证表单逻辑
 *
 * 把「注册」与「登录」共用的流程抽出来：
 *   取值 -> 预校验 -> 发请求 -> 归纳响应 -> 弹窗 -> 成功回调
 * 两个表单只有 submit 函数与成功后的副作用不同。
 */
import { reactive, ref } from 'vue'
import { useFeedbackStore } from '@/stores/feedback'
import { describeResponse } from '@/utils/status-map'
import { validateForm } from '@/utils/validate'
import type { ApiResult } from '@/types/api'
import type { LoginPayload } from '@/types/auth'

export function useAuthForm(
  submitFn: (payload: LoginPayload) => Promise<ApiResult>,
  endpoint: string,
  onSuccess?: (payload: LoginPayload, result: ApiResult) => void,
) {
  const feedback = useFeedbackStore()

  const form = reactive<LoginPayload>({ username: '', password: '' })
  const errors = reactive<Record<keyof LoginPayload, string>>({ username: '', password: '' })
  const submitting = ref(false)
  const showPassword = ref(false)

  function resetErrors() {
    errors.username = ''
    errors.password = ''
  }

  async function submit() {
    if (submitting.value) return

    const payload: LoginPayload = {
      username: form.username.trim(),
      password: form.password,
    }

    const check = validateForm(payload)
    resetErrors()
    Object.assign(errors, check.errors)
    if (!check.valid) {
      // 预校验失败不发请求，聚焦第一个错误字段
      const el = document.getElementById(`${endpoint.replace('/', '')}-${check.firstInvalid}`)
      el?.focus()
      return { valid: false }
    }

    submitting.value = true
    try {
      const result = await submitFn(payload)
      const view = describeResponse(result.status, result.data, result.networkCode)
      feedback.show(view, { method: 'POST', endpoint, elapsedMs: result.elapsedMs })

      if (view.ok && onSuccess) onSuccess(payload, result)
      return { valid: true, ok: view.ok }
    } finally {
      submitting.value = false
    }
  }

  return { form, errors, submitting, showPassword, submit }
}
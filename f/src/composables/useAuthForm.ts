/**
 * 文件：src/composables/useAuthForm.ts
 * 分块：组合式函数 / 认证表单逻辑
 *
 * 把「注册」与「登录」共用的流程抽出来：
 *   取值 -> 预校验 -> 发请求 -> 归纳响应 -> 独立「确定」窗口 -> 用户点确定后执行成功/失败回调
 * 登录成功与否、注册成功与否都通过自建弹窗展示，不使用浏览器原生 alert/confirm。
 */
import { reactive, ref } from 'vue'
import { useFeedbackStore } from '@/stores/feedback'
import { describeResponse } from '@/utils/status-map'
import { validateForm } from '@/utils/validate'
import type { ApiResult } from '@/types/api'
import type { LoginPayload } from '@/types/auth'

export interface AuthFormOptions {
  submitFn: (payload: LoginPayload) => Promise<ApiResult>
  endpoint: string
  /** 结果窗口标题前缀：登录 -> 登录成功 / 登录失败 */
  actionLabel: string
  onSuccess?: (payload: LoginPayload, result: ApiResult) => void
  onFailure?: (payload: LoginPayload, result: ApiResult) => void
}

export function useAuthForm(options: AuthFormOptions) {
  const { submitFn, endpoint, actionLabel, onSuccess, onFailure } = options
  const feedback = useFeedbackStore()

  const form = reactive<LoginPayload>({ username: '', password: '' })
  const errors = reactive<Record<keyof LoginPayload, string>>({ username: '', password: '' })
  const submitting = ref(false)
  const showPassword = ref(false)

  function resetErrors(): void {
    errors.username = ''
    errors.password = ''
  }

  async function submit() {
    if (submitting.value) return null

    const payload: LoginPayload = {
      username: form.username.trim(),
      password: form.password,
    }

    const check = validateForm(payload)
    resetErrors()
    Object.assign(errors, check.errors)
    if (!check.valid) {
      // 预校验失败不发请求，聚焦第一个错误字段，错误直接显示在字段下方
      const el = document.getElementById(`${endpoint.replace('/', '')}-${check.firstInvalid}`)
      el?.focus()
      return { valid: false }
    }

    submitting.value = true
    try {
      const result = await submitFn(payload)
      const view = describeResponse(result.status, result.data, result.networkCode)
      const ok = view.ok

      feedback.show(
        { ...view, title: ok ? `${actionLabel}成功` : `${actionLabel}失败` },
        {
          method: 'POST',
          endpoint,
          elapsedMs: result.elapsedMs,
          confirmText: '确定',
          dismissible: false,
          showDetails: false,
          onConfirm: () => {
            if (ok) onSuccess?.(payload, result)
            else onFailure?.(payload, result)
          },
        },
      )

      return { valid: true, ok }
    } finally {
      submitting.value = false
    }
  }

  return { form, errors, submitting, showPassword, submit }
}
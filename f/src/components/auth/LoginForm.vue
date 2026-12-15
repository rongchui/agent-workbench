<!--
  文件：src/components/auth/LoginForm.vue
  分块：组件层 / 登录表单
-->
<script setup lang="ts">
import { watch } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseField from '@/components/ui/BaseField.vue'
import { useAuthForm } from '@/composables/useAuthForm'
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { login } from '@/api/auth'
import type { LoginPayload, LoginResponse } from '@/types/auth'
import type { ApiResult } from '@/types/api'

const props = withDefaults(defineProps<{ initialUsername?: string }>(), {
  initialUsername: '',
})

const emit = defineEmits<{ success: [username: string] }>()
const auth = useAuthStore()
const chat = useChatStore()

const { form, errors, submitting, showPassword, submit } = useAuthForm({
  submitFn: login,
  endpoint: '/login',
  actionLabel: '登录',
  onSuccess: (payload: LoginPayload, result: ApiResult) => {
    // 只有用户在「登录成功」窗口点击确定后才保存凭证并跳转
    auth.setSession(payload.username, result.data)

    // /login 的成功响应包含该用户的全部会话历史（history 按 id 升序）
    const data = result.data as Partial<LoginResponse> | null
    chat.applyServerHistory(payload.username, data?.history)

    emit('success', payload.username)
  },
})

// 注册成功后自动带入用户名，避免重复输入
watch(
  () => props.initialUsername,
  (value) => {
    if (value) {
      form.username = value
      form.password = ''
      errors.username = ''
    }
  },
  { immediate: true },
)
</script>

<template>
  <form class="auth-form" novalidate @submit.prevent="submit">
    <BaseField
      id="login-username"
      v-model="form.username"
      label="用户名"
      placeholder="3~20 个字符"
      autocomplete="username"
      :maxlength="20"
      :error="errors.username"
    />

    <BaseField
      id="login-password"
      v-model="form.password"
      label="密码"
      :type="showPassword ? 'text' : 'password'"
      placeholder="至少 6 位字符"
      autocomplete="current-password"
      :error="errors.password"
      :action-text="showPassword ? '隐藏' : '显示'"
      @action="showPassword = !showPassword"
    />

    <BaseButton type="submit" block :loading="submitting">登录</BaseButton>
    <p class="auth-form__footnote">登录结果将通过独立确认窗口展示</p>
  </form>
</template>

<style scoped>
.auth-form { display: flex; flex-direction: column; gap: var(--sp-3); }

.auth-form__footnote {
  font-size: 12px;
  color: var(--c-text-faint);
  text-align: center;
}
</style>
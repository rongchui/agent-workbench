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
import { login } from '@/api/auth'
import type { LoginPayload } from '@/types/auth'
import type { ApiResult } from '@/types/api'

const props = withDefaults(defineProps<{ initialUsername?: string }>(), {
  initialUsername: '',
})

const emit = defineEmits<{ success: [username: string] }>()
const auth = useAuthStore()

const { form, errors, submitting, showPassword, submit } = useAuthForm(
  login,
  '/login',
  (payload: LoginPayload, result: ApiResult) => {
    auth.setSession(payload.username, result.data)
    emit('success', payload.username)
  },
)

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
    <p class="auth-form__footnote">登录结果与响应码将以弹窗形式展示</p>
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
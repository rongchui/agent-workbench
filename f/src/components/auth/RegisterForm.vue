<!--
  文件：src/components/auth/RegisterForm.vue
  分块：组件层 / 注册表单
-->
<script setup lang="ts">
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseField from '@/components/ui/BaseField.vue'
import { useAuthForm } from '@/composables/useAuthForm'
import { register } from '@/api/auth'
import type { LoginPayload } from '@/types/auth'

const emit = defineEmits<{ success: [username: string] }>()

const { form, errors, submitting, showPassword, submit } = useAuthForm({
  submitFn: register,
  endpoint: '/register',
  actionLabel: '注册',
  onSuccess: (payload: LoginPayload) => {
    // 注册成功后清空密码，方便直接切到登录
    form.password = ''
    emit('success', payload.username)
  },
})
</script>

<template>
  <form class="auth-form" novalidate @submit.prevent="submit">
    <BaseField
      id="register-username"
      v-model="form.username"
      label="用户名"
      placeholder="3~20 个字符，不含空格"
      autocomplete="username"
      :maxlength="20"
      hint="注册成功后用户名不可修改"
      :error="errors.username"
    />

    <BaseField
      id="register-password"
      v-model="form.password"
      label="密码"
      :type="showPassword ? 'text' : 'password'"
      placeholder="至少 6 位字符"
      autocomplete="new-password"
      :error="errors.password"
      :action-text="showPassword ? '隐藏' : '显示'"
      @action="showPassword = !showPassword"
    />

    <BaseButton type="submit" block :loading="submitting">创建账号</BaseButton>
    <p class="auth-form__footnote">注册结果将通过独立确认窗口展示</p>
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
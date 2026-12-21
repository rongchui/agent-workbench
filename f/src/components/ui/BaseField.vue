<!--
  文件：src/components/ui/BaseField.vue
  分块：组件层 / 表单字段
  职责：标签 + 输入框 + 可选右侧动作（如密码显隐）+ 提示 + 错误文案。
  校验规则不在这里，由调用方传入 error。
-->
<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    id: string
    label: string
    modelValue: string
    type?: 'text' | 'password'
    placeholder?: string
    autocomplete?: string
    maxlength?: number
    error?: string
    hint?: string
    actionText?: string
  }>(),
  {
    type: 'text',
    placeholder: '',
    autocomplete: 'off',
    error: '',
    hint: '',
    actionText: '',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  action: []
}>()

const hasError = computed(() => Boolean(props.error))

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}
</script>

<template>
  <div class="field" :class="{ 'is-invalid': hasError }">
    <label class="field__label" :for="id">{{ label }}</label>

    <div class="field__control">
      <input
        :id="id"
        class="field__input"
        :type="type"
        :value="modelValue"
        :placeholder="placeholder"
        :autocomplete="autocomplete"
        :maxlength="maxlength"
        :aria-invalid="hasError"
        @input="onInput"
      />
      <button
        v-if="actionText"
        type="button"
        class="field__action"
        @click="emit('action')"
      >
        {{ actionText }}
      </button>
    </div>

    <p v-if="hint" class="field__hint">{{ hint }}</p>
    <p class="field__error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.field { display: flex; flex-direction: column; gap: var(--sp-1); }

.field__label { font-size: 13px; font-weight: 600; color: var(--c-text); }

.field__control { position: relative; display: flex; }

.field__input {
  width: 100%;
  height: 44px;
  padding: 0 var(--sp-3);
  border: 1px solid var(--c-border-strong);
  border-radius: var(--r-sm);
  background: var(--c-surface);
  transition: border-color var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease);
}

.field__input::placeholder { color: var(--c-text-faint); }

.field__input:focus {
  outline: none;
  border-color: var(--c-brand);
  box-shadow: 0 0 0 3px rgba(79, 70, 229, .15);
}

.field__action {
  position: absolute;
  top: 50%;
  right: var(--sp-1);
  transform: translateY(-50%);
  height: 32px;
  padding: 0 var(--sp-2);
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--c-text-muted);
  font-size: 13px;
  cursor: pointer;
}
.field__action:hover { background: var(--c-surface-2); color: var(--c-text); }

.is-invalid .field__input {
  border-color: var(--c-error);
  box-shadow: 0 0 0 3px rgba(220, 38, 38, .12);
}

.field__hint { font-size: 12px; color: var(--c-text-faint); }

.field__error {
  min-height: 18px;
  font-size: 12px;
  line-height: 18px;
  color: var(--c-error);
}

/* iOS Safari 输入框字号小于 16px 会触发自动放大；桌面端保持原 15px */
@media (max-width: 860px), (hover: none) and (pointer: coarse) {
  .field__input { font-size: 16px; }
}
</style>
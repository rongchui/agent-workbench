<!--
  文件：src/views/NotFoundView.vue
  分块：视图层 / 404
-->
<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/ui/BaseButton.vue'

const router = useRouter()
</script>

<template>
  <main class="not-found">
    <p class="not-found__code">404</p>
    <h1 class="not-found__title">页面不存在</h1>
    <p class="not-found__desc">你访问的地址没有对应的页面，可能已被移动或删除。</p>
    <BaseButton @click="router.push('/auth')">返回登录页</BaseButton>
  </main>
</template>

<style scoped>
.not-found {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-3);
  padding: var(--sp-6);
  text-align: center;
}

.not-found__code {
  font-size: 64px;
  font-weight: 700;
  line-height: 1;
  color: var(--c-brand);
  opacity: .2;
}

.not-found__title { font-size: 20px; font-weight: 700; }

.not-found__desc { font-size: 14px; color: var(--c-text-muted); margin-bottom: var(--sp-2); }
</style>
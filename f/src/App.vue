<!--
  文件：src/App.vue
  分块：根组件
  职责：只放全局常驻组件（弹窗），页面由 <RouterView /> 承载。
-->
<script setup lang="ts">
import FeedbackModal from '@/components/common/FeedbackModal.vue'
</script>

<template>
  <RouterView />
  <FeedbackModal />
</template>
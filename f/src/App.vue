<!--
  文件：src/App.vue
  分块：根组件
  职责：只放全局常驻组件（弹窗），页面由 <RouterView /> 承载。
-->
<script setup lang="ts">
import FeedbackModal from '@/components/common/FeedbackModal.vue'
import { useAppViewport } from '@/composables/useAppViewport'

// 仅窄屏设备启用可视视口高度，避免手机软键盘/地址栏遮挡输入框；桌面不生效
useAppViewport()
</script>

<template>
  <RouterView />
  <FeedbackModal />
</template>
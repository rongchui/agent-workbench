/**
 * 文件：src/main.ts
 * 分块：应用入口
 * 职责：创建应用、装配 Pinia 与路由、注入 token 钩子、挂载。
 */
import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from '@/App.vue'
import router from '@/router'
import { useAuthStore } from '@/stores/auth'
import { setTokenProvider } from '@/utils/http'
import '@/styles/index.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

// 在 Pinia 就绪后注册 token 读取钩子，避免工具层直接依赖 store
const auth = useAuthStore(pinia)
setTokenProvider(() => auth.token || null)

app.mount('#app')
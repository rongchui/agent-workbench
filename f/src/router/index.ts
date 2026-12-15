/**
 * 文件：src/router/index.ts
 * 分块：路由层
 *
 * 用 createWebHistory，配合 VITE_PUBLIC_BASE，挂在根路径或子路径都能工作。
 * 守卫约定：
 *  - meta.requiresAuth 的页面必须持有 token；
 *  - 已登录访问 /auth 时回到聊天主界面；
 *  - token 失效（401）由页面或守卫清理后回到 /auth。
 */
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { env } from '@/utils/env'
import { useAuthStore } from '@/stores/auth'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: () => (useAuthStore().token ? '/chat' : '/auth'),
  },
  {
    path: '/auth',
    name: 'auth',
    component: () => import('@/views/AuthView.vue'),
    meta: { title: '登录' },
  },
  {
    path: '/chat',
    name: 'chat',
    component: () => import('@/views/ChatView.vue'),
    meta: { title: '对话', requiresAuth: true },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { title: '页面不存在' },
  },
]

const router = createRouter({
  history: createWebHistory(env.publicBase),
  routes,
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  if (to.meta.requiresAuth) {
    if (!auth.token) {
      return { name: 'auth', query: { redirect: to.fullPath } }
    }
    if (!auth.user) {
      const result = await auth.fetchMe()
      if (result.status === 401) {
        return { name: 'auth', query: { redirect: to.fullPath } }
      }
    }
    return true
  }

  if (to.name === 'auth' && auth.isLoggedIn) {
    return { name: 'chat' }
  }

  return true
})

router.afterEach((to) => {
  const title = (to.meta.title as string | undefined) || 'Agent Workbench'
  document.title = `${title} · Agent Workbench`
})

export default router
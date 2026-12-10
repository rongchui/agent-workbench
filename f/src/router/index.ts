/**
 * 文件：src/router/index.ts
 * 分块：路由层
 *
 * 用 createWebHistory，配合 VITE_PUBLIC_BASE，挂在根路径或子路径都能工作。
 * 新增页面时在此登记，并考虑是否需要登录守卫（meta.requiresAuth）。
 */
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { env } from '@/utils/env'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/auth',
  },
  {
    path: '/auth',
    name: 'auth',
    component: () => import('@/views/AuthView.vue'),
    meta: { title: '登录' },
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

router.afterEach((to) => {
  const title = (to.meta.title as string | undefined) || 'Agent Workbench'
  document.title = `${title} · Agent Workbench`
})

export default router
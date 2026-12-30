import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

/**
 * 文件：vite.config.ts
 * 分块：构建配置
 *
 * 接口代理策略：
 *   后端接口挂在站点根路径（/login、/me、/main_chat 等），没有 /api 前缀。
 *   开发期把已知接口路径转发到 VITE_API_PROXY，其余交给前端路由。
 *   新增后端接口时，把路径加到 API_ROUTES 里。
 */
const API_ROUTES = ['/login', '/register', '/me', '/logout', '/logout-all', '/main_chat', '/load', '/home']

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  const proxy = env.VITE_API_PROXY
    ? Object.fromEntries(
        API_ROUTES.map((route) => [
          route,
          { target: env.VITE_API_PROXY, changeOrigin: true },
        ]),
      )
    : undefined

  return {
    plugins: [vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    base: env.VITE_PUBLIC_BASE || '/',
    server: {
      port: 5173,
      proxy,
    },
    build: {
      outDir: 'dist',
      sourcemap: mode !== 'production',
    },
  }
})

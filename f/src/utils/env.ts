/**
 * 文件：src/utils/env.ts
 * 分块：工具层 / 环境配置
 * 职责：集中读取 import.meta.env，业务代码不直接访问环境变量。
 */
export const env = {
  /** 接口根地址。留空表示与页面同源（推荐，由 FastAPI 托管） */
  apiBase: import.meta.env.VITE_API_BASE || '',

  /**
   * 聊天服务根地址。留空 = 与接口根地址相同（当前后端 /main_chat 也在 8000）。
   * 若聊天服务独立部署到新端口，设置 VITE_CHAT_API_BASE 即可，代码无需改动。
   */
  chatBase: import.meta.env.VITE_CHAT_API_BASE || import.meta.env.VITE_API_BASE || '',

  /** 部署子路径 */
  publicBase: import.meta.env.VITE_PUBLIC_BASE || '/',

  /** 是否开发模式 */
  isDev: import.meta.env.DEV,

  /** 单次请求超时（毫秒） */
  requestTimeout: 15000,
} as const
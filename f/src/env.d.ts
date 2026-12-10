/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 接口根地址，留空表示同源 */
  readonly VITE_API_BASE: string
  /** 部署子路径 */
  readonly VITE_PUBLIC_BASE: string
  /** 开发期代理目标 */
  readonly VITE_API_PROXY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
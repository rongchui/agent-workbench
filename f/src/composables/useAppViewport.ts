/**
 * 文件：src/composables/useAppViewport.ts
 * 分块：组合式函数 / 移动端可视视口高度
 *
 * 手机浏览器中 100dvh 不一定等于“软键盘弹起后真正可见的高度”：
 *   - 软键盘弹起时布局视口不变，输入框容易被键盘遮住；
 *   - 地址栏收起/展开也会改变可视高度。
 * 这里只在窄屏（<= MOBILE_BREAKPOINT）时，把 visualViewport.height 写入根元素
 * 的 --app-height，ChatView 在移动端媒体查询中用 var(--app-height) 作为容器高度。
 *
 * 桌面宽屏不会写入该变量，现有 100dvh/100vh 规则保持不变，PC 渲染不受影响。
 */
import { onBeforeUnmount, onMounted } from 'vue'

/** 与 ChatView / ChatSidebar 的移动端媒体查询断点保持一致 */
export const MOBILE_BREAKPOINT = 860

export function useAppViewport(): void {
  let media: MediaQueryList | null = null
  let frame = 0

  function apply(): void {
    const root = document.documentElement
    const viewport = window.visualViewport

    if (!media?.matches || !viewport) {
      root.style.removeProperty('--app-height')
      return
    }

    root.style.setProperty('--app-height', `${Math.round(viewport.height)}px`)
  }

  function schedule(): void {
    if (frame) return
    frame = window.requestAnimationFrame(() => {
      frame = 0
      apply()
    })
  }

  onMounted(() => {
    media = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`)
    media.addEventListener('change', schedule)
    window.visualViewport?.addEventListener('resize', schedule)
    window.visualViewport?.addEventListener('scroll', schedule)
    window.addEventListener('orientationchange', schedule)
    apply()
  })

  onBeforeUnmount(() => {
    if (frame) window.cancelAnimationFrame(frame)
    media?.removeEventListener('change', schedule)
    window.visualViewport?.removeEventListener('resize', schedule)
    window.visualViewport?.removeEventListener('scroll', schedule)
    window.removeEventListener('orientationchange', schedule)
  })
}
<!--
  文件：src/views/ChatView.vue
  分块：视图层 / 登录后的主界面
  职责：仿传统聊天界面的布局；左侧会话列表（置顶主会话 + 用户信息/问候语），
        右侧消息流与输入框。聊天内容经 /main_chat 的 SSE 流式渲染。
-->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ChatSidebar from '@/components/chat/ChatSidebar.vue'
import ChatMessageList from '@/components/chat/ChatMessageList.vue'
import ChatComposer from '@/components/chat/ChatComposer.vue'
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chat'
import { useFeedbackStore } from '@/stores/feedback'
import { describeResponse } from '@/utils/status-map'
import { greetingFor } from '@/utils/greeting'

const router = useRouter()
const auth = useAuthStore()
const chat = useChatStore()
const feedback = useFeedbackStore()

const sidebarOpen = ref(false)
const loggingOut = ref(false)

const greeting = computed(() => greetingFor())
const username = computed(() => auth.user?.username || '')
const sessions = computed(() => chat.orderedSessions)
const activeSession = computed(() => chat.activeSession)
const initial = computed(() => (username.value || '?').slice(0, 1).toUpperCase())

/** 用 /me 校验登录态并补全用户信息；401 时清理会话并回登录页 */
async function ensureProfile(): Promise<void> {
  if (!auth.token) return

  const result = await auth.fetchMe()

  if (result.status === 401) {
    feedback.show(describeResponse(401, result.data, result.networkCode), {
      method: 'GET',
      endpoint: '/me',
      elapsedMs: result.elapsedMs,
    })
    auth.clearSession()
    await router.replace({ name: 'auth' })
    return
  }

  if (!result.ok) {
    feedback.show(describeResponse(result.status, result.data, result.networkCode), {
      method: 'GET',
      endpoint: '/me',
      elapsedMs: result.elapsedMs,
    })
  }
}

onMounted(async () => {
  if (!auth.token) {
    await router.replace({ name: 'auth' })
    return
  }

  if (auth.user?.username) chat.hydrate(auth.user.username)
  await ensureProfile()
  if (auth.user?.username) chat.hydrate(auth.user.username)
})

// 401 或退出登录后会话被清理，统一回到登录页
watch(
  () => auth.isLoggedIn,
  (loggedIn) => {
    if (!loggedIn) {
      chat.reset()
      void router.replace({ name: 'auth' })
    }
  },
)

function onSelectSession(id: string): void {
  chat.selectSession(id)
  sidebarOpen.value = false
}

function onCreateSession(): void {
  chat.createSession()
  sidebarOpen.value = false
}

async function onLogout(): Promise<void> {
  if (loggingOut.value) return
  loggingOut.value = true
  try {
    const result = await auth.logout()
    const view = describeResponse(result.status, result.data, result.networkCode)
    feedback.show(
      { ...view, title: result.ok ? '退出登录成功' : '退出登录失败' },
      {
        method: 'POST',
        endpoint: '/logout',
        elapsedMs: result.elapsedMs,
        confirmText: '确定',
        dismissible: false,
        showDetails: false,
      },
    )
    if (result.ok || result.status === 401) {
      chat.reset()
      await router.replace({ name: 'auth' })
    }
  } finally {
    loggingOut.value = false
  }
}

function onSend(text: string): void {
  if (!chat.sending) void chat.send(text)
}

function onPick(text: string): void {
  if (!chat.sending) void chat.send(text)
}

/** 消息列表滚动到顶部/点击按钮时加载更早的服务端历史 */
function onLoadHistory(): void {
  if (!chat.loadingHistory) void chat.loadOlderHistory()
}
</script>

<template>
  <main class="chat-view">
    <div v-if="sidebarOpen" class="chat-view__backdrop" @click="sidebarOpen = false" />

    <ChatSidebar
      :username="username"
      :greeting="greeting"
      :sessions="sessions"
      :active-id="chat.activeId"
      :logging-out="loggingOut"
      :open="sidebarOpen"
      @select="onSelectSession"
      @create="onCreateSession"
      @logout="onLogout"
      @close="sidebarOpen = false"
    />

    <section class="chat-main">
      <header class="chat-header">
        <button
          type="button"
          class="chat-header__menu"
          aria-label="打开会话列表"
          @click="sidebarOpen = true"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>

        <div class="chat-header__title-wrap">
          <h1 class="chat-header__title">{{ activeSession.title }}</h1>
          <span v-if="activeSession.pinned" class="chat-header__pin">
            <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 17v5" />
              <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
            </svg>
            置顶主会话
          </span>
        </div>

        <div class="chat-header__user">
          <span class="chat-header__avatar" aria-hidden="true">{{ initial }}</span>
          <span class="chat-header__greeting">{{ greeting }}，{{ username }}</span>
          <button
            type="button"
            class="chat-header__logout"
            :disabled="loggingOut"
            aria-label="退出登录"
            title="退出登录"
            @click="onLogout"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span class="chat-header__logout-text">{{ loggingOut ? '退出中…' : '退出登录' }}</span>
          </button>
        </div>
      </header>

      <ChatMessageList
        :key="chat.activeId"
        :messages="activeSession.messages"
        :username="username"
        :greeting="greeting"
        :pinned="activeSession.pinned"
        :has-more-history="chat.hasMoreHistory"
        :loading-history="chat.loadingHistory"
        @pick="onPick"
        @load-history="onLoadHistory"
      />

      <footer class="chat-footer">
        <ChatComposer :sending="chat.sending" @send="onSend" @stop="chat.stop()" />
      </footer>
    </section>
  </main>
</template>

<style scoped>
.chat-view {
  position: relative;
  display: grid;
  grid-template-columns: 288px minmax(0, 1fr);
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--c-bg);
}

.chat-view__backdrop { display: none; }

.chat-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background:
    radial-gradient(1100px 500px at 85% -10%, rgba(79, 70, 229, .07), transparent 60%),
    var(--c-bg);
}

.chat-header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 24px;
  border-bottom: 1px solid var(--c-border);
  background: rgba(255, 255, 255, .82);
  backdrop-filter: blur(8px);
}

.chat-header__menu {
  display: none;
  flex: none;
  width: 36px;
  height: 36px;
  place-items: center;
  border: 1px solid var(--c-border);
  border-radius: 10px;
  background: var(--c-surface);
  color: var(--c-text);
  cursor: pointer;
}

.chat-header__title-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}

.chat-header__title {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chat-header__pin {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: var(--r-pill);
  background: var(--c-brand-soft);
  color: var(--c-brand);
  font-size: 11px;
  font-weight: 600;
}

.chat-header__user {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.chat-header__avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, var(--c-brand), var(--c-accent));
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}

.chat-header__greeting {
  font-size: 13px;
  color: var(--c-text-muted);
  white-space: nowrap;
}

.chat-header__logout {
  flex: none;
  height: 32px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid var(--c-border);
  border-radius: 9px;
  background: var(--c-surface);
  color: var(--c-text-muted);
  font-size: 12.5px;
  cursor: pointer;
  transition: color var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
}
.chat-header__logout:hover:not(:disabled) {
  color: var(--c-error);
  border-color: rgba(220, 38, 38, .3);
  background: var(--c-error-soft);
}
.chat-header__logout:disabled { cursor: progress; opacity: .6; }

.chat-footer {
  flex: none;
  padding: 12px 24px calc(12px + env(safe-area-inset-bottom));
  background: linear-gradient(to top, var(--c-bg) 70%, transparent);
}

@media (max-width: 860px) {
  /* --app-height 由 useAppViewport 仅在窄屏写入，跟随可视视口（含软键盘） */
  .chat-view {
    grid-template-columns: 1fr;
    height: var(--app-height, 100vh);
    height: var(--app-height, 100dvh);
  }

  .chat-header {
    padding: calc(12px + env(safe-area-inset-top)) calc(14px + env(safe-area-inset-right)) 12px calc(14px + env(safe-area-inset-left));
  }

  .chat-header__menu {
    display: grid;
    width: 40px;
    height: 40px;
  }

  .chat-header__greeting { display: none; }

  .chat-header__logout-text { display: none; }

  .chat-header__logout {
    width: 40px;
    height: 40px;
    padding: 0;
    justify-content: center;
    gap: 0;
  }

  .chat-footer {
    padding: 10px calc(12px + env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left));
  }

  .chat-view__backdrop {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 20;
    background: rgba(17, 24, 39, .42);
  }

  .chat-view :deep(.sidebar) {
    position: fixed;
    top: 0;
    left: 0;
    bottom: 0;
    z-index: 30;
    width: min(84vw, 300px);
    transform: translateX(-100%);
    transition: transform var(--dur) var(--ease);
    box-shadow: var(--shadow-modal);
  }

  .chat-view :deep(.sidebar.is-open) { transform: translateX(0); }
}
</style>
<!--
  文件：src/components/chat/ChatSidebar.vue
  分块：组件层 / 聊天侧边栏
  职责：品牌、问候语、会话列表（置顶主会话在最前）、当前用户信息与退出登录。
-->
<script setup lang="ts">
import { computed } from 'vue'
import type { ChatSession } from '@/types/chat'

const props = defineProps<{
  username: string
  greeting: string
  sessions: ChatSession[]
  activeId: string
  loggingOut: boolean
  open: boolean
}>()

const emit = defineEmits<{
  select: [id: string]
  create: []
  logout: []
  close: []
}>()

const initial = computed(() => (props.username || '?').slice(0, 1).toUpperCase())

function preview(session: ChatSession): string {
  const last = session.messages[session.messages.length - 1]
  if (!last) return session.pinned ? '与主智能体的置顶对话' : '还没有消息'
  // 摘要里去掉 Markdown 标记，只留可读文字
  const text = last.content.replace(/[#*`>_~]/g, '').replace(/\s+/g, ' ').trim()
  if (last.status === 'streaming' && !text) return '正在思考…'
  if (!text) return last.error || '没有内容'
  return text.length > 22 ? `${text.slice(0, 22)}…` : text
}
</script>

<template>
  <aside class="sidebar" :class="{ 'is-open': open }">
    <header class="sidebar__brand">
      <span class="brand-mark" aria-hidden="true">◆</span>
      <div class="brand-text">
        <p class="brand-name">Agent Workbench</p>
        <p class="brand-sub">你的智能体工作台</p>
      </div>
      <button type="button" class="sidebar__close" aria-label="关闭会话列表" @click="emit('close')">×</button>
    </header>

    <div class="sidebar__greeting">
      <p class="sidebar__greeting-title">{{ greeting }}，{{ username }}</p>
      <p class="sidebar__greeting-desc">欢迎回来，主智能体随时待命。</p>
    </div>

    <button type="button" class="sidebar__new" @click="emit('create')">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
      新建会话
    </button>

    <p class="sidebar__section">会话</p>

    <nav class="sessions" aria-label="会话列表">
      <button
        v-for="session in sessions"
        :key="session.id"
        type="button"
        class="session"
        :class="{ 'is-active': session.id === activeId }"
        :aria-current="session.id === activeId ? 'true' : undefined"
        @click="emit('select', session.id)"
      >
        <span class="session__icon" aria-hidden="true">
          <svg v-if="session.pinned" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 17v5" />
            <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
          </svg>
          <svg v-else viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </span>
        <span class="session__main">
          <span class="session__row">
            <span class="session__title">{{ session.title }}</span>
            <span v-if="session.pinned" class="session__pin">置顶</span>
          </span>
          <span class="session__preview">{{ preview(session) }}</span>
        </span>
      </button>
    </nav>

    <footer class="sidebar__user">
      <div class="user-card">
        <span class="user-card__avatar" aria-hidden="true">{{ initial }}</span>
        <div class="user-card__info">
          <p class="user-card__name">{{ username }}</p>
          <p class="user-card__status"><span class="user-card__dot" aria-hidden="true" />已登录</p>
        </div>
      </div>
      <button type="button" class="sidebar__logout" :disabled="loggingOut" @click="emit('logout')">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
        {{ loggingOut ? '退出中…' : '退出登录' }}
      </button>
    </footer>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 100%;
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--c-surface);
  border-right: 1px solid var(--c-border);
}

.sidebar__brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 18px 18px 14px;
}

.brand-mark {
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, var(--c-brand), var(--c-accent));
  color: #fff;
  font-size: 15px;
}

.brand-text { flex: 1; min-width: 0; }

.brand-name { font-size: 15px; font-weight: 700; letter-spacing: -.01em; white-space: nowrap; }

.brand-sub { margin-top: 1px; font-size: 11px; color: var(--c-text-faint); }

.sidebar__close {
  display: none;
  flex: none;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--c-text-muted);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.sidebar__greeting {
  margin: 0 16px 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--c-brand-soft), var(--c-surface));
  border: 1px solid rgba(79, 70, 229, .12);
}

.sidebar__greeting-title { font-size: 14px; font-weight: 700; color: var(--c-brand-strong); }

.sidebar__greeting-desc { margin-top: 3px; font-size: 11.5px; color: var(--c-text-muted); }

.sidebar__new {
  margin: 0 16px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--c-border-strong);
  border-radius: 10px;
  background: var(--c-surface);
  color: var(--c-brand);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease);
}
.sidebar__new:hover { background: var(--c-brand-soft); border-color: var(--c-brand); }

.sidebar__section {
  padding: 18px 20px 8px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: .08em;
  color: var(--c-text-faint);
}

.sessions {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.session {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--c-text);
  text-align: left;
  cursor: pointer;
  transition: background var(--dur-fast) var(--ease);
}
.session:hover { background: var(--c-surface-2); }

.session.is-active { background: var(--c-brand-soft); }

.session__icon {
  flex: none;
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 9px;
  background: var(--c-surface-2);
  color: var(--c-text-muted);
}
.session.is-active .session__icon { background: var(--c-brand); color: #fff; }

.session__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }

.session__row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }

.session__title {
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.session.is-active .session__title { color: var(--c-brand-strong); }

.session__pin {
  flex: none;
  padding: 1px 6px;
  border-radius: var(--r-pill);
  background: rgba(79, 70, 229, .12);
  color: var(--c-brand);
  font-size: 10px;
  font-weight: 600;
}

.session__preview {
  font-size: 11.5px;
  color: var(--c-text-faint);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.session.is-active .session__preview { color: var(--c-text-muted); }

.sidebar__user {
  flex: none;
  padding: 14px 16px;
  border-top: 1px solid var(--c-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.user-card { display: flex; align-items: center; gap: 10px; }

.user-card__avatar {
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, var(--c-brand), var(--c-accent));
  color: #fff;
  font-size: 14px;
  font-weight: 700;
}

.user-card__info { flex: 1; min-width: 0; }

.user-card__name {
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-card__status {
  margin-top: 1px;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--c-text-muted);
}

.user-card__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--c-success);
}

.sidebar__logout {
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--c-border);
  border-radius: 9px;
  background: transparent;
  color: var(--c-text-muted);
  font-size: 12.5px;
  cursor: pointer;
  transition: color var(--dur-fast) var(--ease), border-color var(--dur-fast) var(--ease), background var(--dur-fast) var(--ease);
}
.sidebar__logout:hover:not(:disabled) {
  color: var(--c-error);
  border-color: rgba(220, 38, 38, .3);
  background: var(--c-error-soft);
}
.sidebar__logout:disabled { cursor: progress; opacity: .6; }

@media (max-width: 860px) {
  .sidebar__brand { padding-top: calc(18px + env(safe-area-inset-top)); }

  .sidebar__close {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
  }

  .sidebar__new { height: 42px; }

  .sessions {
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }

  .session { padding: 10px; }

  .sidebar__user { padding-bottom: calc(14px + env(safe-area-inset-bottom)); }

  .sidebar__logout { height: 40px; }
}
</style>
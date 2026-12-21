<!--
  文件：src/views/AuthView.vue
  分块：视图层 / 登录注册页
  职责：页面布局与登录/注册切换，业务逻辑在各自的 Form 组件里。
-->
<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LoginForm from '@/components/auth/LoginForm.vue'
import RegisterForm from '@/components/auth/RegisterForm.vue'

type Tab = 'login' | 'register'

const activeTab = ref<Tab>('login')

function switchTab(tab: Tab) {
  activeTab.value = tab
}

/** 注册成功后自动切到登录，并预填用户名 */
function onRegistered(username: string) {
  loginPrefill.value = username
  activeTab.value = 'login'
}

const loginPrefill = ref('')

const router = useRouter()
const route = useRoute()

/** 登录成功后进入聊天主界面（支持 redirect 参数） */
function onLoginSuccess(): void {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/chat'
  void router.replace(redirect)
}

const tabs: { key: Tab; label: string }[] = [
  { key: 'login', label: '登录' },
  { key: 'register', label: '注册' },
]
</script>

<template>
  <main class="auth-shell">
    <section class="auth-card">
      <!-- 品牌区：纯 CSS 装饰，零图片依赖 -->
      <aside class="auth-brand">
        <div class="auth-brand__logo">
          <span class="auth-brand__mark" aria-hidden="true">◆</span>
          <span>Agent Workbench</span>
        </div>

        <div>
          <h1 class="auth-brand__headline">让智能体替你<br />跑通业务流程</h1>
          <p class="auth-brand__desc">
            多轮对话、任务编排与会话沉淀集中在一个工作台内完成。
            登录后即可接入你的智能体后端。
          </p>
        </div>

        <ul class="auth-brand__points">
          <li>会话上下文自动留存</li>
          <li>统一凭证与权限管理</li>
          <li>接口异常透明可追溯</li>
        </ul>
      </aside>

      <!-- 表单面板 -->
      <div class="auth-panel">
        <div class="auth-panel__head">
          <h2 class="auth-panel__title">欢迎回来</h2>
          <p class="auth-panel__subtitle">注册新账号，或使用已有账号登录</p>
        </div>

        <div class="auth-tabs" role="tablist" aria-label="注册与登录切换">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            role="tab"
            class="auth-tabs__btn"
            :aria-selected="activeTab === tab.key"
            @click="switchTab(tab.key)"
          >
            {{ tab.label }}
          </button>
        </div>

        <LoginForm v-show="activeTab === 'login'" :initial-username="loginPrefill" @success="onLoginSuccess" />
        <RegisterForm v-show="activeTab === 'register'" @success="onRegistered" />
      </div>
    </section>
  </main>
</template>

<style scoped>
.auth-shell {
  min-height: 100%;
  display: grid;
  place-items: center;
  padding: var(--sp-6);
  background:
    radial-gradient(900px 500px at 12% -10%, rgba(79, 70, 229, .14), transparent 60%),
    radial-gradient(700px 420px at 100% 110%, rgba(6, 182, 212, .12), transparent 60%),
    var(--c-bg);
}

.auth-card {
  width: 100%;
  max-width: 880px;
  display: grid;
  grid-template-columns: 1.05fr 1fr;
  background: var(--c-surface);
  border: 1px solid var(--c-border);
  border-radius: var(--r-lg);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.auth-brand {
  position: relative;
  padding: var(--sp-8) var(--sp-6);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: var(--sp-6);
  background: linear-gradient(160deg, #4f46e5 0%, #4338ca 55%, #3730a3 100%);
  color: #fff;
  overflow: hidden;
}

.auth-brand::after {
  content: "";
  position: absolute;
  right: -80px;
  bottom: -110px;
  width: 260px;
  height: 260px;
  border-radius: 50%;
  background: radial-gradient(circle at 30% 30%, rgba(6, 182, 212, .55), transparent 65%);
  pointer-events: none;
}

.auth-brand__logo {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  font-weight: 700;
  font-size: 16px;
}

.auth-brand__mark {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: rgba(255, 255, 255, .18);
  border: 1px solid rgba(255, 255, 255, .28);
  font-size: 15px;
}

.auth-brand__headline {
  font-size: 26px;
  line-height: 1.35;
  font-weight: 700;
  letter-spacing: -.01em;
}

.auth-brand__desc {
  margin-top: var(--sp-3);
  font-size: 13.5px;
  line-height: 1.7;
  color: rgba(255, 255, 255, .78);
}

.auth-brand__points {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  font-size: 13px;
  color: rgba(255, 255, 255, .85);
}

.auth-brand__points li { display: flex; align-items: center; gap: var(--sp-2); }

.auth-brand__points li::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--c-accent);
  flex: none;
}

.auth-panel {
  padding: var(--sp-8) var(--sp-6);
  display: flex;
  flex-direction: column;
  gap: var(--sp-5);
  min-width: 0;
}

.auth-panel__head { display: flex; flex-direction: column; gap: var(--sp-1); }

.auth-panel__title { font-size: 20px; font-weight: 700; letter-spacing: -.01em; }

.auth-panel__subtitle { font-size: 13px; color: var(--c-text-muted); }

.auth-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-1);
  padding: var(--sp-1);
  border-radius: var(--r-sm);
  background: var(--c-surface-2);
  border: 1px solid var(--c-border);
}

.auth-tabs__btn {
  height: 34px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--c-text-muted);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease);
}

.auth-tabs__btn:hover { color: var(--c-text); }

.auth-tabs__btn[aria-selected="true"] {
  background: var(--c-surface);
  color: var(--c-brand);
  box-shadow: 0 1px 2px rgba(17, 24, 39, .08);
}

@media (max-width: 760px) {
  .auth-shell {
    min-height: 100vh;
    min-height: 100dvh;
    padding: calc(var(--sp-4) + env(safe-area-inset-top)) calc(var(--sp-4) + env(safe-area-inset-right)) calc(var(--sp-4) + env(safe-area-inset-bottom)) calc(var(--sp-4) + env(safe-area-inset-left));
  }

  .auth-card { grid-template-columns: 1fr; max-width: 420px; }
  .auth-brand { display: none; }
  .auth-panel { padding: var(--sp-6) var(--sp-5); }
}
</style>
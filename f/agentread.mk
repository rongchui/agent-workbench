# agentread.mk — 前端架构说明与交接手册

> 读者：接手本项目的下一个 AI agent / 开发者。
> 目标：**只读这一份文件，就知道架构分层、每个文件干什么、改动落在哪、以及哪些坑已踩过。**
> 适用范围：`f/` 目录（前端）。后端在 `b/`、`lips/`、`run.py`，接口契约以根目录 `README.md` 为准。

---

## 一、技术栈与设计取向

| 项 | 选择 | 理由 |
|---|---|---|
| 框架 | Vue 3.5（`<script setup>` + Composition API） | 中文生态成熟，表单/后台类页面开发效率高 |
| 语言 | TypeScript 5.9（`strict: true`） | 业务长期变重后，类型是最大的可维护性保障 |
| 构建 | Vite 8 | 冷启动毫秒级，HMR 快，配置少 |
| 路由 | Vue Router 4（`createWebHistory`） | SPA 路由，支持守卫 |
| 状态 | Pinia 3（setup store 写法） | 轻量、类型友好 |
| 请求 | axios（统一实例 + 拦截器） | 拦截器体系完善，便于后续加鉴权/重试 |
| 样式 | 原生 CSS + 设计令牌变量 | **不引 UI 组件库**，自建组件层，样式完全可控 |
| 部署 | 构建产物由 FastAPI 托管 | 同源无跨域，Nginx 只需一行反代 |

**核心取向：为「越做越重」准备，但不提前过度设计。** 当前只有登录注册，因此没有引入 i18n、权限指令、微前端等重型设施，但目录与分层已经留好位置。

---

## 二、目录结构与分块职责

```
f/
├── index.html                 ← Vite 入口 HTML（仅挂载点）
├── agentread.mk               ← 本文件
├── package.json               ← 依赖与脚本
├── vite.config.ts             ← 构建/别名/开发代理
├── tsconfig*.json             ← 类型配置（app / node 双工程引用）
├── .env                       ← 通用环境变量
├── .env.development           ← 开发专用（含代理配置）
├── .env.example               ← 配置模板
└── src/
    ├── main.ts                ← 应用入口：装配 Pinia / 路由 / token 钩子 / 挂载
    ├── App.vue                ← 根组件：只放全局常驻的 <FeedbackModal />
    ├── env.d.ts               ← Vite 环境变量类型声明
    │
    ├── api/                   ← API 层：接口定义，无界面逻辑
    │   └── auth.ts            ← /register、/login
    │
    ├── router/                ← 路由层
    │   └── index.ts           ← 路由表、懒加载、标题设置
    │
    ├── stores/                ← 状态层（Pinia）
    │   ├── auth.ts            ← 登录态、token 读写
    │   └── feedback.ts        ← 反馈中枢：任何地方都能触发弹窗
    │
    ├── views/                 ← 视图层：页面级组件
    │   ├── AuthView.vue       ← 登录注册页（布局 + 标签切换）
    │   └── NotFoundView.vue   ← 404
    │
    ├── components/            ← 组件层
    │   ├── ui/                ← 通用原子组件（与业务无关，可跨项目复用）
    │   │   ├── BaseButton.vue ← 按钮（variant / size / loading）
    │   │   └── BaseField.vue  ← 表单字段（标签/输入/提示/错误/右侧动作）
    │   ├── auth/              ← 业务组件
    │   │   ├── LoginForm.vue
    │   │   └── RegisterForm.vue
    │   └── common/            ← 全局通用组件
    │       └── FeedbackModal.vue  ← 响应码弹窗
    │
    ├── composables/           ← 组合式函数：复用有状态的逻辑
    │   └── useAuthForm.ts     ← 登录/注册共用的提交流程
    │
    ├── utils/                 ← 工具层：纯函数，不依赖组件
    │   ├── env.ts             ← 环境变量集中读取
    │   ├── http.ts            ← axios 实例 + 拦截器（请求唯一出口）
    │   ├── status-map.ts      ← 状态码 → 展示文案（唯一转换点）
    │   └── validate.ts        ← 客户端预校验规则
    │
    ├── types/                 ← 类型层
    │   ├── api.ts             ← ApiResult / ApiError / ValidationItem
    │   ├── auth.ts            ← 登录注册载荷
    │   └── feedback.ts        ← FeedbackView / FeedbackLevel
    │
    └── styles/                ← 全局样式
        ├── index.css          ← 统一入口
        ├── tokens.css         ← 设计令牌（颜色/间距/圆角/阴影/字体）
        └── base.css           ← 重置与基础排版
```

### 分层依赖方向（只允许单向向下）

```
views ──► components ──► composables ──► stores
  │            │              │            │
  └────────────┴──────────────┴──────────► api ──► utils ──► types
```

约束：
- `utils/` 不得 import 任何 `.vue` 文件或 Pinia store。
- `api/` 只依赖 `utils/http` 与 `types`，不碰 UI。
- `components/ui/` 不得依赖业务（`api`/`stores`）。
- 跨层读取 token 用 `setTokenProvider()` 钩子注入，避免 `utils → stores` 的循环依赖。

---

## 三、一次请求的完整链路

以登录为例：

```
LoginForm.vue
  └─ useAuthForm().submit()
       ├─ validateForm()            // 预校验，失败则不发请求
       ├─ login()  (api/auth.ts)
       │    └─ post() (utils/http.ts)  → axios 实例 → 后端
       │         └─ 返回 ApiResult { status, data, raw, ok, networkCode, elapsedMs }
       ├─ describeResponse(status, data, networkCode)   // utils/status-map.ts
       │    └─ 返回 FeedbackView { ok, level, title, status, message, detail }
       ├─ feedbackStore.show(view, { method, endpoint, elapsedMs })
       │    └─ FeedbackModal.vue 渲染（弹窗展示响应码）
       └─ 若 view.ok → onSuccess(payload, result) → authStore.setSession(...)
```

**关键约定：**
1. `http.ts` **永不 throw**，统一返回 `ApiResult`，调用方只判断 `result.ok`。
2. 状态码语义**只在 `status-map.ts` 解释**，不要在页面里写 `if (status === 400)`。
3. 所有接口响应（成功/失败）都走 `feedbackStore.show()`，产品硬性要求，不得改成内联文本。

---

## 四、改需求该动哪里（对照表）

| 需求 | 改动位置 |
|---|---|
| 改接口地址 | `.env` 的 `VITE_API_BASE`（留空 = 同源） |
| 新增后端接口 | ①`src/api/xxx.ts` ②如需 dev 代理，加到 `vite.config.ts` 的 `API_ROUTES` |
| 新增页面 | ①`src/views/XxxView.vue` ②`router/index.ts` 登记 |
| 新增可复用组件 | `src/components/ui/`，命名 `BaseXxx.vue` |
| 新增业务组件 | `src/components/<模块>/Xxx.vue` |
| 复用有状态逻辑 | `src/composables/useXxx.ts` |
| 改状态码文案/配色 | `utils/status-map.ts` 的 `STATUS_MAP` + `FeedbackModal.vue` 的 `[data-level]` 样式 |
| 改校验规则 | `utils/validate.ts` 的 `RULES`（须同步后端 `b/fun/register.py` 的 `Field`） |
| 改配色/圆角/间距 | **只改** `styles/tokens.css`，组件样式不得写死颜色 |
| 新增全局状态 | `src/stores/` 建文件，用 setup store 写法 |
| 加请求鉴权/重试/统一错误处理 | `utils/http.ts` 的拦截器 |

---

## 五、开发与部署

### 开发

```bash
cd f
npm install            # 首次
npm run dev            # http://localhost:5173
```

- 开发期请求走 **5173 同源**，由 Vite 代理转发到 `VITE_API_PROXY`（默认 8000），**无跨域问题**。
- 后端接口挂在根路径（`/login`、`/register`），新增接口需同步 `vite.config.ts` 的 `API_ROUTES`。
- 修改 `vite.config.ts` 或 `.env*` 需重启 dev server。

### 构建与部署

```bash
cd f
npm run build          # 类型检查 + 产出 f/dist
```

后端 `run.py` 已挂载：
- `/assets` → `f/dist/assets`（带哈希的静态资源）
- `/{full_path:path}` → 命中文件则返回，否则回退 `index.html`（SPA 路由）

启动后端即等于部署：`python -m uvicorn run:app --host 127.0.0.1 --port 8000`

### 将来拆成前后端分离（可选）

只需要三处配置，**零业务代码改动**：
1. `.env.production` 设 `VITE_API_BASE=https://api.example.com`
2. `run.py` 的 CORS `allow_origins` 收紧为实际域名
3. Nginx 托管 `f/dist`，并把接口路径反代到 FastAPI

---

## 六、后端契约现状与差异（重要）

以下是**实测**结果（非文档声明），与 `README.md` 有出入：

| 场景 | 文档声明 | 实测结果 | 结论 |
|---|---|---|---|
| 注册成功 | 201 `{"msg":"注册成功，用户信息已写入"}` | **201 一致** | ✅ |
| 用户名重复注册 | 400 / 409 | **500** `{"detail":"信息查重时数据库连接异常：400: 用户名已存在"}` | ❌ 后端 bug |
| 登录成功 | 200 `{"msg":"登录成功！欢迎xxx"}` | **500** `{"detail":"用户信息查询是数据库连接问题：'dict' object has no attribute 'password'"}` | ❌ 后端 bug |
| 密码错误 | 400 | 500（被同一 bug 吞掉） | ❌ 后端 bug |
| 用户不存在 | 400 | **400 一致** | ✅ |
| 参数格式非法 | 422 | **422 一致**（标准 pydantic 数组，前端已翻译成中文） | ✅ |

### 已定位的两个后端 bug

1. **`b/fun/register.py` 重复用户名返回 500 而非 409**
   `raise HTTPException(400, "用户名已存在")` 位于 `try:` 内，被同层 `except Exception` 捕获包装成 500。
   修复：该 `try` 前加 `except HTTPException: raise`（`login.py` 已有此写法），状态码按文档改 409。

2. **`b/fun/login.py` 登录永远 500**
   `cur = conn.cursor(DictCursor)` 返回 dict，但代码写 `db_user.password`（属性访问）。
   修复：改为 `db_user["password"]` / `db_user["id"]`，或去掉 `DictCursor` 用元组解包。

### 其它契约缺口（前端已兼容）

- **登录响应不回传 token**：`login.py` 只把 uuid 写进 Redis。`stores/auth.ts` 的 `extractToken()` 已兼容 `token` / `access_token`，后端补齐后自动生效。
- **登录状态码**：`login.py` 装饰器是 `status_code=201`，文档要求 200。前端按「2xx 即成功」处理，弹窗**如实展示真实状态码**。

---

## 七、已为测试对后端做的改动（非业务代码）

- `lips/db_conn.py`：`create_pool(...)` 增加 `allow_public_key_retrieval=True`
  —— MySQL 8+ 的 `caching_sha2_password` 在非 TLS 连接下需要该参数才能认证。
- `run.py`：
  - 增加 `CORSMiddleware`（`allow_origins=["*"]`）—— 开发期跨端口调试需要，**上线前必须收紧**。
  - 静态托管改为挂载 `f/dist`，并用 catch-all 路由做 SPA 回退。

---

## 八、长期运营约定（给后续所有 agent）

1. **先读本文件再动手**，确认改动落在哪一层，不要在 view 里堆业务逻辑。
2. **改完必须同步本文件**：目录树、对照表、契约差异表是交接的生命线。
3. **接口契约以实测为准**，发现新差异追加到第六节。
4. **弹窗是硬性要求**：所有接口响应都走 `feedbackStore.show()`，不得用 `alert()` 或内联文本替代。
5. **类型不放松**：`strict: true` 不允许改回 `false`，不许大面积 `any`。`npm run build` 必须零错误。
6. **样式只加不散**：颜色一律走 `tokens.css` 变量；组件样式用 `<style scoped>`。
7. **命名约定**：
   - 组件 `PascalCase.vue`，通用组件前缀 `Base`
   - 组合式函数 `useXxx.ts`
   - store 用 `useXxxStore`，文件小写
   - 文件顶部保留「文件 / 分块 / 职责」三行注释头
8. **敏感信息不进代码**：密钥走 `.env`（已 gitignore），前端不得硬编码任何密钥。
9. **上线前清单**：
   - 收紧 CORS `allow_origins` 为具体来源
   - 修复第六节两个后端 bug
   - 登录响应回传 token
   - 补齐 401/403 页面与过期跳转
   - 关闭生产 sourcemap（`vite.config.ts` 已按 mode 自动处理）
10. **不要引入 UI 组件库**，除非有明确任务要求；保持自建组件层的样式可控性。

---

## 九、已知未做（后续层级的入口）

以下**当前故意不做**，接手时不要误以为是缺陷：

- 登录成功后没有跳转（还没有主工作台页）。
- 没有 token 持久化后的自动登录 / 路由守卫拦截。
- 没有「记住我」「忘记密码」「验证码」。
- 没有多语言、暗色主题（令牌已就绪，加 `[data-theme="dark"]` 覆盖变量即可）。
- 没有单元测试 / E2E；验证方式为浏览器手测。
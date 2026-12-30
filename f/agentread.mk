# agentread.mk — 前端架构说明与交接手册

> 读者：接手本项目的下一个 AI agent / 开发者。
> 目标：**只读这一份文件，就知道架构分层、每个文件干什么、改动落在哪、以及哪些坑已踩过。**
> 适用范围：`f/` 目录（前端）。后端在 `b/`、`lips/`、`run.py`，接口契约以根目录 `README.md` 为准。

---

## 一、技术栈与设计取向

| 项 | 选择 | 理由 |
|---|---|---|
| 框架 | Vue 3.5（`<script setup>` + Composition API） | 中文生态成熟，表单/聊天/后台类页面开发效率高 |
| 语言 | TypeScript 5.9（`strict: true`） | 业务长期变重后，类型是最大的可维护性保障 |
| 构建 | Vite 8 | 冷启动毫秒级，HMR 快，配置少 |
| 路由 | Vue Router 4（`createWebHistory`）+ 前置守卫 | SPA 路由，`meta.requiresAuth` 控制登录态 |
| 状态 | Pinia 3（setup store 写法） | 轻量、类型友好 |
| 请求 | axios（统一实例）+ fetch（SSE） | 普通接口走 axios；流式聊天必须用 fetch 读 ReadableStream |
| 样式 | 原生 CSS + 设计令牌变量 | **不引 UI 组件库**，自建组件层，样式完全可控 |
| Markdown | 自写轻量渲染器 `utils/markdown.ts` | 无第三方依赖，先转义再生成标签；流式增量内容可逐段渲染 |
| 部署 | 构建产物由 FastAPI 托管 | 同源无跨域，Nginx 只需一行反代 |

**核心取向：为「越做越重」准备，但不提前过度设计。** 目录与分层已留好位置，新业务按分层放置即可。

---

## 二、目录结构与分块职责

```
f/
├── index.html                 ← Vite 入口 HTML（仅挂载点）
├── agentread.mk               ← 本文件
├── package.json               ← 依赖与脚本
├── vite.config.ts             ← 构建/别名/开发代理（API_ROUTES）
├── tsconfig*.json             ← 类型配置（app / node 双工程引用）
├── .env                       ← 通用环境变量
├── .env.development           ← 开发专用（含代理配置）
├── .env.example               ← 配置模板
└── src/
    ├── main.ts                ← 应用入口：装配 Pinia / token 钩子 / 路由 / 挂载
    ├── App.vue                ← 根组件：只放全局常驻的 <FeedbackModal />
    ├── env.d.ts               ← Vite 环境变量类型声明
    │
    ├── api/                   ← API 层：接口定义，无界面逻辑
    │   ├── auth.ts            ← /register、/login、/me、/logout、/logout-all
    │   └── chat.ts            ← /main_chat 流式聊天（fetch + SSE 解析）+ /load 分页加载历史
    │
    ├── router/                ← 路由层
    │   └── index.ts           ← 路由表、懒加载、登录守卫、标题设置
    │
    ├── stores/                ← 状态层（Pinia）
    │   ├── auth.ts            ← token（localStorage）、用户信息、/me 校验、登出
    │   ├── chat.ts            ← 会话列表、置顶主会话、消息、流式状态机、本地持久化
    │   └── feedback.ts        ← 反馈中枢：任何地方都能触发弹窗
    │
    ├── views/                 ← 视图层：页面级组件
    │   ├── AuthView.vue       ← 登录注册页（布局 + 标签切换）
    │   ├── ChatView.vue       ← 登录后的聊天主界面（侧边栏 + 消息流 + 输入框）
    │   └── NotFoundView.vue   ← 404
    │
    ├── components/            ← 组件层
    │   ├── ui/                ← 通用原子组件（与业务无关，可跨项目复用）
    │   │   ├── BaseButton.vue ← 按钮（variant / size / loading）
    │   │   └── BaseField.vue  ← 表单字段（标签/输入/提示/错误/右侧动作）
    │   ├── auth/              ← 认证业务组件
    │   │   ├── LoginForm.vue
    │   │   └── RegisterForm.vue
    │   ├── chat/              ← 聊天业务组件
    │   │   ├── ChatSidebar.vue      ← 品牌、问候语、会话列表（主会话置顶）、用户信息、退出
    │   │   ├── ChatMessageList.vue  ← 空状态欢迎语/建议问题、消息列表、自动滚动、向上滑动加载更早消息
    │   │   ├── ChatMessageItem.vue  ← 单条气泡（用户/机器人）、流式光标、错误提示、Markdown
    │   │   └── ChatComposer.vue     ← 多行输入框、Enter 发送、停止按钮
    │   └── common/            ← 全局通用组件
    │       └── FeedbackModal.vue  ← 响应码弹窗
    │
    ├── composables/           ← 组合式函数：复用有状态的逻辑
    │   ├── useAuthForm.ts     ← 登录/注册共用的提交流程
    │   └── useAppViewport.ts  ← 仅窄屏：把 visualViewport.height 写入 --app-height，避免手机软键盘遮挡输入框
    │
    ├── utils/                 ← 工具层：纯函数，不依赖组件
    │   ├── env.ts             ← 环境变量集中读取（apiBase / chatBase）
    │   ├── http.ts            ← axios 实例 + 拦截器（普通请求唯一出口）
    │   ├── sse.ts             ← SSE 文本解析器（跨 chunk、三种换行）
    │   ├── markdown.ts        ← 轻量安全 Markdown 渲染（标题/列表/代码/加粗等）
    │   ├── greeting.ts        ← 按时间生成问候语
    │   ├── chat-history.ts    ← /login 与 /load 的 history（human/ai）→ ChatMessage 安全映射
    │   ├── status-map.ts      ← 状态码 → 展示文案（唯一转换点）
    │   └── validate.ts        ← 客户端预校验规则
    │
    ├── types/                 ← 类型层
    │   ├── api.ts             ← ApiResult / ApiError / ValidationItem
    │   ├── auth.ts            ← 登录注册载荷、AuthUser、MeResponse、LoginResponse
    │   ├── chat.ts            ← ChatMessage / ChatSession / SSE payload
    │   └── feedback.ts        ← FeedbackView / FeedbackLevel
    │
    └── styles/                ← 全局样式
        ├── index.css          ← 统一入口
        ├── tokens.css         ← 设计令牌（颜色/间距/圆角/阴影/字体）
        └── base.css           ← 重置与基础排版
```

### 分层依赖方向（只允许向下）

```
views ──► components ──► composables ──► stores ──► api ──► utils ──► types
```

约束：
- `utils/` 不得 import 任何 `.vue` 文件或 Pinia store。
- `api/` 只依赖 `utils/*` 与 `types`，不碰 UI。
- `components/ui/` 不得依赖业务（`api`/`stores`）；`components/chat/`、`components/auth/` 也不直接调 store，由 view 注入数据/事件。
- store 之间允许依赖（如 `chat` 依赖 `auth`、`feedback`），但不要反向。
- 普通请求的 token 用 `setTokenProvider()` 钩子注入，避免 `utils → stores` 循环依赖；聊天流式请求显式传 token。

---

## 三、页面与请求链路

### 1. 路由

| 路径 | 名称 | 说明 |
|---|---|---|
| `/` | — | token 存在 → `/chat`，否则 `/auth` |
| `/auth` | auth | 登录/注册；已登录访问会被守卫重定向到 `/chat` |
| `/chat` | chat | 聊天主界面，`meta.requiresAuth` |
| 其它 | not-found | 404 |

守卫（`router/index.ts`）：需要登录的页面无 token → `/auth?redirect=...`；有 token 但无用户信息时先调 `/me`，401 则回登录页。登录成功后跳转到 `redirect` 或 `/chat`。

### 2. 登录链路

```
LoginForm.vue
  └─ useAuthForm().submit()
       ├─ validateForm()                  // 预校验，失败不发请求，错误直接显示在字段下
       ├─ login() (api/auth.ts) → axios → POST /login
       ├─ describeResponse()               // 状态码归纳
       ├─ feedbackStore.show(独立确认窗口)   // 标题「登录成功/登录失败」，正文为后端 msg/detail，主按钮「确定」
       │    └─ dismissible=false / showDetails=false：不能点遮罩、Esc、× 关闭，也不展示原始响应体
       └─ 用户点击「确定」→ 成功: authStore.setSession(username, data)（存 token + user 到 localStorage）
                                    → chatStore.applyServerHistory(username, data.history)
                                         // 把 /login 返回的 history 写入置顶主会话并持久化
                                    → emit('success') → AuthView 跳转 /chat
                           失败: 停留在登录页，可修改后重试
```

`data.history` 当前是**最新 10 条**（后端 `LIMIT 10`，按 `id` 升序，空为 `[]`），每条为 `{role, msg, created_at}`（当前后端不返回 `id`；README 文档中的 `id` 字段与后端实际不一致）。
更早记录不在登录响应里，由消息列表向上滑动时调用 `POST /load?start_num=11/17/23...` 懒加载（见 3.1）。
`utils/chat-history.ts` 负责安全映射（human/user → user，ai/assistant → assistant；兼容 ISO 与空格分隔的 `created_at`；非法条目跳过；有 `id` 时生成 `history-<id>`，无 `id` 时用时间戳兜底）；
映射结果**替换**置顶主会话的消息（以服务端为准，避免本地旧缓存与历史重复），随后持久化到 `localStorage`。
`applyServerHistory` 同时把分页状态重置为 `{ nextStartNum: 11, hasMore: messages.length >= 10 }`。

`RegisterForm.vue` 使用同一套 `useAuthForm`：标题为「注册成功/注册失败」；注册成功后点「确定」才清空密码、切到登录标签并预填用户名。
所有结果窗口均为自建 `FeedbackModal`（Vue 组件），**不使用 `alert / confirm / prompt` 等浏览器原生弹窗**（项目内已无任何原生弹窗调用）。

### 3. 聊天流式链路（核心）

```
ChatView.vue
  ├─ onMounted: auth.fetchMe()（校验登录态、补全用户信息）
  │    └─ 401 → 弹窗 + 清会话 + 回 /auth；其它错误 → 弹窗；200 静默更新
  ├─ chatStore.hydrate(username)          // 从 localStorage 恢复会话（按用户名隔离）
  ├─ ChatSidebar                          // 问候语、置顶主会话、用户信息、退出
  ├─ ChatMessageList                      // 消息气泡 / 空状态欢迎语 / 自动滚动 / 顶部懒加载
  │    ├─ 顶部状态条：hasMoreHistory 时显示「向上滑动或点击加载更早消息」（loading 时显示「正在加载更早消息…」）；
  │    │   否则显示「没有更多消息了」
  │    ├─ @scroll：仅当用户向上滚动（scrollTop 变小）且 scrollTop <= 48 时 emit('loadHistory')
  │    │   → ChatView.onLoadHistory → chatStore.loadOlderHistory()
  │    └─ 顶部插入旧消息时记录 scrollHeight/scrollTop，DOM 更新后补偿 scrollTop，保持当前阅读位置
  └─ ChatComposer @send → chatStore.send(text)
       ├─ 用户消息入列
       ├─ 机器人占位消息（status = streaming）
       ├─ streamMainChat(text, token, callbacks)   // api/chat.ts，fetch + ReadableStream
       │    ├─ 非 2xx（401/422/500/503）→ 返回 status + JSON detail（由 store 弹窗展示状态码）
       │    │      其中 500 = 开流前读取聊天历史时数据库异常
       │    ├─ event: token     → onToken(chunk) → 追加到消息内容（流式渲染）
       │    ├─ event: done      → onDone → status = done
       │    ├─ event: app_error → onAppError(detail, code) → 保留已显示文字，标错并记录错误码
       │    └─ 流断开且未收到 done → interrupted → 标错并提示重试
       ├─ 401 → 弹窗 + auth.clearSession() → 监听未登录跳转 /auth
       ├─ 503 → 弹窗提示鉴权服务暂时不可用，不跳登录页、不清会话
       ├─ 用户点「停止」→ AbortController.abort() → status = aborted，保留已显示文字
       └─ 过程与结果写入 localStorage；后端会在回答正常结束后把 human/ai 两条写入 chat_msg_store
```

**SSE 协议（来自 README「6. 流式聊天」最新版）：**
```
event: token      data={"text": "一段回答"}
event: done       data={}                                         // 只有收到 done 才算正常完成
event: app_error  data={"code": "错误码", "detail": "错误描述"}     // 之后不会再有 done
```
`app_error` 的 `code` 取值：`model_unavailable`（模型暂时不可用 / 30 秒未返回首段正文）、`empty_reply`（模型未返回回答）、`stream_error`（开始前或传输中异常）、`storage_error`（回答已生成但写入聊天记录失败）。
**HTTP 200 只表示鉴权、参数校验、读取聊天历史成功**；模型调用、超时、中途中断、入库失败都不改状态码，统一通过 SSE `app_error` 返回。
HTTP 失败响应为 `401`（未携带/无效令牌）、`422`（message 缺失或为空）、`500`（开流前读取聊天历史数据库异常）、`503`（鉴权服务暂时不可用）。
后端实现：`/main_chat` 读该用户最近 10 条记录作为模型上下文；正常回答完成后写入 `chat_msg_store`（human + ai 两条），`app_error`/中途中断不会写入。
请求：`POST /main_chat`，Header `Authorization: Bearer <token>`，Body `{"message": "..."}`。
`utils/sse.ts` 负责按空行切分事件并拼接多行 data；`api/chat.ts` 负责把事件转成回调。
**聊天成功不走弹窗**（逐 token 弹窗会打断阅读），只有 HTTP 错误/网络异常才走弹窗；`app_error` 与断流在气泡内提示。这是对「所有响应弹窗」约定的唯一例外，已与 UI 形态匹配。

### 3.1 历史分页懒加载（POST /load，README 第 7 节）

- 请求：`POST /load?start_num=<n>`（**`start_num` 是查询参数，不是请求体**），Header `Authorization: Bearer <token>`；无请求体。
- 首次 `start_num=11`，之后每次**成功**加载由前端 `+6`：`11 → 17 → 23 → …`（失败不自增，可重试）。
- 成功 200：数组，按 `id` 降序（本页最新在前），每页最多 6 条；不足 6 条返回剩余记录；没有更多返回 `[]`。
- 失败：401 未登录/令牌失效 → 清会话 + 弹窗 + 跳 `/auth`；422 参数校验；500 数据库异常；503 鉴权服务不可用；统一 `FeedbackModal` 展示状态码（`endpoint: '/load'`）。
- store 状态：`historyPaging = { nextStartNum, hasMore }`、`loadingHistory`、`hasMoreHistory`（仅主会话可加载）。
  - 登录后：`nextStartNum=11`，`hasMore = 登录返回条数 >= 10`。
  - 页面刷新：`paging` 随会话一起持久化到 `localStorage`，`hydrate()` 恢复；旧缓存无 `paging` 时按主会话条数 >=10 推断。
  - 加载成功：把本页 `mapServerHistory(items).reverse()` 成时间升序后 `unshift` 到主会话最前；用 `id` 与 `role|content|createdAt` 做跨页去重；`nextStartNum = 请求值 + 6`；`hasMore = 本页原始条数 === 6`。
  - 正常回答 `done` 后后端新增 human/ai 两行，前端同步 `nextStartNum += 2`，保证之后 offset 仍对齐登录时那 10 条之前（不影响无新消息时的 11→17→23 约定）。
  - 注册/空会话/非主会话不加载；加载中/正在发送/无更多时 store 直接返回。
- 滚动行为：初始挂载和追加新消息自动滚到底部；向上加载旧消息时顶部插入，用高度差补偿 `scrollTop`，不跳到底部、不丢失阅读位置；滚到顶部后需继续上滑才会触发下一页。
- 实测（mock SSE/分页服务 + 无头 Edge）：登录显示 10 条 → 向上滑动依次 `start_num=11/17/23/29/35`，条数 10→16→22→28→34→37，最终显示「没有更多消息了」；刷新后 37 条与 `hasMore=false` 从 localStorage 恢复，不再重复请求。
- **边界备注**：README 写 `start_num=11` 是「跳过最新 10 条」，但后端实际 SQL 是 `OFFSET 11 LIMIT 6`（跳过 11 条），实测会漏掉最新 10 条之后的那 1 条（mock 数据中为 id 28）。前端按文档从 11 开始，若后端改为 `OFFSET start_num - 1` 或约定改为 10→16→22 才无缝；该差异已记录，后续需前后端确认。

---

## 四、改需求该动哪里（对照表）

| 需求 | 改动位置 |
|---|---|
| 改接口地址 | `.env` 的 `VITE_API_BASE`（留空 = 同源） |
| 聊天服务放到新端口 | `.env` 的 `VITE_CHAT_API_BASE`（如 `http://127.0.0.1:8001`，留空则跟随 `VITE_API_BASE`） |
| 新增后端接口 | ①`src/api/xxx.ts` ②如需 dev 代理，加到 `vite.config.ts` 的 `API_ROUTES` |
| 新增页面 | ①`src/views/XxxView.vue` ②`router/index.ts` 登记，需要登录加 `meta.requiresAuth` |
| 新增可复用组件 | `src/components/ui/`，命名 `BaseXxx.vue` |
| 新增聊天相关组件 | `src/components/chat/` |
| 复用有状态逻辑 | `src/composables/useXxx.ts` |
| 改状态码文案/配色 | `utils/status-map.ts` 的 `STATUS_MAP` + `FeedbackModal.vue` 的 `[data-level]` 样式 |
| 改登录/注册结果窗口 | `src/composables/useAuthForm.ts`（标题 `登录成功/失败`、`注册成功/失败`，`confirmText`、`onConfirm`；`FeedbackModal.vue` 负责渲染与关闭规则） |
| 改聊天错误码展示 | `api/chat.ts` 的 `onAppError(detail, code)` + `stores/chat.ts` 的 `errorCode` + `ChatMessageItem.vue` 的错误码徽标 |
| 改校验规则 | `utils/validate.ts` 的 `RULES`（须同步后端 `b/fun/register.py` 的 `Field`） |
| 改问候语 | `utils/greeting.ts` |
| 改聊天 Markdown 支持范围 | `utils/markdown.ts`（先转义后生成标签，禁止直接拼接未转义内容） |
| 改置顶逻辑/会话排序 | `stores/chat.ts` 的 `orderedSessions` / `hydrate`（`MAIN_SESSION_ID` 固定置顶） |
| 改登录历史映射/渲染 | `utils/chat-history.ts`（role、msg、created_at → ChatMessage）+ `stores/chat.ts` 的 `applyServerHistory` + `LoginForm.vue` 的登录成功回调 |
| 改历史分页/懒加载 | `api/chat.ts` 的 `loadChatHistory`（`POST /load?start_num`）、`stores/chat.ts` 的 `historyPaging` / `loadOlderHistory` / `send` 里的 `+2` 游标修正、`components/chat/ChatMessageList.vue` 的顶部状态条与向上滚动触发、滚动补偿；`vite.config.ts` 的 `API_ROUTES` 加 `/load` |
| 改配色/圆角/间距 | **只改** `styles/tokens.css`，组件样式不得写死颜色 |
| 新增全局状态 | `src/stores/` 建文件，用 setup store 写法 |
| 加请求鉴权/重试/统一错误处理 | `utils/http.ts` 的拦截器（普通请求）；流式请求在 `api/chat.ts` |

---

## 五、开发与部署

### 开发

```bash
cd f
npm install            # 首次
npm run dev            # http://localhost:5173
```

- 开发期请求走 **5173 同源**，由 Vite 代理转发到 `VITE_API_PROXY`（默认 `http://127.0.0.1:8000`），**无跨域问题**。
- 代理路径清单在 `vite.config.ts` 的 `API_ROUTES`：`/login`、`/register`、`/me`、`/logout`、`/logout-all`、`/main_chat`、`/load`、`/home`。**新增后端接口必须同步**，否则 dev 下会被 SPA 回退吞掉（表现为 404/空响应）。
- 修改 `vite.config.ts` 或 `.env*` 需重启 dev server。

### 关于「聊天访问端口」

当前后端所有接口（包括 `/main_chat`）统一在 `run.py` 的 **8000** 端口，README 的 Base URL 也是 8000，因此默认 `VITE_CHAT_API_BASE` 留空（与页面同源）。
如果聊天服务将来独立部署到新端口（例如 8001），**只改 `.env` 的 `VITE_CHAT_API_BASE=http://127.0.0.1:8001` 即可**，`api/chat.ts` 会拼成 `http://127.0.0.1:8001/main_chat`；后端 CORS 已允许跨源，前端代码无需改动。不要把端口写死在代码里。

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

只需要几处配置，**零业务代码改动**：
1. `.env.production` 设 `VITE_API_BASE`（必要时再设 `VITE_CHAT_API_BASE`）
2. `run.py` 的 CORS `allow_origins` 收紧为实际域名
3. Nginx 托管 `f/dist`，并把接口路径反代到 FastAPI

---

## 六、后端契约现状（以 README 与实测为准）

接口文档（根目录 `README.md`）已更新，前端按最新契约实现，实测结果：

| 接口 | 约定 | 实测 |
|---|---|---|
| `POST /register` | 201 / 400 抢注 / 409 重名 / 422 / 500 | 201、409 正常（重名返回 409 `{"detail":"用户名已存在"}`） |
| `POST /login` | 200 `{"msg","token","history":[{"role","msg","created_at"}]}`（**最新 10 条**，按 id 升序，空为 `[]`；当前后端不含 `id`）/ 400 / 422 / 500 / 503 | **200 且返回 token 与 history**；最新 10 条（human/ai 交替），无 id |
| `GET /me` | 200 `{"id","username","created_at"}` / 401 / 500 / 503 | 200 正常；无 token 返回 401 |
| `POST /logout` | 200 `{"msg":"已退出登录"}` / 401 / 503 | 200 正常 |
| `POST /logout-all` | 200 `{"msg":"已退出全部 {n} 个登录会话"}` / 401 / 503 | 未单独测（前端仅封装 API，未挂 UI） |
| `POST /main_chat` | 200 SSE：token / done / app_error（`{code, detail}`，含 storage_error）；失败 401/422/500/503 | 200 SSE 正常（实测 token 增量后 done）；无 token 返回 401；正常回答会写入 chat_msg_store，登录可读回 |
| `POST /load` | query `start_num`（初始 11，每次成功 +6），Header 鉴权，无请求体；200 返回 `[{id, role, msg, created_at}]` 按 id 降序、每页最多 6 条，无更多返回 `[]`；失败 401/422/500/503 | 用 mock 分页服务 + 无头 Edge 验证：`start_num` 依次 11/17/23/29/35，条数 10→16→22→28→34→37，最终「没有更多消息了」；刷新后恢复；另记录后端 `OFFSET 11` 与 README「跳过最新 10 条」存在 1 条偏差 |

### 状态语义与前端处理

- **401**：令牌无效/过期 → 清本地会话 + 弹窗 + 跳 `/auth`（`/me`、聊天 401 已处理）。
- **503**：鉴权服务暂时不可用 → 弹窗提示稍后重试，**不跳登录页**、不清会话（`/main_chat` 的模型/入库错误走 SSE `app_error`，不再用 503）。
- **500**：`/main_chat` 开流前读取聊天历史数据库异常 → 弹窗展示 500 与 detail；`/login` 查询用户或历史失败、`/load` 查询历史失败也会返回 500。
- **`/load` 失败**：非流式请求，统一走 `FeedbackModal`（`POST /load`、状态码、detail）；不推进 `nextStartNum`，`loadingHistory` 复位，可再次上滑/点击重试；401 清会话跳登录页。
- **422**：pydantic 数组 → `describeValidation()` 翻译成中文（已增加 `message: 消息` 字段标签）。
- **app_error / 断流**：聊天气泡内保留已显示文字并标注错误；`app_error.code`（含 `storage_error`）显示在错误提示后面的小徽标中，并随消息持久化；若流读到结束都没有 `done`，按 `interrupted` 处理。
- 聊天成功不弹窗（流式渲染在气泡内），HTTP 错误走弹窗。
- **退出登录**：聊天主界面顶部与侧边栏底部都有「退出登录」按钮，统一调用 `POST /logout`（`authStore.logout()`），成功后清 token/用户并跳 `/auth`；结果用「退出登录成功/失败」弹窗展示（按钮「确定」）。

### 已知后端/产品约定与缺口

- **后端已持久化聊天记录**：`/main_chat` 读取该用户最近 10 条记录作为模型上下文；完整回答后把 human/ai 两条写入 `chat_msg_store`；`/login` 返回该用户**最新 10 条**历史（按 id 升序，当前不返回 id），更早历史通过 `POST /load` 分页加载。
- 前端在登录成功点击「确定」后调用 `chatStore.applyServerHistory()`，用服务端历史**替换置顶主会话**的消息并写入 localStorage（同时重置分页游标）；刷新后不重新登录也能显示，并从 localStorage 恢复 `paging`。
- 主会话是服务端历史的展示窗口；本地「新建会话」只在浏览器本地保存，后端不区分 `session_id`（所有会话的消息都会进入用户级服务端历史，重新登录后统一出现在主会话）。
- 实测 `chat_msg_store` 实际列为 `id, user_id, role, msg, created_at`（无 `session_id`），README 的 DDL 尚未同步；history 的 `role` 取值为 `human` / `ai`。
- 登录历史当前只返回最新 10 条；更早记录通过 `/load` 懒加载（初始 `start_num=11`，成功一次 +6；实测分页状态随 localStorage 持久化）。
- **已知接口偏差**：README 称 `start_num=11`「跳过最新 10 条」，但 `b/fun/load.py` 使用 `OFFSET start_num LIMIT 6`，实际跳过 11 条，会在登录 10 条与第一页之间漏掉 1 条；前端按文档发 11/17/23，待后端/文档确认后统一。另 README 登录响应示例含 `id`，实际后端 `/login` 未返回 `id`（前端已兼容）。
- 发送新回答成功后前端把 `nextStartNum += 2`，避免新入库的 human/ai 使固定 offset 错位导致首页重复；跨标签页/其他设备新增的消息未做游标同步，仅靠 `id` + `role|content|createdAt` 去重兜底。
- `storage_error` 表示回答已完整显示但后端入库失败，历史中不会包含该轮。
- 聊天回答中的 Markdown 由前端 `utils/markdown.ts` 轻量渲染；不支持表格、图片、链接等复杂语法。
- 登录/注册/退出结果使用独立确认窗口（`dismissible=false`、`showDetails=false`、`confirmText="确定"`），只显示状态码、标题和正文，不展示原始响应体（避免把 token 明文展示在界面上）；其它接口的错误弹窗仍展示请求上下文和原始响应体。
- `FeedbackMeta` 支持 `confirmText`、`dismissible`、`showDetails`、`onConfirm` 四个扩展字段，见 `src/types/feedback.ts`；新增结果确认窗口时复用 `feedbackStore.show(view, meta)` 即可，不要写浏览器原生弹窗。

---

## 七、已为测试/运行对后端做的改动（非业务代码）

- `lips/db_conn.py`：`create_pool(...)` 带 `allow_public_key_retrieval=True`（MySQL 8+ `caching_sha2_password` 非 TLS 认证需要）。
- `run.py`：`CORSMiddleware allow_origins=["*"]`（开发期跨端口调试需要，上线前必须收紧）；静态托管 `f/dist` + SPA catch-all 回退。
- 注意：当前 `lips/logger.py` 使用 `enqueue=True`（多进程日志队列），在受限沙箱中启动后端可能因无法创建命名管道而失败；需要正常权限启动服务，这不是前端问题。

---

## 八、长期运营约定（给后续所有 agent）

1. **先读本文件再动手**，确认改动落在哪一层，不要在 view 里堆业务逻辑。
2. **改完必须同步本文件**：目录树、对照表、契约与状态语义、已知缺口是交接的生命线。
3. **接口契约以实测为准**，发现新差异追加到第六节。
4. **反馈约定**：非流式接口响应统一走 `feedbackStore.show()`；认证结果用独立「确定」窗口（`confirmText:"确定"`、`dismissible:false`、`showDetails:false`、`onConfirm`）；流式聊天成功在气泡内渲染，错误/异常走弹窗或气泡内错误行。**禁止使用浏览器原生 `alert / confirm / prompt`**。
5. **类型不放松**：`strict: true` 不允许改回 `false`，不许大面积 `any`。`npm run build` 必须零错误。
6. **样式只加不散**：颜色一律走 `tokens.css` 变量；组件样式用 `<style scoped>`。
7. **命名约定**：
   - 组件 `PascalCase.vue`，通用组件前缀 `Base`
   - 组合式函数 `useXxx.ts`
   - store 用 `useXxxStore`，文件小写
   - 文件顶部保留「文件 / 分块 / 职责」三行注释头
8. **敏感信息不进代码**：密钥走 `.env`（已 gitignore），前端不得硬编码任何密钥；不要在前端打印 token。
9. **上线前清单**：
   - 收紧 CORS `allow_origins` 为具体来源
   - 关闭生产 sourcemap（`vite.config.ts` 已按 mode 自动处理）
   - 若聊天独立端口：`VITE_CHAT_API_BASE` 配好并检查 CORS
   - `/logout-all` 若要挂 UI，补按钮与二次确认
   - 明确是否要把聊天记录从 localStorage 迁到后端 `chat_msg_store`
10. **不要引入 UI 组件库**，除非有明确任务要求；保持自建组件层的样式可控性。

---

## 九、移动端适配（响应式约定）

目标：手机浏览器渲染不崩溃，同时**不改动宽屏 PC 的渲染结果**。所有移动端新增/覆盖规则都放在只对窄屏或触屏生效的媒体查询里；宽屏桌面不会命中。

### 断点

| 断点 | 生效范围 | 变化 |
|---|---|---|
| `max-width: 860px` | 聊天主界面、侧边栏、消息、输入框、底部安全区 | 侧边栏改为抽屉（`.sidebar` fixed + `translateX(-100%)`），主区域单列；header/footer 加 `env(safe-area-inset-*)` 内边距；按钮触控尺寸改为 40px；消息气泡改为 84% 宽度并允许长文本/行内代码换行 |
| `max-width: 760px` | 登录/注册页 | 隐藏品牌区，卡片单列；`auth-shell` 使用 `100dvh` 与安全区内边距 |
| `max-width: 600px` | 响应弹窗 | 弹窗内边距、最大高度收紧为 `calc(100dvh - 24px)`，内部可滚动 |
| `(hover: none) and (pointer: coarse)` | 触屏设备（不受宽度限制） | 输入框/文本域 `font-size: 16px`，避免 iOS Safari 聚焦时自动放大页面 |

### 关键实现

- `index.html`：`viewport` 增加 `viewport-fit=cover, interactive-widget=resizes-content`（宽屏桌面无影响）。
- `src/composables/useAppViewport.ts`：仅在 `max-width: 860px` 时把 `visualViewport.height` 写入根元素 `--app-height`，处理手机软键盘弹起、地址栏收起导致 `100dvh` 与真实可视高度不一致的问题；宽屏桌面会移除该变量，保持原有 `100dvh/100vh` 规则。JS 断点常量 `MOBILE_BREAKPOINT` 须与 CSS 断点保持一致。
- `ChatView.vue`：移动端 `.chat-view { height: var(--app-height, 100dvh) }`；header/footer 使用 `env(safe-area-inset-*)`；侧边栏抽屉打开时显示遮罩，`ChatSidebar` 的关闭按钮在移动端显示并扩大触控区域。
- `ChatMessageItem.vue` / `ChatMessageList.vue`：移动端加大气泡可用宽度（84%），对长 URL、行内代码使用 `overflow-wrap: anywhere`；代码块保持内部横向滚动不撑破气泡；消息区/侧边栏滚动加 `overscroll-behavior: contain` 与惯性滚动。
- `ChatComposer.vue`：移动端输入框 16px（防 iOS 缩放）、发送/停止按钮 40px；手机端提示改为短文案，桌面端原提示保持不变；`enterkeyhint="send"` 改善手机键盘动作。
- `BaseField.vue`：移动端输入框 16px（防 iOS 缩放），其它桌面样式不变。
- `FeedbackModal.vue`：弹窗打开时锁定 body 滚动，关闭/卸载时恢复；移动端弹窗高度/内边距收紧。
- `src/styles/base.css`：移动端专用基础规则（`text-size-adjust`、`overflow-x: hidden`、去除点击高亮、`touch-action: manipulation`），仅窄屏或触屏命中。
- `AuthView.vue`：≤760px 时卡片单列、使用 `100dvh` 与安全区内边距。

### 验证记录

用无头 Edge（CDP 设备模拟）在 `390×844` 与 `320×568` 视口实测：
- 登录页、聊天页、侧边栏抽屉、登录失败弹窗均无横向溢出：`document.documentElement.scrollWidth === window.innerWidth`。
- `--app-height` 在窄屏下分别等于 `844px` / `568px`，随设备视口变化；桌面宽屏时为空（不写入）。
- 输入框字号在手机视口为 `16px`，宽屏桌面为 `15px / 14.5px`（未变）。
- 桌面 `1600×900` 回归：`gridTemplateColumns` 仍为 `288px 1312px`，`chat-header__menu` 隐藏、`chat-header__greeting` 显示、桌面提示显示、手机提示隐藏，侧边栏 `transform: none`。
- 移动端登录失败弹窗：`320×568` 下弹窗宽 296px，完整落在视口内；打开时 `body.style.overflow = 'hidden'`。

后续新增移动端规则时：
1. 只写在 `@media (max-width: ...)` 或 `@media (hover: none) and (pointer: coarse)` 中，不要修改宽屏默认规则。
2. 新增 JS 视口相关逻辑时复用 `MOBILE_BREAKPOINT`，不要另写断点数值。
3. 注意 iOS 输入框字号必须 ≥16px，否则聚焦会触发页面自动缩放。
4. 在 320px 宽度下检查 `scrollWidth` 与弹窗/抽屉宽度，避免固定像素撑破布局。

---

## 十、已知未做（后续层级的入口）

以下**当前故意不做**，接手时不要误以为是缺陷：

- 登录历史全量渲染，没有分页/按会话分组；主会话以服务端历史为准，本地未同步的消息（如停止生成/失败的回答）会在下次登录时被覆盖。
- 「新建会话」只在浏览器本地保存，后端不区分 `session_id`，重新登录后这些消息会合并进主会话。
- 没有「重试上一条」「编辑消息」「重新生成」按钮（停止/中断后保留文字，需重新输入）。
- 没有「记住我」「忘记密码」「验证码」；`/logout-all` 只有 API 封装，没有界面入口。
- 没有多语言、暗色主题（令牌已就绪，加 `[data-theme="dark"]` 覆盖变量即可）。
- 没有单元测试 / E2E；验证方式为浏览器手测。
- Markdown 不支持表格、图片、链接、删除线等扩展语法。
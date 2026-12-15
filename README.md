# 接口文档

## 一 全局信息

### 1. 基础信息
    - **Base URL**: `http://127.0.0.1:8000/home`
    - **数据交互格式**: `application/json`(UTF-8)
    - **鉴权方式**: Bearer Token (在 HTTP Header 的 `Authorization` 字段携带)

### 2. 数据库源码
```
CREATE DATABASE `project_two`
DEFAULT CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE `project_two`;

CREATE TABLE `app_user` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `username` VARCHAR(64) NOT NULL,
    `password` VARCHAR(255) NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `chat_msg_store` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `session_id` VARCHAR(128) NOT NULL,
    `msg` LONGTEXT NOT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_user_session` (`user_id`,`session_id`),
    CONSTRAINT `fk_chat_user` FOREIGN KEY (`user_id`) REFERENCES `app_user` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

### 3. 状态码解析

    非流式接口的错误响应统一为 {"detail": "<错误描述>"} 结构，由 FastAPI 的 HTTPException 体系渲染。
    流式接口（/main_chat）的 HTTP 200 只表示鉴权和参数校验通过；之后发生的模型或传输错误改为推送 SSE app_error 事件（data 为错误字典），详见第 6 节。
    服务端内部异常不会回显到 detail 中，仅记录于日志（可按 X-Request-ID 追踪）。

    200 --> 请求成功
    201 --> 资源创建成功（注册时用户信息写入）
    400 --> 客户端参数错误
            登录：用户名或密码错误
            注册：用户名已被抢注（并发注册时的唯一键冲突）
    401 --> 未登录或登录凭证失效
            未携带 Authorization 头 / 令牌格式错误 / 令牌不存在或已过期 / 已登出
            令牌有效但用户已被删除
            响应头附带 WWW-Authenticate: Bearer
    403 --> 已登录，但未拥有访问权限（预留，当前无接口使用）
    404 --> 资源不存在
    409 --> 资源冲突（注册时用户名已存在，写前查重命中）
    422 --> 请求体格式校验失败（pydantic 拦截，如字段缺失、长度不符）
            响应体为 {"detail": [{"type","loc","msg",...}]}，结构与其它错误不同
    500 --> 服务器内部错误（数据库连接异常、写入失败、未捕获异常等）
    503 --> 依赖服务不可用（Redis 断链：鉴权校验、登录写入凭证、登出）
            此类错误表示服务暂时不可用，客户端应稍后重试，而非跳转登录页

### 4. 鉴权说明

    - 需鉴权的接口在 Header 携带：Authorization: Bearer <token>
    - token 由 /login 返回，有效期 7 天，不做滑动续期
    - 令牌失效（401）与鉴权服务故障（503）需区分处理：
      401 应引导用户重新登录，503 应提示稍后重试

## 二 业务接口信息解析

### 0. 主页面
    -接口描述: 用户访问进入主页面
    -请求路径: /home
    -请求方法: GET
    -成功响应: 
        状态码: 200
        响应体: Fileresponse("f/index.html")

### 1. 注册功能
    -接口描述: 用户通过合法字段写入用户表
    -请求路径: /register
    -请求方法: POST
    -请求参数: 
        username: string --> 必填 3~20字符长度 示例: "zhangsan"
        password: string --> 必填 至少6位字符 示例: "123456"
    -成功响应:
        状态码: HTTP 201
        响应体: {"msg": "注册成功，用户信息已写入"}
    -失败响应:
        状态码: HTTP 400/409/422/500
        解析:
            400: 用户名已被抢注（并发注册时唯一键冲突），响应体 {"detail": "用户名已被抢注，请更换重试"}
            409: 用户名已存在（写前查重命中），响应体 {"detail": "用户名已存在"}
            422: 请求体字段校验失败（username 少于 3 位或超过 20 位、password 少于 6 位）
            500: 查重或写入时数据库异常

### 2. 登录功能
    -接口描述: 用户通过已存在用户信息获取登录凭证，并返回该用户的全部会话历史
    -请求路径: /login
    -请求方法: POST
    -请求参数: 
        username: string --> 必填 示例: "zhangsan"
        password: string --> 必填 示例: "123456"
    -成功响应:
        状态码: HTTP 200
        响应体: {
            "msg": "登录成功！欢迎{username}",
            "token": "<uuid>",
            "history": [
                {"id": 1, "role": "human", "msg": "你好", "created_at": "2024-01-01T00:00:00"},
                {"id": 2, "role": "ai", "msg": "你好，有什么可以帮你？", "created_at": "2024-01-01T00:00:01"}
            ]
        }
        解析:
            history: 该用户的全部会话历史，按 id 升序排列；当前数据量小先全量返回，无记录时为空数组 []
                id: 聊天记录 id
                role: 消息角色，human 为用户消息，ai 为模型回答
                msg: 消息内容
                created_at: 创建时间字符串
    -失败响应:
        状态码: HTTP 400/422/500/503
        解析: 
            400: 用户名或密码错误（用户不存在与密码错误返回同一提示，避免枚举用户名）
            422: 请求体字段校验失败
            500: 查询用户信息或会话历史时数据库异常
            503: 登录凭证写入 Redis 失败，鉴权服务暂时不可用

### 3. 获取当前用户信息
    -接口描述: 返回当前登录用户的基本信息，用于校验登录状态
    -请求路径: /me
    -请求方法: GET
    -请求参数: 无（需鉴权）
    -成功响应:
        状态码: HTTP 200
        响应体: {"id": 1, "username": "zhangsan", "created_at": "2024-01-01T00:00:00"}
    -失败响应:
        状态码: HTTP 401/500/503
        解析:
            401: 未携带令牌、令牌无效或已过期、用户已被删除
            500: 查询用户信息时数据库异常
            503: 鉴权服务暂时不可用

### 4. 登出当前设备
    -接口描述: 吊销当前请求所携带的令牌
    -请求路径: /logout
    -请求方法: POST
    -请求参数: 无（需鉴权）
    -成功响应:
        状态码: HTTP 200
        响应体: {"msg": "已退出登录"}
    -失败响应:
        状态码: HTTP 401/503
        解析:
            401: 未携带令牌或令牌无效
            503: 鉴权服务暂时不可用

### 5. 登出全部设备
    -接口描述: 吊销该用户在所有设备上的登录凭证（改密、发现异常登录时使用）
    -请求路径: /logout-all
    -请求方法: POST
    -请求参数: 无（需鉴权）
    -成功响应:
        状态码: HTTP 200
        响应体: {"msg": "已退出全部 {n} 个登录会话"}
    -失败响应:
        状态码: HTTP 401/503
        解析:
            401: 未携带令牌或令牌无效
            503: 鉴权服务暂时不可用

### 6. 流式聊天
    -接口描述: 向主智能体发送消息，以 SSE 流式返回回答文本
    -请求路径: /main_chat
    -请求方法: POST
    -请求参数: 
        message: string --> 必填 非空字符串 示例: "你好"
        Authorization: string --> 必填 Header 鉴权 示例: "Bearer <token>"
    -成功响应:
        状态码: HTTP 200
        响应头: Content-Type: text/event-stream
        响应体: SSE 事件流，event 取值:
            token --> data={"text": "一段回答"}
            done --> data={} 表示回答正常结束
            app_error --> data={"code": "错误码", "detail": "错误描述"} 表示回答失败或中途中断，之后不再发送 done
                错误码:
                    model_unavailable --> 模型服务暂时不可用
                    empty_reply --> 模型未返回回答
                    stream_error --> 回答开始前或传输过程中发生意外异常
                    storage_error --> 回答已生成但写入聊天记录失败
        解析:
            只有收到 done 才算回答完成；收到 app_error 或连接断开且未收到 done 时按中断处理，保留已显示的文字
    -失败响应:
        状态码: HTTP 401/422/500/503
        解析:
            401: 未携带令牌或令牌无效
            422: 请求体校验失败（message 缺失或为空字符串）
            500: 读取聊天历史时数据库异常（开流前）
            503: 鉴权服务暂时不可用
        说明: 读取历史成功并开始输出后 HTTP 状态保持 200；模型调用、传输中断、入库失败等错误不改变状态码，统一通过 SSE app_error 事件返回

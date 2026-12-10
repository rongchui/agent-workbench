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
    200 --> 请求成功
    201 --> 资源创建成功（注册时用户信息写入）
    400 --> 客户端参数错误（数据约束问题以及比对错误问题）
    401 --> 未登录或登录凭证过期
    403 --> 已登录，但未拥有访问权限
    409 --> 资源冲突问题（注册时用户名被抢注）
    422 --> 格式校验问题（pydantic拦截）
    500 --> 服务器自身相关服务断链（数据库服务宕机）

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
        状态码: HTTP 400/409/500
        解析: 
            400: 参数格式错误（422拦截）或数据异常
            409: 用户名被抢注
            500: 写入数据库时异常

### 2. 登录功能
    -接口描述: 用户通过已存在用户信息获取登录凭证
    -请求路径: /login
    -请求方法: POST
    -请求参数: 
        username: string --> 必填 示例: "zhangsan"
        password: string --> 必填 示例: "123456"
    -成功响应:
        状态码: HTTP 200
        响应体: {"msg": "登录成功！欢迎{username}"}
    -失败响应:
        状态码: HTTP 400/500
        解析: 
            400: 用户名或密码错误
            500: 登录凭证缓存记录时异常

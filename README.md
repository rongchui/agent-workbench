## 环境

- Python 3.13（见 `.python-version`）
- 包管理器：uv
- 虚拟环境：`.venv`

## 常用命令

```powershell
# 激活虚拟环境（uv 已在 .venv\Scripts 中，激活后可直接用）
.\.venv\Scripts\Activate.ps1

# 安装/同步依赖（读取 pyproject.toml + uv.lock）
uv sync

# 添加依赖
uv add <package>

# 移除依赖
uv remove <package>

# 在项目环境中运行脚本
uv run python test.py

# 查看已安装包
uv pip list
```

## 自定义工具包 `lips`

`lips/` 位于项目根目录，已通过 `pyproject.toml` 注册为**可编辑安装的顶层包**，
项目内任意目录、任意脚本都能直接导入：

```python
import lips
from lips.xxx import yyy
```

**原理**：`[tool.hatch.build.targets.wheel]` 的 `packages = ["lips"]` 让 hatchling
把 `lips` 打成顶层包，`uv sync` 生成 `_editable_impl_demo.pth`（内容为项目根路径），
把它加入 `sys.path`。因此修改 `lips` 下的源码**立即生效，无需重新安装**。

**新增模块**：直接在 `lips/` 下建 `.py` 文件即可，例如 `lips/utils.py` → `from lips.utils import ...`。
若建子包，需在其中放 `__init__.py`。

**注意**：改动 `pyproject.toml` 的打包配置后，需重新执行 `uv sync`。

## 数据库源码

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

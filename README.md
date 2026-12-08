# demo

使用 [uv](https://docs.astral.sh/uv/) 管理依赖的 Python 项目。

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

## 目录结构

```
demo/
├── b/           # 后端代码
│   ├── fun/
│   │   ├── login.py
│   │   └── register.py
│   └── run.py
├── f/           # 前端/其他代码
├── test.py      # 入口测试脚本
├── pyproject.toml
├── uv.lock
└── .python-version
```

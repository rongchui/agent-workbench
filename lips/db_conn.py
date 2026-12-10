import os
from pathlib import Path

_env = Path(__file__).resolve().parent.parent / ".env"
if _env.is_file():
    for _line in _env.read_text(encoding="utf-8").splitlines():
        _line = _line.strip()
        if not _line or _line.startswith("#") or "=" not in _line:
            continue
        _k, _, _v = _line.partition("=")
        os.environ.setdefault(_k.strip(), _v.strip())

import asyncmy
import redis.asyncio as io_redis
from contextlib import asynccontextmanager
from fastapi import FastAPI,Request

@asynccontextmanager
async def lifespan(app: FastAPI):
    # 1. 启动时：创建异步连接池
    pool = await asyncmy.create_pool(
        host=os.getenv("DB_HOST"),
        port=int(os.getenv("DB_PORT", "3306")),
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        db=os.getenv("DB_NAME"),
        minsize=5,
        maxsize=20,
        autocommit=False,
        charset="utf8mb4",
        allow_public_key_retrieval=True
    )
    # 将 pool 绑定到 app.state 上，全局可用
    app.state.db_pool = pool

    redis_pool = io_redis.ConnectionPool.from_url(
        url=os.getenv("REDIS_URL"),
        decode_responses=True,
        max_connections=50
    )
    app.state.redis_pool = redis_pool

    yield
    # 2. 关闭时：释放连接池
    app.state.db_pool.close()
    await app.state.db_pool.wait_closed()
    await app.state.redis_pool.disconnect()

async def get_db_pool(request: Request) -> asyncmy.Pool:
    # 从 main.py 绑定的 app.state 中取出连接池
    return request.app.state.db_pool

async def get_redis_pool(request: Request) -> io_redis.Redis:
    return io_redis.Redis(connection_pool=request.app.state.redis_pool)
import os
from contextlib import asynccontextmanager
from typing import AsyncIterator

import asyncmy
import redis.asyncio as io_redis
from fastapi import FastAPI, Request
from loguru import logger

from lips.env import require_env


async def create_db_pool() -> asyncmy.Pool:
    return await asyncmy.create_pool(
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "3306")),
        user=require_env("DB_USER"),
        password=os.getenv("DB_PASSWORD", ""),
        db=require_env("DB_NAME"),
        minsize=5,
        maxsize=20,
        autocommit=False,
        charset="utf8mb4",
        allow_public_key_retrieval=True,
    )

def create_redis_pool() -> io_redis.ConnectionPool:
    return io_redis.ConnectionPool.from_url(
        url=os.getenv("REDIS_URL", "redis://localhost:6379/0"),
        decode_responses=True,
        max_connections=50,
    )

@asynccontextmanager
async def connection_pools(app: FastAPI) -> AsyncIterator[None]:
    app.state.db_pool = await create_db_pool()
    try:
        app.state.redis_pool = create_redis_pool()
        yield
    finally:
        logger.info("正在关闭数据库连接···")
        app.state.db_pool.close()
        await app.state.db_pool.wait_closed()
        if getattr(app.state, "redis_pool", None) is not None:
            await app.state.redis_pool.disconnect()
        logger.info("数据库已断联")

async def get_db_pool(request: Request) -> asyncmy.Pool:
    return request.app.state.db_pool


async def get_redis_pool(request: Request) -> io_redis.Redis:
    return io_redis.Redis(connection_pool=request.app.state.redis_pool)

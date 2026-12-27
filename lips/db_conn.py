import os
from contextlib import asynccontextmanager
from typing import AsyncIterator

import redis.asyncio as io_redis
from fastapi import FastAPI, Request
from loguru import logger
from psycopg_pool import AsyncConnectionPool

from lips.env import require_env


def create_db_pool() -> AsyncConnectionPool:
    return AsyncConnectionPool(
        conninfo="",
        kwargs={
            "host": os.getenv("PG_HOST", "localhost"),
            "port": int(os.getenv("PG_PORT", "5432")),
            "user": require_env("PG_USER"),
            "password": os.getenv("PG_PASSWORD", ""),
            "dbname": require_env("PG_DB"),
        },
        min_size=5,
        max_size=20,
        open=False,
    )


def create_redis_pool() -> io_redis.ConnectionPool:
    return io_redis.ConnectionPool.from_url(
        url=os.getenv("REDIS_URL", "redis://localhost:6379/0"),
        decode_responses=True,
        max_connections=50,
    )


@asynccontextmanager
async def connection_pools(app: FastAPI) -> AsyncIterator[None]:
    pool = create_db_pool()
    await pool.open()
    await pool.wait()
    app.state.db_pool = pool
    try:
        app.state.redis_pool = create_redis_pool()
        yield
    finally:
        logger.info("正在关闭数据库连接···")
        await app.state.db_pool.close()
        if getattr(app.state, "redis_pool", None) is not None:
            await app.state.redis_pool.disconnect()
        logger.info("数据库已断联")


async def get_db_pool(request: Request) -> AsyncConnectionPool:
    return request.app.state.db_pool


async def get_redis_pool(request: Request) -> io_redis.Redis:
    return io_redis.Redis(connection_pool=request.app.state.redis_pool)

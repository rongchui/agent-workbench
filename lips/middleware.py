"""应用生命周期编排与请求日志追踪中间件。

- lifespan：按顺序启停各基础组件（日志 → 数据连接），本身不包含任何连接池细节。
- logging_middleware：为每个请求注入 trace_id 并记录访问日志。
"""

import time
import uuid
from contextlib import AsyncExitStack, asynccontextmanager
from typing import AsyncIterator, Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from loguru import logger

from lips.db_conn import connection_pools
from lips.logger import setup_logging, trace_id

SKIP_LOG_PATHS = frozenset({"/health", "/favicon.ico", "/docs", "/openapi.json"})


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    setup_logging()
    logger.info("Application starting, logging initialized...")

    # 组件按注册顺序启动、按逆序关闭；AsyncExitStack 保证任一阶段失败时已启动的组件都会被回收。
    async with AsyncExitStack() as stack:
        try:
            await stack.enter_async_context(connection_pools(app))
        except Exception as e:
            logger.critical(f"数据库初始化失败：{e}")
            raise

        logger.info("应用启动完成")
        yield

    logger.info("正在刷新日志队列···")
    await logger.complete()
    logger.info("刷新成功")


async def logging_middleware(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    if request.url.path in SKIP_LOG_PATHS:
        return await call_next(request)

    request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
    token = trace_id.set(request_id)
    start_time = time.perf_counter()

    try:
        try:
            response = await call_next(request)
        except Exception as exc:
            logger.opt(exception=exc).error(f"未处理异常：{request.url.path}")
            response = JSONResponse(
                status_code=500,
                content={"detail": f"网络服务错误：{exc}"},
            )
        response.headers["X-Request-ID"] = request_id
        return response
    finally:
        elapsed_ms = (time.perf_counter() - start_time) * 1000
        status = response.status_code if "response" in locals() else 500
        logger.info(
            f"请求结束：{request.method} {request.url.path} | "
            f"status={status} | elapsed={elapsed_ms:.2f}ms"
        )
        trace_id.reset(token)


def register_middleware(app: FastAPI) -> None:
    app.middleware("http")(logging_middleware)

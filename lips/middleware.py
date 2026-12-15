
import re
import time
import uuid
from contextlib import AsyncExitStack, asynccontextmanager
from typing import AsyncIterator, Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from loguru import logger

from lips.db_conn import connection_pools
from lips.errors import is_error_logged
from lips.logger import setup_logging, trace_id

SKIP_LOG_PATHS = frozenset({"/favicon.ico", "/docs", "/redoc", "/openapi.json", "/docs/oauth2-redirect"})
SKIP_LOG_PREFIXES = ("/assets/",)
QUIET_LOG_PATHS = frozenset({"/health"})
_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def _sanitize_request_id(raw: str | None) -> str:
    """校验客户端传入的 X-Request-ID，不合法则重新生成。"""
    if raw and _REQUEST_ID_RE.match(raw):
        return raw
    return uuid.uuid4().hex[:12]


def _should_skip_log(path: str) -> bool:
    return path in SKIP_LOG_PATHS or path.startswith(SKIP_LOG_PREFIXES)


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
    path = request.url.path
    if _should_skip_log(path):
        return await call_next(request)

    request_id = _sanitize_request_id(request.headers.get("X-Request-ID"))
    token = trace_id.set(request_id)
    start_time = time.perf_counter()
    status = 500
    error_logged = False

    try:
        try:
            response = await call_next(request)
        except Exception as exc:
            logger.opt(exception=exc).error(f"未处理异常：{request.method} {path}")
            error_logged = True
            response = JSONResponse(
                status_code=500,
                content={"detail": "服务器内部错误，请稍后重试"},
            )
        response.headers["X-Request-ID"] = request_id
        status = response.status_code
        return response
    finally:
        elapsed_ms = (time.perf_counter() - start_time) * 1000

        if status >= 500 and not error_logged and not is_error_logged(request):
            logger.error(f"请求以 {status} 失败：{request.method} {path}")

        level = "DEBUG" if path in QUIET_LOG_PATHS else "INFO"
        client = request.client
        logger.log(
            level,
            f"请求结束：{request.method} {path} | "
            f"status={status} | elapsed={elapsed_ms:.2f}ms | "
            f"client={client.host if client else '-'}",
        )
        trace_id.reset(token)


def register_middleware(app: FastAPI) -> None:
    app.middleware("http")(logging_middleware)

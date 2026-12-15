"""统一错误响应构造。

所有错误一律通过 HTTPException 抛出，保证响应体格式一致为 {"detail": "..."}，
并由 FastAPI 统一渲染（包括 422 校验错误）。

原则：
- 面向用户的 detail 只描述"发生了什么"，不回显异常对象本身；
- 内部异常细节走日志（logger.exception），不进入响应体；
- 已记录过日志的错误会在 request.state 上打标记，避免中间件重复记录。
"""

from fastapi import HTTPException, Request, status
from loguru import logger

# request.state 上的标记名：表示该请求的 5xx 已由业务层记录
ERROR_LOGGED_ATTR = "_error_logged"


def mark_error_logged(request: Request | None) -> None:
    if request is not None:
        setattr(request.state, ERROR_LOGGED_ATTR, True)


def is_error_logged(request: Request | None) -> bool:
    return bool(getattr(request.state, ERROR_LOGGED_ATTR, False)) if request is not None else False


def server_error(detail: str = "服务器内部错误，请稍后重试") -> HTTPException:
    """500 的统一出口。调用方负责先把异常写进日志。"""
    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail=detail,
    )


def service_unavailable(detail: str = "服务暂时不可用，请稍后重试") -> HTTPException:
    """503：依赖的中间件（Redis 等）不可用。"""
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=detail,
    )


def log_and_server_error(exc: Exception, detail: str, request: Request | None = None) -> HTTPException:
    """记录内部异常并返回统一的 500，异常细节只进日志不进响应。"""
    logger.opt(exception=exc).error(detail)
    mark_error_logged(request)
    return server_error()
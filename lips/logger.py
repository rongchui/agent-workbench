import logging
import sys
from contextvars import ContextVar

from loguru import logger

trace_id: ContextVar[str] = ContextVar("trace_id", default="-")


def _inject_context(record) -> bool:
    record["extra"].setdefault("trace_id", trace_id.get())
    record["extra"].setdefault("service", "fastapi_app")
    return True


class InterceptHandler(logging.Handler):
    def emit(self, record: logging.LogRecord) -> None:
        try:
            level = logger.level(record.levelname).name
        except ValueError:
            level = record.levelno

        frame, depth = logging.currentframe(), 2
        while frame.f_code.co_filename == logging.__file__:
            frame = frame.f_back
            depth += 1

        logger.opt(
            depth=depth,
            exception=record.exc_info
        ).log(level, record.getMessage())

def setup_logging(log_dir: str = "logs") -> None:
    logger.remove()

    logger.add(
        sys.stderr,
        level="INFO",
        format="<green>{time:YYYY-MM-DD HH:mm:ss}</green> | "
               "<level>{level}</level> | "
               "{name}:{function}:{line} | "
               "{message}",
        backtrace=False,
        diagnose=False,
    )

    logger.add(
        f"{log_dir}/app_jsonal",
        level="INFO",
        serialize=True,
        filter=_inject_context,
        rotation="10 MB",
        retention="7 days",
        compression="gz",
        enqueue=True,
        backtrace=False,
        diagnose=False
    )

    logger.add(
        f"{log_dir}/error.jsonal",
        level="ERROR",
        serialize=True,
        filter=_inject_context,
        rotation="50 MB",
        retention="14 days",
        compression="gz",
        enqueue=True,
        backtrace=False,
        diagnose=False
    )

    logging.basicConfig(
        handlers=[InterceptHandler()],
        level=0,
        force=True
    )

    for logger_name in ["uvicorn", "uvicorn.access", "uvicorn.error"]:
        uv_logger = logging.getLogger(logger_name)
        uv_logger.handlers = [InterceptHandler()]
        uv_logger.setLevel(logging.INFO)
        uv_logger.propagate = False
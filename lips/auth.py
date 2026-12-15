"""鉴权核心：基于 Redis 不透明令牌（opaque token）的会话校验与吊销。

设计要点：
- 只依赖 lips.db_conn.get_redis_pool，不涉及连接池细节，也不进中间件。
- 鉴权通过 Depends 完成，业务函数用 `user: AuthUser = Depends(get_current_user)` 取身份。
- Redis 不可用（503）与令牌无效（401）严格区分，避免把服务故障伪装成"未登录"。
"""

from dataclasses import dataclass

import redis
import redis.asyncio as io_redis
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from loguru import logger

from lips.db_conn import get_redis_pool
from lips.errors import service_unavailable

# 令牌有效期（秒），与登录时写入的 TTL 保持单一来源
TOKEN_TTL = 7 * 24 * 60 * 60

TOKEN_KEY = "auth:token:{token}"
USER_TOKENS_KEY = "auth:user:{user_id}:tokens"


def token_key(token: str) -> str:
    return TOKEN_KEY.format(token=token)


def user_tokens_key(user_id: int) -> str:
    return USER_TOKENS_KEY.format(user_id=user_id)


@dataclass(frozen=True, slots=True)
class AuthUser:
    """鉴权通过后的身份对象，作为依赖注入给业务函数。"""

    user_id: int
    token: str


# auto_error=False：401 由我们自己返回，以便设置规范的 WWW-Authenticate 响应头。
bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(detail: str = "未登录或登录凭证已失效") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    r: io_redis.Redis = Depends(get_redis_pool),
) -> AuthUser:
    """校验 Authorization: Bearer <token>，返回当前用户身份。"""
    if credentials is None or not credentials.credentials:
        raise _unauthorized()

    token = credentials.credentials
    try:
        raw_user_id = await r.get(token_key(token))
    except redis.exceptions.RedisError as e:
        # fail-closed：缓存故障不应被当作"未登录"处理
        logger.opt(exception=e).error("鉴权时 Redis 不可用")
        raise service_unavailable("鉴权服务暂时不可用，请稍后重试")

    if raw_user_id is None:
        raise _unauthorized()

    try:
        user_id = int(raw_user_id)
    except (TypeError, ValueError):
        # 存储值被污染，按无效凭证处理
        logger.error(f"令牌 {token[:8]}... 对应的用户标识非法：{raw_user_id!r}")
        raise _unauthorized()

    return AuthUser(user_id=user_id, token=token)


async def revoke(r: io_redis.Redis, token: str, user_id: int | None = None) -> None:
    """吊销单个令牌，并同步清理反向索引。"""
    if user_id is None:
        raw = await r.get(token_key(token))
        if raw is not None:
            try:
                user_id = int(raw)
            except (TypeError, ValueError):
                user_id = None

    await r.delete(token_key(token))
    if user_id is not None:
        await r.srem(user_tokens_key(user_id), token)


async def revoke_all(r: io_redis.Redis, user_id: int) -> int:
    """吊销该用户的全部令牌，返回吊销数量。"""
    tokens = await r.smembers(user_tokens_key(user_id))
    if tokens:
        await r.delete(*[token_key(t) for t in tokens])
    await r.delete(user_tokens_key(user_id))
    return len(tokens)
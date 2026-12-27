import redis
import redis.asyncio as io_redis
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool
from fastapi import APIRouter, Depends, HTTPException, Request
from loguru import logger

from lips.auth import AuthUser, get_current_user, revoke, revoke_all
from lips.db_conn import get_db_pool, get_redis_pool
from lips.errors import log_and_server_error, service_unavailable

router = APIRouter()

AUTH_RESPONSES = {
    401: {"description": "未携带令牌、令牌无效或已过期"},
    503: {"description": "鉴权服务暂时不可用"},
}

@router.get("/me", responses={
    200: {"description": "返回当前登录用户信息"},
    **AUTH_RESPONSES,
    500: {"description": "查询用户信息时数据库异常"},
})
async def me(
    request: Request,
    user: AuthUser = Depends(get_current_user),
    pool: AsyncConnectionPool = Depends(get_db_pool),
):
    async with pool.connection() as conn:
        try:
            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    "SELECT id, username, created_at FROM app_user WHERE id = %s",
                    (user.user_id,),
                )
                row = await cur.fetchone()
        except Exception as e:
            raise log_and_server_error(e, f"查询用户信息失败：user_id={user.user_id}", request)

    if row is None:
        raise HTTPException(status_code=401, detail="用户不存在，请重新登录")

    return {
        "id": row["id"],
        "username": row["username"],
        "created_at": row["created_at"],
    }


@router.post("/logout", responses={200: {"description": "已退出登录"}, **AUTH_RESPONSES})
async def logout(
    user: AuthUser = Depends(get_current_user),
    r: io_redis.Redis = Depends(get_redis_pool),
):
    try:
        await revoke(r, user.token, user.user_id)
    except redis.exceptions.RedisError as e:
        logger.opt(exception=e).error("登出时 Redis 不可用")
        raise service_unavailable("登出失败：鉴权服务暂时不可用")
    return {"msg": "已退出登录"}


@router.post("/logout-all", responses={200: {"description": "已退出全部登录会话"}, **AUTH_RESPONSES})
async def logout_all(
    user: AuthUser = Depends(get_current_user),
    r: io_redis.Redis = Depends(get_redis_pool),
):
    try:
        count = await revoke_all(r, user.user_id)
    except redis.exceptions.RedisError as e:
        logger.opt(exception=e).error("登出全部设备时 Redis 不可用")
        raise service_unavailable("登出失败：鉴权服务暂时不可用")
    return {"msg": f"已退出全部 {count} 个登录会话"}
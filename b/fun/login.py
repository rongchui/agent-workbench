from pydantic import BaseModel, Field
import uuid

from fastapi import APIRouter,Depends,HTTPException,Request
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool
import bcrypt
import redis.asyncio as io_redis
import redis
from loguru import logger

from lips.auth import TOKEN_TTL, token_key, user_tokens_key
from lips.db_conn import get_db_pool, get_redis_pool
from lips.errors import log_and_server_error, service_unavailable


class User(BaseModel):
    username: str = Field(..., min_length=3, max_length=20)
    password: str = Field(..., min_length=6)

class DbItem(BaseModel):
    id: int
    password: str

router = APIRouter()

@router.post(
    "/login",
    status_code=200,
    responses={
        200: {"description": "登录成功，返回登录凭证与全部会话历史"},
        400: {"description": "用户名或密码错误"},
        422: {"description": "请求体校验失败"},
        500: {"description": "查询用户信息或会话历史时数据库异常"},
        503: {"description": "登录凭证写入失败，鉴权服务暂时不可用"},
    },
)
async def login(request: Request, item: User, pool: AsyncConnectionPool = Depends(get_db_pool), r: io_redis.Redis = Depends(get_redis_pool)):
    username = item.username
    password = item.password.encode("utf-8")

    async with pool.connection() as conn:
        try:
            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute("SELECT id, password FROM app_user WHERE username = %s",(username,))
                row = await cur.fetchone()
            if not row:
                raise HTTPException(status_code=400, detail="用户或密码错误")
            else:
                db_user = DbItem(id=row["id"], password=row["password"])
            if not bcrypt.checkpw(password, db_user.password.encode("utf-8")):
                raise HTTPException(status_code=400, detail="用户或密码错误")

            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    '''
                    SELECT id, role, msg, created_at
                    FROM (
                    SELECT id, role, msg, created_at
                    FROM chat_msg_store
                    WHERE user_id = %s
                    ORDER BY id DESC
                    LIMIT %s
                    ) AS t
                    ORDER BY id ASC;
                    ''',
                    (db_user.id,10)
                )
                history_rows = await cur.fetchall()
        except  HTTPException:
            raise
        except Exception as e:
            raise log_and_server_error(e, f"登录查询用户信息或会话历史失败：{username}", request)

    user_id = db_user.id
    token = str(uuid.uuid4())
    try:
        await r.set(token_key(token), user_id, ex=TOKEN_TTL)
        await r.sadd(user_tokens_key(user_id), token)
        await r.expire(user_tokens_key(user_id), TOKEN_TTL)
    except redis.exceptions.RedisError as e:
        logger.opt(exception=e).error("登录凭证写入 Redis 失败")
        raise service_unavailable("登录失败：鉴权服务暂时不可用，请稍后重试")
    history = [
        {
            "role": row["role"],
            "msg": row["msg"],
            "created_at": row["created_at"],
        }
        for row in history_rows
    ]
    return {"msg": f"登录成功！欢迎{item.username}", "token": token, "history": history}
from pydantic import BaseModel, Field

from fastapi import APIRouter,Depends,HTTPException,Request
import bcrypt
import psycopg
from psycopg.errors import UniqueViolation
from psycopg_pool import AsyncConnectionPool

from lips.db_conn import get_db_pool
from lips.errors import log_and_server_error


class User(BaseModel):
    username: str = Field(..., min_length=3, max_length=20)
    password: str = Field(..., min_length=6)

router = APIRouter()

@router.post(
    "/register",
    status_code=201,
    responses={
        201: {"description": "注册成功，用户信息已写入"},
        400: {"description": "用户名已被抢注（并发注册时唯一键冲突）"},
        409: {"description": "用户名已存在"},
        422: {"description": "请求体校验失败"},
        500: {"description": "查重或写入时数据库异常"},
    },
)
async def register(request: Request, item: User, pool: AsyncConnectionPool = Depends(get_db_pool)):
    username = item.username
    password = bcrypt.hashpw(item.password.encode("utf-8"), bcrypt.gensalt(12)).decode("utf-8")

    async with pool.connection() as conn:
        try:
            async with conn.cursor() as cursor:
                await cursor.execute("SELECT ID FROM app_user WHERE username = %s", (username,))
                if await cursor.fetchone():
                    raise HTTPException(status_code=409, detail="用户名已存在")
        except  HTTPException:
            raise
        except Exception as e:
            raise log_and_server_error(e, f"注册查重失败：{username}", request)

        try:
            async with conn.cursor() as cursor:
                await cursor.execute("INSERT INTO app_user (username, password) VALUES (%s, %s)", (username, password))
            await conn.commit()
            return {"msg": "注册成功，用户信息已写入"}
        except UniqueViolation:
            await conn.rollback()
            raise HTTPException(status_code=400, detail="用户名已被抢注，请更换重试")
        except psycopg.Error as e:
            await conn.rollback()
            raise log_and_server_error(e, f"注册写入时数据库异常：{username}", request)
        except Exception as e:
            await conn.rollback()
            raise log_and_server_error(e, f"注册写入失败：{username}", request)
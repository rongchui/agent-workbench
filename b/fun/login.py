from pydantic import BaseModel, Field
import uuid

from fastapi import APIRouter,Depends,HTTPException
from asyncmy.cursors import DictCursor
import bcrypt
import redis.asyncio as io_redis
import asyncmy
import redis

from lips.db_conn import get_db_pool, get_redis_pool


class User(BaseModel):
    username: str = Field(..., min_length=3, max_length=20)
    password: str = Field(..., min_length=6)

class DbItem(BaseModel):
    id: int
    password: str

app = APIRouter()

@app.post("/login", status_code=200)
async def login(item: User, pool: asyncmy.Pool = Depends(get_db_pool), r: io_redis.Redis = Depends(get_redis_pool)):
    username = item.username
    password = item.password.encode("utf-8")

    async with pool.acquire() as conn:
        try:
            async with conn.cursor(DictCursor) as cur:
                await cur.execute("SELECT id, password FROM app_user WHERE username = %s",(username,))
                row = await cur.fetchone()
            if not row:
                raise HTTPException(status_code=400, detail="用户或密码错误")
            else:
                db_user = DbItem(id=row["id"], password=row["password"])
            if not bcrypt.checkpw(password, db_user.password.encode("utf-8")):
                raise HTTPException(status_code=400, detail="用户或密码错误")
        except  HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"用户信息查询是数据库连接问题：{e}")

    user_id = db_user.id
    token = str(uuid.uuid4())
    try:
        await r.set(f"auth:token:{token}", user_id, ex=604800)
    except redis.exceptions.RedisError:
        raise HTTPException(status_code=500, detail="登陆失败：系统繁忙未计入登录状态")
    return {"msg": f"登录成功！欢迎{item.username}", "token": token}
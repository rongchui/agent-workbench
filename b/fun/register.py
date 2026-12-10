from pydantic import BaseModel, Field

from fastapi import APIRouter,Depends,HTTPException
import bcrypt
import asyncmy
from asyncmy.errors import IntegrityError

from lips.db_conn import get_db_pool


class User(BaseModel):
    username: str = Field(..., min_length=3, max_length=20)
    password: str = Field(..., min_length=6)

app = APIRouter()

@app.post("/register", status_code=201)
async def register(item: User, pool: asyncmy.Pool = Depends(get_db_pool)):
    username = item.username
    password = bcrypt.hashpw(item.password.encode("utf-8"), bcrypt.gensalt(12)).decode("utf-8")

    async with pool.acquire() as conn:
        try:
            async with conn.cursor() as cursor:
                await cursor.execute("SELECT ID FROM app_user WHERE username = %s", (username,))
                if await cursor.fetchone():
                    raise HTTPException(status_code=409, detail="用户名已存在")
        except  HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"信息查重时数据库连接异常：{e}")

        try:
            async with conn.cursor() as cursor:
                await cursor.execute("INSERT INTO app_user (username, password) VALUES (%s, %s)", (username, password))
            await conn.commit()
            return {"msg": "注册成功，用户信息已写入"}
        except IntegrityError as e:
            await conn.rollback()
            if e.args[0] == 1062:
                raise HTTPException(status_code=400, detail="用户名已被抢注，请更换重试")
            raise HTTPException(status_code=500, detail=f"用户信息写入时数据完整性问题：{e}")
        except Exception as e:
            await conn.rollback()
            raise HTTPException(status_code=500, detail=f"用户信息写入时数据库连接问题：{e}")
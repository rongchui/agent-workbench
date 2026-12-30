from fastapi import APIRouter, Depends
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from lips.auth import AuthUser, get_current_user
from lips.db_conn import get_db_pool
from lips.errors import server_error


router = APIRouter()

PAGE_SIZE = 6


@router.post(
    "/load",
    status_code=200,
    responses={
        200: {"description": "按倒数偏移加载更早的聊天历史"},
        401: {"description": "登录凭证无效"},
        422: {"description": "请求参数校验失败"},
        500: {"description": "查询聊天历史时数据库异常"},
        503: {"description": "鉴权服务暂时不可用"},
    },
)
async def load(
    start_num: int,
    user: AuthUser = Depends(get_current_user),
    pool: AsyncConnectionPool = Depends(get_db_pool),
):
    offset = max(start_num - 1, 0)

    try:
        async with pool.connection() as conn:
            async with conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    '''
                    SELECT id, role, msg, created_at
                    FROM chat_msg_store
                    WHERE user_id = %s
                    ORDER BY id DESC
                    OFFSET %s
                    LIMIT %s;
                    ''',
                    (user.user_id, offset, PAGE_SIZE),
                )
                rows = await cur.fetchall()
    except Exception:
        raise server_error()

    return [
        {
            "id": row["id"],
            "role": row["role"],
            "msg": row["msg"],
            "created_at": row["created_at"],
        }
        for row in rows
    ]

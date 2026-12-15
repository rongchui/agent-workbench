from typing import Annotated

from fastapi import APIRouter, Body, Depends
from fastapi.sse import EventSourceResponse, ServerSentEvent
from langchain_core.exceptions import ModelError
from langchain_core.messages import AIMessage, HumanMessage
import asyncmy
from asyncmy.cursors import DictCursor

from lips.agent_group import main_agent
from lips.auth import AuthUser, get_current_user
from lips.db_conn import get_db_pool
from lips.errors import server_error

router = APIRouter()


async def _load_history(
    user: AuthUser = Depends(get_current_user),
    pool: asyncmy.Pool = Depends(get_db_pool),
) -> list[HumanMessage | AIMessage]:
    """在开流前读取最近 10 条聊天记录；失败时返回 HTTP 500。"""
    history: list[HumanMessage | AIMessage] = []
    try:
        async with pool.acquire() as conn:
            async with conn.cursor(DictCursor) as cursor:
                await cursor.execute(
                    '''
                    SELECT role, msg
                    FROM (
                    SELECT id, role, msg
                    FROM chat_msg_store
                    WHERE user_id = %s
                    ORDER BY id DESC
                    LIMIT %s
                    ) AS t
                    ORDER BY id ASC;
                    ''',
                    (user.user_id, 10),
                )
                rows = await cursor.fetchall()
    except asyncmy.errors.Error:
        raise server_error()

    for row in rows:
        if row["role"] == "human":
            history.append(HumanMessage(content=row["msg"]))
        elif row["role"] == "ai":
            history.append(AIMessage(content=row["msg"]))
    return history


@router.post(
    "/main_chat",
    status_code=200,
    response_class=EventSourceResponse,
    responses={
        200: {"description": "SSE 事件流：token 回答文本、done 完成、app_error 失败"},
        401: {"description": "登录凭证无效"},
        422: {"description": "请求体校验失败"},
        500: {"description": "读取聊天历史时数据库异常"},
        503: {"description": "鉴权服务暂时不可用"},
    },
)
async def main_chat(
    message: Annotated[str, Body(embed=True, min_length=1)],
    user: AuthUser = Depends(get_current_user),
    pool: asyncmy.Pool = Depends(get_db_pool),
    history: list[HumanMessage | AIMessage] = Depends(_load_history),
):
    history = [*history, HumanMessage(content=message)]

    stream = main_agent.astream(
        {"messages": history},
        stream_mode="messages",
        version="v2",
    )
    sent_any = False
    answer_parts: list[str] = []
    try:
        async for part in stream:
            if part["type"] != "messages":
                continue
            token, _ = part["data"]
            if isinstance(token, AIMessage) and token.text:
                sent_any = True
                answer_parts.append(token.text)
                yield ServerSentEvent(event="token", data={"text": token.text}, retry=None)
    except ModelError:
        yield ServerSentEvent(
            event="app_error",
            data={"code": "model_unavailable", "detail": "模型服务暂时不可用，请稍后重试"},
            retry=None
        )
        return
    except Exception:
        yield ServerSentEvent(
            event="app_error",
            data={"code": "stream_error", "detail": "回答中断，请重试"},
            retry=None
        )
        return
    finally:
        if hasattr(stream, "aclose"):
            await stream.aclose()

    if not sent_any:
        yield ServerSentEvent(
            event="app_error",
            data={"code": "empty_reply", "detail": "模型未返回回答，请重试"},
            retry=None
        )
        return

    answer = "".join(answer_parts)
    try:
        async with pool.acquire() as conn:
            try:
                async with conn.cursor() as cursor:
                    await cursor.executemany(
                        "INSERT INTO chat_msg_store (user_id, role, msg) VALUES (%s, %s, %s)",
                        [
                            (user.user_id, "human", message),
                            (user.user_id, "ai", answer),
                        ],
                    )
                await conn.commit()
            except asyncmy.errors.Error:
                await conn.rollback()
                raise
    except asyncmy.errors.Error:
        yield ServerSentEvent(
            event="app_error",
            data={"code": "storage_error", "detail": "聊天记录保存失败，请稍后重试"},
            retry=None
        )
        return

    yield ServerSentEvent(event="done", data={}, retry=None)
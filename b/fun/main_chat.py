from typing import Annotated

from fastapi import APIRouter, Body, Depends
from fastapi.sse import EventSourceResponse, ServerSentEvent
from langchain_core.exceptions import ModelError
from langchain_core.messages import AIMessage, HumanMessage
from ollama import RequestError, ResponseError
import psycopg
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from lips.agent_group import main_agent, memory_agent1
from lips.auth import AuthUser, get_current_user
from lips.db_conn import get_db_pool
from lips.errors import server_error
from lips.embedding import embed_text

router = APIRouter()


async def _load_history(
    user: AuthUser = Depends(get_current_user),
    pool: AsyncConnectionPool = Depends(get_db_pool),
) -> list[HumanMessage | AIMessage]:
    history: list[HumanMessage | AIMessage] = []
    try:
        async with pool.connection() as conn:
            async with conn.cursor(row_factory=dict_row) as cursor:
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
    except psycopg.Error:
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
    pool: AsyncConnectionPool = Depends(get_db_pool),
    history: list[HumanMessage | AIMessage] = Depends(_load_history),
):
    history = [*history, HumanMessage(content=message)]

    stream = main_agent.astream(
        {"messages": history},
        config={
            "configurable": {
                "user": user,
                "pool": pool,
            }
        },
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


    if len(answer) > 400:
        try:
            result = await memory_agent1.ainvoke(
                {"messages": [HumanMessage(content=answer)]},
            )
        except ModelError:
            yield ServerSentEvent(
                event="app_error",
                data={"code": "model_unavailable", "detail": "模型服务暂时不可用，请稍后重试"},
                retry=None
            )
            return
        answer = result["messages"][-1].text or answer

    try:
        human_vector = await embed_text(message)
        ai_vector = await embed_text(answer)
    except (ModelError, RequestError, ResponseError):
        yield ServerSentEvent(
            event="app_error",
            data={"code": "model_unavailable", "detail": "模型服务暂时不可用，请稍后重试"},
            retry=None
        )
        return

    if not (human_vector and ai_vector):
        yield ServerSentEvent(
            event="app_error",
            data={"code": "model_unavailable", "detail": "模型服务暂时不可用，请稍后重试"},
            retry=None
        )
        return

    try:
        async with pool.connection() as conn:
            try:
                async with conn.cursor() as cursor:
                    await cursor.executemany(
                        "INSERT INTO chat_msg_store (user_id, role, msg, embedding) VALUES (%s, %s, %s, %s)",
                        [
                            (user.user_id, "human", message, human_vector),
                            (user.user_id, "ai", answer, ai_vector),
                        ],
                    )
                await conn.commit()
            except psycopg.Error:
                await conn.rollback()
                raise
    except psycopg.Error:
        yield ServerSentEvent(
            event="app_error",
            data={"code": "storage_error", "detail": "聊天记录保存失败，请稍后重试"},
            retry=None
        )
        return

    yield ServerSentEvent(event="done", data={}, retry=None)
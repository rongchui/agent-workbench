from datetime import datetime

from langchain_tavily import TavilySearch
from langchain_core.tools import tool
from langchain_core.runnables import RunnableConfig
from langgraph.types import interrupt, Command
from typing import Literal
from pydantic import BaseModel, Field, AwareDatetime

from lips.env import require_env
from lips.embedding import embed_text


#--------------------知识库检索工具-------------------->
require_env("TAVILY_API_KEY")

search_tool = TavilySearch(
    max_results=5,
    topic="general",
    search_depth="basic"
)

#--------------------记忆库检索工具-------------------->
class MemorySearchInput(BaseModel):
    mode: Literal["organize", "continuous"] = Field(description="organize:组合式非连续查询, continuous:相邻查询")
    query: str | None = Field(default=None, description="检索提示")
    start_time: AwareDatetime | None = Field(default=None, description="时间跨度头，如 2025-05-01T00:00:00")
    end_time: AwareDatetime | None = Field(default=None, description="时间跨度尾，如 2025-06-01T00:00:00")

@tool(args_schema=MemorySearchInput)
async def memory(
        mode,
        config: RunnableConfig,
        query: str | None = None,
        start_time: AwareDatetime | None = None,
        end_time: AwareDatetime | None = None,
):
    """
    查询当前用户的历史记忆片段，用于回忆之前的对话或按时间、语义检索记录。

    什么时候使用：
        - organize：需要按自然语言语义检索相似历史、按时间区间查询历史，或同时按文本和时间过滤时使用；query、start_time、end_time 至少提供一个。
        - continuous：需要查看某条已有原文前后的相邻对话时使用；query 传那条原文，会返回以它为中心、最多 10 条的相邻对话，不能同时传 start_time、end_time。

    返回：
        {"status": "查询成功" | "查询失败", "detail": ...}
        detail 为当前用户的消息记录列表或失败原因。
    """
    user = config["configurable"]["user"]
    pool = config["configurable"]["pool"]
    if mode == "organize":
        if not start_time:
            start_time = datetime(1970, 1, 1, 0, 0, 0)
        if not end_time:
            end_time = datetime(9999, 1, 1, 0, 0, 0)
        if not query and not start_time and not end_time:
            return {"status": "查询失败", "detail": "参数非法"}
        if query:
            try:
                query = await embed_text(query)
            except Exception:
                return {"status": "查询失败", "detail": "语义向量化失败，请稍后再试"}

            try:
                async with pool.connection() as conn:
                    async with conn.cursor() as cursor:
                        await cursor.execute(
                            '''
                            SELECT id, role, msg, 1 - (embedding <=> %s::vector) AS similarity
                            FROM chat_msg_store
                            WHERE user_id = %s AND created_at between %s AND %s
                            ORDER BY embedding <=> %s::vector
                            LIMIT %s;
                            ''',
                            (query, user.user_id, start_time, end_time, query, 10)
                        )
                        rows = await cursor.fetchall()
                        return {"status": "查询成功", "detail": rows}
            except Exception:
                return {"status": "查询失败", "detail": "记忆服务停摆，想不起来了，请稍后重试"}

        else:
            try:
                async with pool.connection() as conn:
                    async with conn.cursor() as cursor:
                        await cursor.execute(
                            '''
                            SELECT id, role, msg
                            FROM chat_msg_store
                            WHERE user_id = %s AND created_at between %s AND %s
                            ORDER BY created_at ASC
                            LIMIT %s;
                            ''',
                            (user.user_id, start_time, end_time, query, 10)
                        )
                        rows = await cursor.fetchall()
                        return {"status": "查询成功", "detail": rows}
            except Exception:
                return {"status": "查询失败", "detail": "记忆服务停摆，想不起来了，请稍后重试"}

    else:
        try:
            async with pool.connection() as conn:
                async with conn.cursor() as cursor:
                    await cursor.execute(
                        '''
                        WITH center AS (
                            SELECT id
                            FROM chat_msg_store
                            WHERE user_id = %s
                              AND msg = %s
                            ORDER BY id DESC
                            LIMIT 1
                        ),
                        before AS (
                            SELECT id, role, msg, created_at
                            FROM chat_msg_store
                            WHERE user_id = %s
                              AND id < (SELECT id FROM center)
                            ORDER BY id DESC
                            LIMIT 5
                        ),
                        after AS (
                            SELECT id, role, msg, created_at
                            FROM chat_msg_store
                            WHERE user_id = %s
                              AND id > (SELECT id FROM center)
                            ORDER BY id ASC
                            LIMIT 4
                        ),
                        center_row AS (
                            SELECT c.id, c.role, c.msg, c.created_at
                            FROM chat_msg_store c
                            JOIN center ce ON c.id = ce.id
                        )
                        SELECT id, role, msg, created_at
                        FROM (
                            SELECT * FROM before
                            UNION ALL
                            SELECT * FROM center_row
                            UNION ALL
                            SELECT * FROM after
                        ) AS t
                        ORDER BY id ASC;
                        ''',
                        (user.user_id, query, user.user_id, user.user_id)
                    )
                    rows = await cursor.fetchall()
                    return {"status": "查询成功", "detail": rows}
        except Exception:
            return {"status": "查询失败", "detail": "记忆服务停摆，想不起来了，请稍后重试"}

#--------------------获取当前时间工具-------------------->
@tool
async def get_current_time():
    """
    返回当前时间
    """
    return datetime.now()

#--------------------设定计时器任务-------------------->
class SetTimerInput(BaseModel):
    tools_set: Literal["boos直聘"] = Field(description="工作对象域，已接入MCP：boos直聘")
    description: str = Field(description="任务具体描述")
    run_at: AwareDatetime = Field(description="脚本激发时间点")

@tool(args_schema=SetTimerInput)
async def set_timer_task(
        config: RunnableConfig,
        tools_set,
        description: str,
        run_at: AwareDatetime,
):
    """
    这是设定计时器任务工具，通过描述任务，涉及工具，设置按条件唤醒的脚本

    什么时候使用：
        用户提出计时器任务帮用户创建，需要用户确认配置信息才可成功

    返回：
        状态信息，（具体日志需结合其他相关工具查询）
    """
    user_correct = interrupt({
        "任务描述": description,
        "任务时间": run_at,
        "作用对象": tools_set,
    })

    user = config["configurable"]["user"]
    pool = config["configurable"]["pool"]

    if not user_correct:
        return {"status": "创建失败", "detail": "用户拒绝了你的请求"}

    else:
        try:
            async with pool.connection() as conn:
                async with conn.cursor() as cursor:
                    await cursor.execute(
                        '''
                        INSERT INTO timer_task (user_id des tools_set run_at) VALUES (%s, %s, %s, %s)
                        '''
                    ),(user.user_id, description, tools_set, run_at)
                    await conn.commit()
                    return {"status": "创建成功", "detail": "任务创建成功，脚本具体是否被创建需结合状态查询工具获取"}
        except Exception:
            await conn.rollback()
            return {"status": "创建失败", "detail": "你的微服务智能体罢工了，请稍后重试"}


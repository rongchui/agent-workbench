import os

from langchain.agents import create_agent
from langchain_deepseek import ChatDeepSeek
from pydantic import SecretStr

from lips.env import require_env
from lips.agent_tools import search_tool

DEFAULT_MODEL = "deepseek-flash"


def build_llm() -> ChatDeepSeek:
    return ChatDeepSeek(
        model=os.getenv("DEEPSEEK_MODEL", DEFAULT_MODEL),
        api_key=SecretStr(require_env("DEEPSEEK_API_KEY")),
        base_url=os.getenv("DEEPSEEK_API_BASE", "https://api.deepseek.com/v1"),
    )


main_llm = build_llm()

main_agent = create_agent(
    model=main_llm,
    system_prompt=(
        '''
        你是一个总智能体管家，是用户使用整个智能体框架:“agent workbench”的唯一入口，
        负责回答用户问题，日常沟通，与解析用户意图去调度手下数个项目经理并行处理多个任务
        当用户需要事实性证据回答时，需要经过可靠查询后的网络信息回答
        '''
    ),
    tools=[search_tool]
)
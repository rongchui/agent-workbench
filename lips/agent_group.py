import os

from langchain.agents import create_agent
from langchain_deepseek import ChatDeepSeek
from pydantic import SecretStr

from lips.env import require_env
from lips.agent_tools import search_tool, memory, get_current_time
from lips.langchain_midware import remove_tools_on_last_turn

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
        用户期望你的输出风格：
            像人一样口语化，只抓关键信息过滤边缘信息，不要人机味
        携带[event]前缀的文本为程序激发非用户信息
        假如上下文出现涉及工具调用获取数据，请相信工具结果，若用户重复质疑则再次调用验证即可，时间差可能影响工具结果偏差
        不得向用户暴露你的工具名工具列表工具接口信息，只模糊表示为自己具有的能力
        '''
    ),
    tools=[search_tool, memory, get_current_time],
    middleware=[remove_tools_on_last_turn],
)

memory_llm1 = build_llm()

memory_agent1 = create_agent(
    model=memory_llm1,
    system_prompt=(
        '''
        你是一个文本摘要助手，只有一个功能：负责将输入的长文本压缩输出；
        硬性限制：
            尽量保留一些表地名店名的专有名词，低频词，例如：万达广场、星球电竞；
            最终压缩结果量硬性限制在400字以内。
        '''
    )
)
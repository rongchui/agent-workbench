from collections.abc import Awaitable, Callable
from typing import Any, NotRequired, TypedDict, cast

from langchain.agents.middleware import AgentMiddleware, ModelRequest, ModelResponse
from langchain_core.messages import ToolMessage


class FinalTurnState(TypedDict):
    no_tools: NotRequired[bool]


class RemoveToolsOnFinalTurn(AgentMiddleware):
    """如果上一轮是工具结果，则下一次模型调用不向模型提供工具列表。"""

    state_schema = FinalTurnState

    async def abefore_model(self, state: Any, runtime: Any) -> dict[str, Any] | None:
        messages = state.get("messages", [])
        no_tools = bool(messages and isinstance(messages[-1], ToolMessage))
        return {"no_tools": no_tools}

    async def awrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], Awaitable[ModelResponse]],
    ) -> ModelResponse:
        state = cast(dict[str, Any], request.state)
        if state.get("no_tools"):
            request = request.override(tools=[])
        return await handler(request)


remove_tools_on_last_turn = RemoveToolsOnFinalTurn()

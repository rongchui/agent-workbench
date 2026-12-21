from langchain_tavily import TavilySearch

from lips.env import require_env

require_env("TAVILY_API_KEY")

search_tool = TavilySearch(
    max_results=5,
    topic="general",
    search_depth="basic"
)

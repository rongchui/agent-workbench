import os

from ollama import AsyncClient

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434")
EMBED_MODEL = os.getenv("EMBED_MODEL", "qwen3-embedding:0.6b")

ollama_client = AsyncClient(host=OLLAMA_BASE_URL)


async def embed_text(text: str) -> list[float]:
    response = await ollama_client.embed(
        model=EMBED_MODEL,
        input=text,
    )
    return list(response.embeddings[0])
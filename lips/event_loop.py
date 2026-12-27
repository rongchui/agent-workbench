import asyncio
import sys


def selector_event_loop() -> asyncio.AbstractEventLoop:
    """Create an event loop compatible with psycopg async on Windows.

    psycopg 3 async connections cannot run on Windows' default ProactorEventLoop;
    uvicorn must therefore be started with this loop factory on Windows.
    """
    if sys.platform == "win32":
        return asyncio.SelectorEventLoop()
    return asyncio.new_event_loop()
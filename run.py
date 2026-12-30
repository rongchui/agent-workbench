import pathlib

import fastapi
import uvicorn
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from b.fun.login import router as b_login
from b.fun.register import router as b_register
from b.fun.logout import router as b_user
from b.fun.main_chat import router as b_chat
from b.fun.load import router as b_load
from lips.middleware import lifespan, register_middleware
from lips.routers import protected, public

DIST = pathlib.Path("f/dist")

app = fastapi.FastAPI(lifespan=lifespan)
register_middleware(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

public.include_router(b_register)
public.include_router(b_login)

protected.include_router(b_user)
protected.include_router(b_chat)
protected.include_router(b_load)

app.include_router(public)
app.include_router(protected)

app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

@app.get("/{full_path:path}", responses={200: {"description": "返回前端页面或静态文件"}})
async def spa(full_path: str):
    candidate = (DIST / full_path).resolve()
    if full_path and candidate.is_file() and candidate.is_relative_to(DIST.resolve()):
        return fastapi.responses.FileResponse(candidate)
    return fastapi.responses.FileResponse(DIST / "index.html")

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000, loop="lips.event_loop:selector_event_loop")

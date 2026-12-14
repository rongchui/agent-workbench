import pathlib

import fastapi
import uvicorn
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from b.fun.register import app as b_register
from b.fun.login import app as b_login
from lips.middleware import lifespan, register_middleware

DIST = pathlib.Path("f/dist")

app = fastapi.FastAPI(lifespan=lifespan)
register_middleware(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(b_register)
app.include_router(b_login)

app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

@app.get("/{full_path:path}")
async def spa(full_path: str):
    candidate = (DIST / full_path).resolve()
    if full_path and candidate.is_file() and candidate.is_relative_to(DIST.resolve()):
        return fastapi.responses.FileResponse(candidate)
    return fastapi.responses.FileResponse(DIST / "index.html")

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)

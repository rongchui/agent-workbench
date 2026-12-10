import fastapi
import uvicorn

from b.fun.register import app as b_register
from b.fun.login import app as b_login
from lips.db_conn import lifespan

app = fastapi.FastAPI(lifespan=lifespan)

app.include_router(b_register)
app.include_router(b_login)

@app.get("/home")
async def root():
    return fastapi.responses.FileResponse("f/index.html")

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)
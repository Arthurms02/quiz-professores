from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes import auth, rooms, ws


app = FastAPI(title="Quiz em Tempo Real", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth.router)
app.include_router(rooms.router)
app.include_router(ws.router)

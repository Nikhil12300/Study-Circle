from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, engine
from .routers import attendance, auth, batches, branches, faculty, fees, reports, students


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.validate()
    Base.metadata.create_all(bind=engine)  # dev convenience; use Alembic migrations in production
    yield


app = FastAPI(title="Study Circle API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth, branches, students, faculty, batches, attendance, fees, reports):
    app.include_router(r.router, prefix="/api")


@app.get("/api/health", tags=["meta"])
def health():
    return {"status": "ok"}

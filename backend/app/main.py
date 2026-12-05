from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    alerts,
    analytics,
    audit_logs,
    auth,
    dashboard,
    patients,
    queue,
    rules,
    settings,
    triage,
    ws,
)
from app.core.config import get_settings
from app.core.database import Base, check_db_health, get_engine, get_session_factory, shutdown_pg
from app.db.seed import seed_database
from app.services.ml_model import load_models


def initialize_application_state() -> None:
    """Initialize PostgreSQL tables, train/load ML artifacts if missing, and seed demo data idempotently."""
    engine = get_engine()
    Base.metadata.create_all(bind=engine)
    load_models()
    session_factory = get_session_factory()
    with session_factory() as db:
        seed_database(db)


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_application_state()
    try:
        yield
    finally:
        shutdown_pg()


cfg = get_settings()
app = FastAPI(
    title=cfg.app_name,
    version=cfg.app_version,
    description="Enterprise Hospital OPD AI Triage, Emergency Safety Override, and Queue Management System",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cfg.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(patients.router)
app.include_router(triage.router)
app.include_router(queue.router)
app.include_router(alerts.router)
app.include_router(rules.router)
app.include_router(analytics.router)
app.include_router(audit_logs.router)
app.include_router(settings.router)
app.include_router(ws.router)


@app.get("/api/health")
def health_check() -> dict:
    db_status = check_db_health()
    return {
        "status": "ok" if db_status.get("connected") else "degraded",
        "app": cfg.app_name,
        "version": cfg.app_version,
        "environment": cfg.environment,
        "demo_mode": cfg.demo_mode,
        "database": db_status,
    }

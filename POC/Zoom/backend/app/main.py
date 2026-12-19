from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from collections.abc import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import __version__
from .config import DATA_DIR, get_settings
from .database import SessionLocal, init_db
from .errors import AppError
from .integrations.zoom import ZoomApiError
from .routers import meetings, system, users
from .services.users import seed_users_if_empty

settings = get_settings()

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s - %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    init_db()
    if settings.seed_sample_users:
        with SessionLocal() as db:
            seed_users_if_empty(db, DATA_DIR / "users.sample.csv")
    if settings.zoom_mock:
        _hydrate_mock_meetings()
    logger.info(
        "Zoom Integrator backend ready (mock=%s, db=%s)",
        settings.zoom_mock,
        settings.database_url,
    )
    yield


def _hydrate_mock_meetings() -> None:
    """Keep mock Zoom working for meetings already stored in SQLite after a restart."""
    from sqlalchemy import select

    from .dependencies import get_zoom_integrator
    from .models import Meeting

    integrator = get_zoom_integrator()
    ensure = getattr(integrator, "ensure_meeting", None)
    if ensure is None:
        return
    with SessionLocal() as db:
        for zoom_meeting_id in db.scalars(select(Meeting.zoom_meeting_id)).all():
            ensure(str(zoom_meeting_id))


app = FastAPI(
    title=settings.app_name,
    version=__version__,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AppError)
async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
    body: dict[str, object] = {"detail": exc.message, "code": exc.code}
    if exc.details is not None:
        body["details"] = exc.details
    return JSONResponse(status_code=exc.status_code, content=body)


@app.exception_handler(ZoomApiError)
async def handle_zoom_error(request: Request, exc: ZoomApiError) -> JSONResponse:
    logger.warning("Zoom API error: %s (code=%s)", exc.message, exc.code)
    body: dict[str, object] = {"detail": exc.message, "code": exc.code}
    if exc.tracking_id:
        body["tracking_id"] = exc.tracking_id
    if exc.details is not None:
        body["details"] = exc.details
    return JSONResponse(status_code=exc.status_code, content=body)


app.include_router(system.router)
app.include_router(users.router)
app.include_router(meetings.router)


@app.get("/", include_in_schema=False)
def root() -> dict[str, str]:
    return {"app": settings.app_name, "docs": "/docs", "health": "/api/health"}

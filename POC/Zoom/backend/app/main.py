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
from .routers import meetings, reports, system, users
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
    _close_zoom_integrator()


def create_app() -> FastAPI:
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
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "detail": exc.message,
                "code": exc.code,
                "details": exc.details,
            },
        )

    @app.exception_handler(ZoomApiError)
    async def handle_zoom_error(_request: Request, exc: ZoomApiError) -> JSONResponse:
        logger.warning("Zoom API error: %s (code=%s)", exc.message, exc.code)
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "detail": exc.message,
                "code": exc.code,
                "tracking_id": exc.tracking_id,
            },
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error")
        return JSONResponse(
            status_code=500,
            content={
                "detail": "An unexpected error occurred.",
                "code": "internal_error",
            },
        )

    app.include_router(system.router)
    app.include_router(users.router)
    app.include_router(meetings.router)
    app.include_router(reports.router)
    return app


def _hydrate_mock_meetings() -> None:
    """Load persisted meetings into the in-memory mock so links keep working."""
    from .dependencies import get_zoom_integrator
    from .models import Meeting

    integrator = get_zoom_integrator()
    if not hasattr(integrator, "ensure_meeting"):
        return
    with SessionLocal() as db:
        meeting_ids = [row[0] for row in db.query(Meeting.zoom_meeting_id).all()]
    for meeting_id in meeting_ids:
        integrator.ensure_meeting(str(meeting_id))
    if meeting_ids:
        logger.info("Loaded %s existing meeting(s) into the mock Zoom store", len(meeting_ids))


def _close_zoom_integrator() -> None:
    from .dependencies import get_zoom_integrator

    integrator = get_zoom_integrator()
    close = getattr(integrator, "close", None)
    if callable(close):
        close()


app = create_app()

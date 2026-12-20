<<<<<<< HEAD
﻿from __future__ import annotations
=======
from __future__ import annotations
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

from functools import lru_cache

from fastapi import Depends
from sqlalchemy.orm import Session

from .config import AppConfig, Settings, get_app_config, get_settings
from .database import get_db
from .integrations.zoom import MockZoomIntegrator, ZoomIntegrator
from .services.meetings import MeetingService
<<<<<<< HEAD
from .services.reports import ReportsService
=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

ZoomProvider = ZoomIntegrator | MockZoomIntegrator


@lru_cache(maxsize=1)
def get_zoom_integrator() -> ZoomProvider:
    settings = get_settings()
    if settings.zoom_mock:
        return MockZoomIntegrator()
    return ZoomIntegrator(settings)


def get_meeting_service(
    db: Session = Depends(get_db),
    integrator: ZoomProvider = Depends(get_zoom_integrator),
    settings: Settings = Depends(get_settings),
    app_config: AppConfig = Depends(get_app_config),
) -> MeetingService:
    return MeetingService(db, integrator, settings, app_config)
<<<<<<< HEAD


def get_reports_service(
    integrator: ZoomProvider = Depends(get_zoom_integrator),
) -> ReportsService:
    return ReportsService(integrator)
=======
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53

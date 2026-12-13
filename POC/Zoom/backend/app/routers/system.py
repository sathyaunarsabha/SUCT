from __future__ import annotations

from fastapi import APIRouter, Depends

from .. import __version__
from ..config import AppConfig, Settings, get_app_config, get_settings
from ..schemas import ConfigOut, HealthOut

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health", response_model=HealthOut)
def health(settings: Settings = Depends(get_settings)) -> HealthOut:
    return HealthOut(
        status="ok",
        app=settings.app_name,
        version=__version__,
        zoom_mock=settings.zoom_mock,
    )


@router.get("/config", response_model=ConfigOut)
def config(
    settings: Settings = Depends(get_settings),
    app_config: AppConfig = Depends(get_app_config),
) -> ConfigOut:
    return ConfigOut(
        zoom_mock=settings.zoom_mock,
        alias_email_domain=settings.alias_email_domain,
        meeting_defaults=app_config.meeting_defaults.model_dump(),
    )

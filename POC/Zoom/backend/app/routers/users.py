from __future__ import annotations

from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from ..config import AppConfig, Settings, get_app_config, get_settings
from ..database import get_db
from ..presenters import user_out
from ..schemas import ImportSummary, UserCreate, UserOut
from ..services.users import create_user, import_users_csv, list_users

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("", response_model=list[UserOut])
def list_all_users(
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    app_config: AppConfig = Depends(get_app_config),
) -> list[UserOut]:
    return [user_out(user, settings, app_config) for user in list_users(db, search)]


@router.post("", response_model=UserOut, status_code=201)
def add_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    app_config: AppConfig = Depends(get_app_config),
) -> UserOut:
    user = create_user(db, payload)
    return user_out(user, settings, app_config)


@router.post("/import", response_model=ImportSummary)
async def import_users(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> ImportSummary:
    content = await file.read()
    if not content:
        from ..errors import ValidationError

        raise ValidationError("The uploaded CSV file is empty.")
    return import_users_csv(db, content)

"""System endpoints: health, dashboard summary, reminders, settings, and backups."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Body, Depends

from backend.api.dependencies import AppContainer, get_container
from backend.api.schemas import BackupCreatePayload, DataImportPayload, SettingsUpdatePayload
from backend.core.exceptions import ValidationError
from backend.domain.models.attendance import Attendance
from backend.domain.models.class_model import ClassModel
from backend.domain.models.holiday import Holiday
from backend.domain.models.payment import Payment
from backend.domain.models.schedule import Schedule
from backend.domain.models.student import Student
from backend.infrastructure.storage.data_initializer import DEFAULT_SETTINGS

router = APIRouter(prefix="/api", tags=["System"])


@router.get("/health")
def health_check():
    """Health probe endpoint."""
    return {"status": "ok"}


@router.get("/dashboard/summary")
def get_dashboard_summary(container: AppContainer = Depends(get_container)):
    """Return studio KPI metrics from DashboardService."""
    container.attendance_service.auto_mark_due_attendances()
    return container.dashboard_service.get_summary()


@router.get("/reminders")
def get_reminders(container: AppContainer = Depends(get_container)):
    """Return sorted active reminders."""
    container.attendance_service.auto_mark_due_attendances()
    reminders = container.reminder_service.get_all_reminders()
    return [r.model_dump() for r in reminders]


@router.get("/settings")
def get_settings(container: AppContainer = Depends(get_container)):
    """Return current studio settings."""
    return container.app_config.get_all()


@router.put("/settings")
def update_settings(
    payload: SettingsUpdatePayload,
    container: AppContainer = Depends(get_container),
):
    """Persist updated studio settings."""
    updates = payload.model_dump(exclude_none=True)
    if updates:
        container.app_config.update(updates)
    return container.app_config.get_all()


@router.get("/backups")
def list_backups(container: AppContainer = Depends(get_container)):
    """List available JSON data backup snapshots."""
    return container.backup_manager.list_backups()


@router.post("/backups", status_code=201)
def create_backup(
    payload: Optional[BackupCreatePayload] = Body(default=None),
    container: AppContainer = Depends(get_container),
):
    """Create a manual snapshot backup of all data files."""
    reason = payload.reason.strip() if (payload and payload.reason.strip()) else "manual"
    folder = container.backup_manager.create_backup(reason=reason)
    return {
        "folder_name": folder.name,
        "path": str(folder),
        "backups": container.backup_manager.list_backups(),
    }


@router.post("/backups/{folder_name}/restore")
def restore_backup(
    folder_name: str,
    container: AppContainer = Depends(get_container),
):
    """Restore JSON data files from a backup snapshot and flush storage caches."""
    container.backup_manager.restore_backup(folder_name)
    container.storage.clear_cache()
    container.app_config._settings = container.app_config._load_settings()
    return {"status": "ok", "restored_from": folder_name}


_IMPORT_MODEL_VALIDATORS = {
    "students": Student,
    "classes": ClassModel,
    "schedules": Schedule,
    "attendances": Attendance,
    "payments": Payment,
    "holidays": Holiday,
}


@router.get("/export")
def export_all_data(container: AppContainer = Depends(get_container)):
    """Export all collections and studio settings as a portable JSON bundle."""
    return {
        "app": "DaoPiano",
        "version": 1,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "data": {
            "students": container.storage.read("students.json", default_factory=list),
            "classes": container.storage.read("classes.json", default_factory=list),
            "schedules": container.storage.read("schedules.json", default_factory=list),
            "attendances": container.storage.read("attendances.json", default_factory=list),
            "payments": container.storage.read("payments.json", default_factory=list),
            "holidays": container.storage.read("holidays.json", default_factory=list),
            "settings": container.app_config.get_all(),
        },
    }


@router.post("/import")
def import_all_data(
    payload: DataImportPayload,
    container: AppContainer = Depends(get_container),
):
    """Import a JSON backup bundle (creating a safety backup first)."""
    raw_dict = payload.model_dump()
    data_map = raw_dict["data"] if isinstance(raw_dict.get("data"), dict) else raw_dict

    recognized_keys = set(_IMPORT_MODEL_VALIDATORS.keys()) | {"settings"}
    if not any(k in data_map for k in recognized_keys):
        raise ValidationError("File JSON không chứa dữ liệu DaoPiano hợp lệ.")

    validated_collections: dict = {}
    for key, model_cls in _IMPORT_MODEL_VALIDATORS.items():
        if key not in data_map:
            continue
        items = data_map[key]
        if not isinstance(items, list):
            raise ValidationError(f"Dữ liệu '{key}' trong file JSON phải là danh sách.")
        try:
            validated_collections[key] = [
                model_cls.model_validate(item).model_dump() for item in items
            ]
        except Exception as exc:
            raise ValidationError(f"Dữ liệu '{key}' không hợp lệ: {exc}") from exc

    validated_settings = None
    if "settings" in data_map:
        settings_val = data_map["settings"]
        if not isinstance(settings_val, dict):
            raise ValidationError("Dữ liệu 'settings' trong file JSON không hợp lệ.")
        merged = DEFAULT_SETTINGS.copy()
        merged.update(settings_val)
        validated_settings = merged

    container.backup_manager.create_backup(reason="pre_import_safety")

    for key, items in validated_collections.items():
        container.storage.write(f"{key}.json", items)

    if validated_settings is not None:
        container.storage.write("settings.json", validated_settings)

    container.storage.clear_cache()
    container.app_config._settings = container.app_config._load_settings()
    return {"status": "ok"}

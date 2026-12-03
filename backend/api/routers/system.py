"""System endpoints: health, dashboard summary, reminders, settings, and backups."""

from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Body, Depends

from backend.api.dependencies import AppContainer, get_container
from backend.api.schemas import BackupCreatePayload, SettingsUpdatePayload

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

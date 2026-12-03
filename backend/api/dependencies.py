"""Dependency injection container for the FastAPI application."""

from __future__ import annotations

from dataclasses import dataclass
from fastapi import Request

from backend.infrastructure.storage.json_storage import JsonStorage
from backend.infrastructure.storage.backup_manager import BackupManager
from backend.infrastructure.repositories.json_student_repository import JsonStudentRepository
from backend.infrastructure.repositories.json_class_repository import JsonClassRepository
from backend.infrastructure.repositories.json_schedule_repository import JsonScheduleRepository
from backend.infrastructure.repositories.json_attendance_repository import JsonAttendanceRepository
from backend.infrastructure.repositories.json_payment_repository import JsonPaymentRepository
from backend.infrastructure.repositories.json_holiday_repository import JsonHolidayRepository
from backend.application.services.student_service import StudentService
from backend.application.services.class_service import ClassService
from backend.application.services.schedule_service import ScheduleService
from backend.application.services.attendance_service import AttendanceService
from backend.application.services.payment_service import PaymentService
from backend.application.services.reminder_service import ReminderService
from backend.application.services.dashboard_service import DashboardService
from backend.application.services.holiday_service import HolidayService
from backend.config.app_config import AppConfig


@dataclass
class AppContainer:
    """Holds initialized repositories, storage, config, and application services."""

    storage: JsonStorage
    app_config: AppConfig
    backup_manager: BackupManager
    student_repo: JsonStudentRepository
    class_repo: JsonClassRepository
    schedule_repo: JsonScheduleRepository
    attendance_repo: JsonAttendanceRepository
    payment_repo: JsonPaymentRepository
    holiday_repo: JsonHolidayRepository
    student_service: StudentService
    class_service: ClassService
    schedule_service: ScheduleService
    attendance_service: AttendanceService
    payment_service: PaymentService
    reminder_service: ReminderService
    dashboard_service: DashboardService
    holiday_service: HolidayService


def get_container(request: Request) -> AppContainer:
    """Retrieve the AppContainer attached to FastAPI application state."""
    return request.app.state.container

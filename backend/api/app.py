"""FastAPI application factory, exception mapping, CORS, and static SPA serving."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from backend.api.dependencies import AppContainer
from backend.api.routers import (
    attendances,
    classes,
    holidays,
    payments,
    schedules,
    students,
    system,
)
from backend.application.services.attendance_service import AttendanceService
from backend.application.services.class_service import ClassService
from backend.application.services.dashboard_service import DashboardService
from backend.application.services.holiday_service import HolidayService
from backend.application.services.payment_service import PaymentService
from backend.application.services.reminder_service import ReminderService
from backend.application.services.schedule_service import ScheduleService
from backend.application.services.student_service import StudentService
from backend.config.app_config import AppConfig
from backend.core.exceptions import (
    BusinessRuleViolationError,
    ConflictError,
    NotFoundError,
    PianoAppError,
    ScheduleConflictError,
    ValidationError,
)
from backend.infrastructure.repositories.json_attendance_repository import (
    JsonAttendanceRepository,
)
from backend.infrastructure.repositories.json_class_repository import (
    JsonClassRepository,
)
from backend.infrastructure.repositories.json_holiday_repository import (
    JsonHolidayRepository,
)
from backend.infrastructure.repositories.json_payment_repository import (
    JsonPaymentRepository,
)
from backend.infrastructure.repositories.json_schedule_repository import (
    JsonScheduleRepository,
)
from backend.infrastructure.repositories.json_student_repository import (
    JsonStudentRepository,
)
from backend.infrastructure.storage.backup_manager import BackupManager
from backend.infrastructure.storage.data_initializer import DataInitializer
from backend.infrastructure.storage.json_storage import JsonStorage

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent


def _build_container(data_dir: Path, backup_dir: Path) -> AppContainer:
    """Initialize storage, repositories, config, backup manager, and application services."""
    storage = JsonStorage(data_dir=data_dir)
    DataInitializer(storage).initialize()

    backup_manager = BackupManager(data_dir=data_dir, backup_dir=backup_dir)
    app_config = AppConfig(storage)

    student_repo = JsonStudentRepository(storage)
    class_repo = JsonClassRepository(storage)
    schedule_repo = JsonScheduleRepository(storage)
    attendance_repo = JsonAttendanceRepository(storage)
    payment_repo = JsonPaymentRepository(storage)
    holiday_repo = JsonHolidayRepository(storage)

    student_service = StudentService(student_repo, class_repo, schedule_repo)
    class_service = ClassService(class_repo, student_repo, schedule_repo)
    schedule_service = ScheduleService(
        schedule_repo, student_repo, class_repo, attendance_repo=attendance_repo
    )
    holiday_service = HolidayService(holiday_repo, schedule_repo)
    attendance_service = AttendanceService(
        attendance_repo,
        student_repo,
        schedule_repo,
        class_repo=class_repo,
        holiday_service=holiday_service,
    )
    payment_service = PaymentService(payment_repo, student_repo)
    reminder_service = ReminderService(student_repo, schedule_repo)
    dashboard_service = DashboardService(
        student_repo, class_repo, schedule_repo, payment_repo
    )

    return AppContainer(
        storage=storage,
        app_config=app_config,
        backup_manager=backup_manager,
        student_repo=student_repo,
        class_repo=class_repo,
        schedule_repo=schedule_repo,
        attendance_repo=attendance_repo,
        payment_repo=payment_repo,
        holiday_repo=holiday_repo,
        student_service=student_service,
        class_service=class_service,
        schedule_service=schedule_service,
        attendance_service=attendance_service,
        payment_service=payment_service,
        reminder_service=reminder_service,
        dashboard_service=dashboard_service,
        holiday_service=holiday_service,
    )


def _register_exception_handlers(app: FastAPI) -> None:
    """Map domain and validation exceptions to structured 4xx JSON responses."""

    @app.exception_handler(NotFoundError)
    async def handle_not_found(_request: Request, exc: NotFoundError) -> JSONResponse:
        return JSONResponse(
            status_code=404,
            content={"detail": exc.message, "code": exc.code},
        )

    @app.exception_handler(ScheduleConflictError)
    async def handle_schedule_conflict(
        _request: Request, exc: ScheduleConflictError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=409,
            content={"detail": exc.message, "code": exc.code},
        )

    @app.exception_handler(ConflictError)
    async def handle_conflict(_request: Request, exc: ConflictError) -> JSONResponse:
        return JSONResponse(
            status_code=409,
            content={"detail": exc.message, "code": exc.code},
        )

    @app.exception_handler(ValidationError)
    async def handle_validation(_request: Request, exc: ValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={"detail": exc.message, "code": exc.code},
        )

    @app.exception_handler(BusinessRuleViolationError)
    async def handle_business_rule(
        _request: Request, exc: BusinessRuleViolationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=400,
            content={"detail": exc.message, "code": exc.code},
        )

    @app.exception_handler(PianoAppError)
    async def handle_app_error(_request: Request, exc: PianoAppError) -> JSONResponse:
        return JSONResponse(
            status_code=400,
            content={"detail": exc.message, "code": exc.code},
        )

    @app.exception_handler(ValueError)
    async def handle_value_error(_request: Request, exc: ValueError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={"detail": str(exc), "code": "ValidationError"},
        )

    @app.exception_handler(RequestValidationError)
    async def handle_request_validation(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        messages = []
        for err in exc.errors():
            msg = err.get("msg", "Dữ liệu không hợp lệ")
            if msg.startswith("Value error, "):
                msg = msg[len("Value error, ") :]
            messages.append(msg)
        detail = "; ".join(dict.fromkeys(messages)) or "Dữ liệu đầu vào không hợp lệ."
        return JSONResponse(
            status_code=422,
            content={"detail": detail, "code": "ValidationError"},
        )


def create_api_app(
    data_dir: Optional[Path | str] = None,
    backup_dir: Optional[Path | str] = None,
    web_dir: Optional[Path | str] = None,
) -> FastAPI:
    """Create and configure the DaoPiano FastAPI application."""
    resolved_data = Path(
        data_dir or os.environ.get("DAO_PIANO_DATA_DIR") or (PROJECT_ROOT / "data")
    ).resolve()
    resolved_backup = Path(
        backup_dir
        or os.environ.get("DAO_PIANO_BACKUP_DIR")
        or (PROJECT_ROOT / "backups")
    ).resolve()
    resolved_web = Path(web_dir or (PROJECT_ROOT / "web")).resolve()

    app = FastAPI(
        title="DaoPiano Studio Manager API",
        version="1.0.0",
        description="REST API wrapping DaoPiano Studio business services.",
    )

    app.state.container = _build_container(resolved_data, resolved_backup)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    _register_exception_handlers(app)

    app.include_router(system.router)
    app.include_router(students.router)
    app.include_router(classes.router)
    app.include_router(schedules.router)
    app.include_router(attendances.router)
    app.include_router(payments.router)
    app.include_router(holidays.router)

    if resolved_web.exists() and resolved_web.is_dir():

        @app.get("/{full_path:path}", include_in_schema=False)
        async def serve_spa(full_path: str):
            if full_path == "api" or full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API endpoint not found")

            if full_path:
                candidate = (resolved_web / full_path).resolve()
                if candidate.is_relative_to(resolved_web) and candidate.is_file():
                    return FileResponse(candidate)

            index_file = resolved_web / "index.html"
            if index_file.is_file():
                return FileResponse(index_file)

            raise HTTPException(status_code=404, detail="Frontend index.html not found")

    return app

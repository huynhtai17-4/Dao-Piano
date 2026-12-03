"""API routers package."""

from backend.api.routers import (
    attendances,
    classes,
    holidays,
    payments,
    schedules,
    students,
    system,
)

__all__ = [
    "system",
    "students",
    "classes",
    "schedules",
    "attendances",
    "payments",
    "holidays",
]

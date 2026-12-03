"""Holiday and teacher leave management API endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from backend.api.dependencies import AppContainer, get_container
from backend.api.schemas import HolidayCreatePayload
from backend.core.dates import parse_date
from backend.core.exceptions import NotFoundError, ValidationError
from backend.core.time_utils import time_to_minutes

router = APIRouter(prefix="/api/holidays", tags=["Holidays"])


@router.get("")
def list_holidays(container: AppContainer = Depends(get_container)):
    """List all teacher/studio holidays ordered by start_date."""
    holidays = container.holiday_service.get_all_holidays()
    return [h.model_dump() for h in holidays]


@router.post("", status_code=201)
def create_holiday(
    payload: HolidayCreatePayload,
    container: AppContainer = Depends(get_container),
):
    """Create a holiday period and mark overlapping schedules as HOLIDAY."""
    s_d = parse_date(payload.start_date)
    e_d = parse_date(payload.end_date)
    if e_d < s_d:
        raise ValidationError(
            f"Ngày kết thúc ({payload.end_date}) phải sau hoặc cùng ngày với ngày bắt đầu ({payload.start_date})."
        )

    st = "00:00" if payload.is_all_day else payload.start_time
    et = "23:59" if payload.is_all_day else payload.end_time
    if not payload.is_all_day and payload.start_date == payload.end_date:
        if time_to_minutes(et) <= time_to_minutes(st):
            raise ValidationError("Giờ kết thúc phải sau giờ bắt đầu.")

    holiday = container.holiday_service.create_holiday(
        title=payload.title,
        start_date=payload.start_date,
        end_date=payload.end_date,
        start_time=st,
        end_time=et,
        is_all_day=payload.is_all_day,
    )
    return holiday.model_dump()


@router.delete("/{holiday_id}")
def delete_holiday(
    holiday_id: str,
    container: AppContainer = Depends(get_container),
):
    """Delete a holiday and restore affected HOLIDAY schedules to SCHEDULED."""
    deleted = container.holiday_service.delete_holiday(holiday_id)
    if not deleted:
        raise NotFoundError(f"Không tìm thấy lịch nghỉ ID '{holiday_id}'.")
    return {"status": "ok", "deleted_id": holiday_id}

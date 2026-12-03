"""Schedule and weekly calendar API endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, Query

from backend.api.dependencies import AppContainer, get_container
from backend.api.schemas import ScheduleCreatePayload, ScheduleUpdatePayload
from backend.application.dto.schedule_dto import ScheduleCreateDTO, ScheduleUpdateDTO
from backend.application.services.attendance_service import is_schedule_due
from backend.core.dates import (
    WEEKDAY_VN,
    format_date_display,
    format_date_iso,
    get_day_of_week_label,
    get_week_bounds,
    get_week_days,
    parse_date,
    today_str,
)
from backend.core.enums import ScheduleStatus
from backend.core.exceptions import NotFoundError, ValidationError
from backend.core.time_utils import time_to_minutes

router = APIRouter(prefix="/api/schedules", tags=["Schedules"])


@router.get("/week")
def get_week_schedules(
    target_date: Optional[str] = Query(default=None, description="YYYY-MM-DD"),
    container: AppContainer = Depends(get_container),
):
    """Return full 7-day weekly calendar payload with holidays, attendances, and student counts."""
    date_str = target_date or today_str()
    try:
        d = parse_date(date_str)
    except ValueError as exc:
        raise ValidationError(f"Ngày không hợp lệ: '{date_str}'.") from exc

    start_d, end_d = get_week_bounds(d)
    week_days = get_week_days(d)
    schedules = container.schedule_service.get_week_schedules(d)
    container.attendance_service.auto_mark_due_attendances()
    now_dt = datetime.now()

    schedules_by_date: Dict[str, List] = {}
    for s in schedules:
        schedules_by_date.setdefault(s.date, []).append(s)

    # Batch load attendances and classes
    all_attendances = container.attendance_repo.get_all()
    student_map = {st.id: st.name for st in container.student_repo.get_all(active_only=False)}
    att_by_sch: Dict[str, List[dict]] = {}
    for a in all_attendances:
        att_data = a.model_dump()
        att_data["student_name"] = student_map.get(a.student_id)
        att_data["status_display"] = a.status.display_name
        att_by_sch.setdefault(a.schedule_id, []).append(att_data)

    classes_map = {c.id: c for c in container.class_service.get_classes()}
    today_iso = today_str()

    days_payload = []
    for day_d in week_days:
        d_iso = format_date_iso(day_d)
        holiday = container.holiday_service.is_date_holiday(d_iso)
        day_events = sorted(schedules_by_date.get(d_iso, []), key=lambda ev: ev.start_time)

        enriched_events = []
        for ev in day_events:
            ev_data = ev.model_dump()
            ev_data["attendances"] = att_by_sch.get(ev.id, [])
            if ev.class_id and ev.class_id in classes_map:
                ev_data["class_student_count"] = len(classes_map[ev.class_id].student_ids)
            elif ev.student_id:
                ev_data["class_student_count"] = 1
            else:
                ev_data["class_student_count"] = 0
            ev_data["is_due"] = is_schedule_due(ev.date, ev.end_time, now=now_dt)
            enriched_events.append(ev_data)

        days_payload.append({
            "date": d_iso,
            "day_name": get_day_of_week_label(day_d, lang="en"),
            "day_label": day_d.strftime("%d/%m"),
            "weekday_vn": get_day_of_week_label(day_d, lang="vi"),
            "is_today": d_iso == today_iso,
            "holiday": holiday.model_dump() if holiday else None,
            "events": enriched_events,
        })

    return {
        "week_start": format_date_iso(start_d),
        "week_end": format_date_iso(end_d),
        "week_range_display": f"{format_date_display(start_d)} - {format_date_display(end_d)}",
        "days": days_payload,
    }


@router.get("/busy-slots")
def get_busy_slots(
    exclude_student_id: Optional[str] = Query(default=None),
    exclude_schedule_id: Optional[str] = Query(default=None),
    container: AppContainer = Depends(get_container),
):
    """Return busy time ranges grouped by weekday index ('0'..'6')."""
    by_weekday: Dict[str, List[dict]] = {str(i): [] for i in range(7)}
    seen_per_day: Dict[str, set] = {str(i): set() for i in range(7)}

    for s in container.schedule_repo.get_all():
        if s.status == ScheduleStatus.CANCELLED:
            continue
        if exclude_student_id and s.student_id == exclude_student_id:
            continue
        if exclude_schedule_id and s.id == exclude_schedule_id:
            continue
        try:
            w_key = str(parse_date(s.date).weekday())
        except Exception:
            continue

        slot_key = (s.start_time, s.end_time)
        if slot_key not in seen_per_day[w_key]:
            seen_per_day[w_key].add(slot_key)
            by_weekday[w_key].append({
                "start_time": s.start_time,
                "end_time": s.end_time,
                "lesson_title": s.lesson_title,
            })

    for w_key in by_weekday:
        by_weekday[w_key].sort(key=lambda item: item["start_time"])

    return {"by_weekday": by_weekday}


@router.get("/student/{student_id}/slots")
def get_student_recurring_slots(
    student_id: str,
    container: AppContainer = Depends(get_container),
):
    """Extract unique recurring weekly slots for a specific student."""
    container.student_service.get_student_by_id(student_id)
    schedules = container.schedule_repo.get_by_student_id(student_id)
    seen = set()
    slots = []
    for s in schedules:
        if s.status == ScheduleStatus.CANCELLED:
            continue
        try:
            w_idx = parse_date(s.date).weekday()
            key = (w_idx, s.start_time, s.end_time)
            if key not in seen:
                seen.add(key)
                slots.append({
                    "day_idx": w_idx,
                    "day_name": WEEKDAY_VN[w_idx],
                    "start_time": s.start_time,
                    "end_time": s.end_time,
                    "location": s.location or "Phòng học 1",
                })
        except Exception:
            continue

    slots.sort(key=lambda item: (item["day_idx"], item["start_time"]))
    return {"student_id": student_id, "slots": slots}


@router.post("", status_code=201)
def create_schedule(
    payload: ScheduleCreatePayload,
    container: AppContainer = Depends(get_container),
):
    """Create a new schedule session with conflict checking."""
    if not payload.lesson_title.strip():
        raise ValidationError("Tiêu đề buổi học không được để trống.")
    if time_to_minutes(payload.end_time) <= time_to_minutes(payload.start_time):
        raise ValidationError("Giờ kết thúc phải sau giờ bắt đầu.")
    if not payload.class_id and not payload.student_id:
        raise ValidationError("Vui lòng chọn ít nhất một Lớp học hoặc Học sinh.")

    created = container.schedule_service.create_schedule(
        ScheduleCreateDTO(
            class_id=payload.class_id,
            student_id=payload.student_id,
            date=payload.date,
            start_time=payload.start_time,
            end_time=payload.end_time,
            location=payload.location,
            online_url=payload.online_url,
            lesson_title=payload.lesson_title.strip(),
            color=payload.color,
        )
    )
    return created.model_dump()


@router.put("/{schedule_id}")
def update_schedule(
    schedule_id: str,
    payload: ScheduleUpdatePayload,
    container: AppContainer = Depends(get_container),
):
    """Update an existing schedule session."""
    existing = container.schedule_repo.get_by_id(schedule_id)
    if not existing:
        raise NotFoundError(f"Không tìm thấy buổi lịch ID '{schedule_id}'.")

    if not payload.lesson_title.strip():
        raise ValidationError("Tiêu đề buổi học không được để trống.")
    if time_to_minutes(payload.end_time) <= time_to_minutes(payload.start_time):
        raise ValidationError("Giờ kết thúc phải sau giờ bắt đầu.")
    if not payload.class_id and not payload.student_id:
        raise ValidationError("Vui lòng chọn ít nhất một Lớp học hoặc Học sinh.")

    updated = container.schedule_service.update_schedule(
        ScheduleUpdateDTO(
            id=schedule_id,
            class_id=payload.class_id,
            student_id=payload.student_id,
            date=payload.date,
            start_time=payload.start_time,
            end_time=payload.end_time,
            location=payload.location,
            online_url=payload.online_url,
            lesson_title=payload.lesson_title.strip(),
            status=payload.status if payload.status is not None else existing.status,
            color=payload.color,
        )
    )
    return updated.model_dump()


@router.delete("/{schedule_id}")
def delete_schedule(
    schedule_id: str,
    container: AppContainer = Depends(get_container),
):
    """Delete a schedule session (restoring original session if this was a reschedule)."""
    deleted = container.schedule_service.delete_schedule(schedule_id)
    if not deleted:
        raise NotFoundError(f"Không tìm thấy buổi lịch ID '{schedule_id}'.")
    return {"status": "ok", "deleted_id": schedule_id}

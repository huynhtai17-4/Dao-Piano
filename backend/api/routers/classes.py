"""Class management and upcoming session projection API endpoints."""

from __future__ import annotations

from datetime import timedelta
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, Query

from backend.api.dependencies import AppContainer, get_container
from backend.api.schemas import ClassCreatePayload, ClassUpdatePayload
from backend.application.dto.class_dto import ClassCreateDTO, ClassResponseDTO, ClassUpdateDTO
from backend.core.dates import (
    WEEKDAY_VN,
    format_date_display,
    format_date_iso,
    parse_date,
    today_date,
    today_str,
)
from backend.core.enums import ClassType, ScheduleStatus
from backend.core.exceptions import NotFoundError, ValidationError

router = APIRouter(prefix="/api/classes", tags=["Classes"])


def get_upcoming_sessions_for_class(schedule_repo, class_id: Optional[str], ref_date_str: str) -> List[dict]:
    """Retrieve existing or projected upcoming recurring sessions for a class."""
    if not class_id:
        return []

    try:
        ref_d = parse_date(ref_date_str)
    except Exception:
        ref_d = today_date()

    all_schs = [s for s in schedule_repo.get_by_class_id(class_id) if s.status.value != "CANCELLED"]
    sessions: List[dict] = []

    for s in all_schs:
        sessions.append({
            "date": s.date,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "location": s.location or "Phòng học 1",
            "is_persisted": True,
        })

    patterns = {
        (parse_date(s.date).weekday(), s.start_time, s.end_time, s.location or "Phòng học 1")
        for s in all_schs
    }
    if not patterns:
        patterns = {(3, "18:00", "19:30", "Phòng học 1")}

    for w_day, st, et, loc in patterns:
        for week_idx in range(9):
            diff = (w_day - ref_d.weekday()) % 7 + (week_idx * 7)
            proj_d = ref_d + timedelta(days=diff)
            sessions.append({
                "date": format_date_iso(proj_d),
                "start_time": st,
                "end_time": et,
                "location": loc,
                "is_persisted": False,
            })

    seen = set()
    deduped = []
    for s in sorted(sessions, key=lambda x: (x["date"], x["start_time"])):
        key = (s["date"], s["start_time"])
        if key not in seen:
            seen.add(key)
            s_d = parse_date(s["date"])
            s["day_name"] = WEEKDAY_VN[s_d.weekday()]
            s["date_display"] = format_date_display(s_d)
            deduped.append(s)

    today_iso = today_str()
    upcoming = [s for s in deduped if s["date"] >= ref_date_str or s["date"] >= today_iso]
    return upcoming if upcoming else deduped


def _enrich_class(
    cls_dto: ClassResponseDTO,
    container: AppContainer,
    student_names_map: Optional[Dict[str, str]] = None,
) -> dict:
    """Attach recurring_slots and student_names to a ClassResponseDTO."""
    if student_names_map is None:
        student_names_map = {
            s.id: s.name for s in container.student_repo.get_all(active_only=False)
        }
    data = cls_dto.model_dump()
    data["recurring_slots"] = container.schedule_service.get_class_recurring_slots(cls_dto.id)
    data["student_names"] = [
        student_names_map[sid] for sid in cls_dto.student_ids if sid in student_names_map
    ]
    return data


@router.get("")
def list_classes(
    class_type: Optional[ClassType] = Query(default=None),
    container: AppContainer = Depends(get_container),
):
    """List classes optionally filtered by class_type, enriched with recurring_slots and student_names."""
    classes = container.class_service.get_classes(class_type=class_type)
    student_names_map = {
        s.id: s.name for s in container.student_repo.get_all(active_only=False)
    }
    return [_enrich_class(c, container, student_names_map) for c in classes]


@router.get("/{class_id}")
def get_class(
    class_id: str,
    container: AppContainer = Depends(get_container),
):
    """Get a single enriched class by ID."""
    cls_dto = container.class_service.get_class_by_id(class_id)
    return _enrich_class(cls_dto, container)


@router.get("/{class_id}/upcoming-sessions")
def get_class_upcoming_sessions(
    class_id: str,
    ref_date: Optional[str] = Query(default=None),
    container: AppContainer = Depends(get_container),
):
    """Return existing and projected upcoming sessions for a class."""
    container.class_service.get_class_by_id(class_id)
    ref_date_str = ref_date or today_str()
    try:
        parse_date(ref_date_str)
    except ValueError as exc:
        raise ValidationError(f"Ngày tham chiếu không hợp lệ: {ref_date_str}") from exc
    return get_upcoming_sessions_for_class(container.schedule_repo, class_id, ref_date_str)


@router.post("", status_code=201)
def create_class(
    payload: ClassCreatePayload,
    container: AppContainer = Depends(get_container),
):
    """Create a new class and optionally generate 8 weeks of recurring schedules."""
    created = container.class_service.create_class(
        ClassCreateDTO(
            name=payload.name,
            class_type=payload.class_type,
            max_students=payload.max_students,
        )
    )
    if payload.recurring_slots:
        slots_dicts = [s.model_dump() for s in payload.recurring_slots]
        container.schedule_service.create_class_recurring_schedules(
            created.id, slots_dicts, num_weeks=8
        )
    refreshed = container.class_service.get_class_by_id(created.id)
    return _enrich_class(refreshed, container)


@router.put("/{class_id}")
def update_class(
    class_id: str,
    payload: ClassUpdatePayload,
    container: AppContainer = Depends(get_container),
):
    """Update a class enforcing OFFLINE restrictions and optionally replacing future SCHEDULED slots."""
    existing = container.class_service.get_class_by_id(class_id)
    name = payload.name.strip() if payload.name is not None else existing.name
    if not name:
        raise ValidationError("Tên lớp không được để trống.")
    class_type = payload.class_type if payload.class_type is not None else existing.class_type

    updated = container.class_service.update_class(
        ClassUpdateDTO(
            id=class_id,
            name=name,
            class_type=class_type,
            max_students=payload.max_students,
        )
    )

    if payload.recurring_slots is not None:
        today_s = today_str()
        for s in container.schedule_repo.get_by_class_id(class_id):
            if s.date >= today_s and s.status == ScheduleStatus.SCHEDULED:
                container.schedule_service.delete_schedule(s.id)

        if payload.recurring_slots:
            slots_dicts = [s.model_dump() for s in payload.recurring_slots]
            container.schedule_service.create_class_recurring_schedules(
                updated.id, slots_dicts, num_weeks=8
            )

    refreshed = container.class_service.get_class_by_id(updated.id)
    return _enrich_class(refreshed, container)


@router.delete("/{class_id}")
def delete_class(
    class_id: str,
    container: AppContainer = Depends(get_container),
):
    """Delete a class and cascade-remove its schedules."""
    deleted = container.class_service.delete_class(class_id)
    if not deleted:
        raise NotFoundError(f"Không tìm thấy lớp học ID '{class_id}'.")
    return {"status": "ok", "deleted_id": class_id}

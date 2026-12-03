"""Student management API endpoints."""

from __future__ import annotations

from typing import List, Optional
from fastapi import APIRouter, Depends, Query

from backend.api.dependencies import AppContainer, get_container
from backend.api.schemas import (
    AdjustLessonsPayload,
    RecurringSlotIn,
    StudentCreatePayload,
    StudentUpdatePayload,
)
from backend.application.dto.class_dto import ClassCreateDTO
from backend.application.dto.student_dto import (
    StudentCreateDTO,
    StudentResponseDTO,
    StudentUpdateDTO,
)
from backend.core.dates import parse_date, today_str
from backend.core.enums import ClassType, ScheduleStatus
from backend.core.exceptions import (
    CapacityExceededError,
    NotFoundError,
    ScheduleConflictError,
)
from backend.core.time_utils import is_time_overlap

router = APIRouter(prefix="/api/students", tags=["Students"])


def _enrich_student(dto: StudentResponseDTO, all_classes: list) -> dict:
    """Attach full enrolled class IDs and names for multi-session offline students."""
    data = dto.model_dump()
    enrolled_ids = [c.id for c in all_classes if dto.id in c.student_ids]
    enrolled_names = [c.name for c in all_classes if dto.id in c.student_ids]
    data["enrolled_class_ids"] = enrolled_ids
    data["enrolled_class_names"] = enrolled_names
    return data


def _validate_student_recurring_slots(
    container: AppContainer,
    slots: List[RecurringSlotIn],
    exclude_student_id: Optional[str] = None,
) -> None:
    """Validate recurring weekly slots against each other and existing schedules."""
    chosen: List[tuple[int, str, str]] = []
    for idx, slot in enumerate(slots):
        for prev_idx, (p_day, p_st, p_et) in enumerate(chosen):
            if p_day == slot.day_idx and is_time_overlap(slot.start_time, slot.end_time, p_st, p_et):
                raise ScheduleConflictError(
                    f"Trùng giờ giữa Buổi {prev_idx + 1} và Buổi {idx + 1} trong tuần ({slot.start_time}-{slot.end_time})."
                )
        chosen.append((slot.day_idx, slot.start_time, slot.end_time))

    all_schedules = container.schedule_repo.get_all()
    for slot in slots:
        for s in all_schedules:
            if s.status == ScheduleStatus.CANCELLED:
                continue
            if exclude_student_id and s.student_id == exclude_student_id:
                continue
            try:
                if parse_date(s.date).weekday() == slot.day_idx and is_time_overlap(
                    slot.start_time, slot.end_time, s.start_time, s.end_time
                ):
                    title = s.lesson_title or "Ca học khác"
                    raise ScheduleConflictError(
                        f"Trùng giờ với '{title}' ({s.start_time}-{s.end_time})."
                    )
            except ScheduleConflictError:
                raise
            except Exception:
                continue


def _get_or_create_personal_class(
    container: AppContainer,
    student_name: str,
    class_type: ClassType,
) -> str:
    """Reuse an empty personal class or create a new 1-on-1 / Online class for the student."""
    auto_name = f"1 Kèm 1 - {student_name}" if class_type == ClassType.ONE_ON_ONE else f"Online - {student_name}"
    existing_classes = container.class_service.get_classes(class_type=class_type)
    reusable = next((c for c in existing_classes if c.name == auto_name and len(c.student_ids) == 0), None)
    if reusable:
        return reusable.id
    created = container.class_service.create_class(
        ClassCreateDTO(name=auto_name, class_type=class_type, max_students=1)
    )
    return created.id


def _sync_student_class_rosters(
    container: AppContainer,
    student_id: str,
    target_offline_ids: Optional[set[str]] = None,
    *,
    remove_from_all: bool = False,
) -> None:
    """Sync student_id membership across class rosters (handles multi-session offline classes)."""
    for cl in container.class_repo.get_all():
        if remove_from_all:
            if student_id in cl.student_ids:
                cl.student_ids.remove(student_id)
                container.class_repo.update(cl)
            continue

        if cl.class_type != ClassType.OFFLINE:
            continue

        target_set = target_offline_ids or set()
        if cl.id in target_set and student_id not in cl.student_ids:
            cl.student_ids.append(student_id)
            container.class_repo.update(cl)
        elif cl.id not in target_set and student_id in cl.student_ids:
            cl.student_ids.remove(student_id)
            container.class_repo.update(cl)


@router.get("")
def list_students(
    active_only: bool = Query(default=True),
    class_type: Optional[ClassType] = Query(default=None),
    class_id: Optional[str] = Query(default=None),
    search_query: Optional[str] = Query(default=None),
    container: AppContainer = Depends(get_container),
):
    """List students filtered by status, class type, class ID, or search query."""
    container.attendance_service.auto_mark_due_attendances()
    students = container.student_service.get_students(
        active_only=active_only,
        class_type=class_type,
        class_id=class_id,
        search_query=search_query,
    )
    all_classes = container.class_repo.get_all()
    return [_enrich_student(s, all_classes) for s in students]


@router.get("/{student_id}")
def get_student(
    student_id: str,
    container: AppContainer = Depends(get_container),
):
    """Retrieve a single student by ID."""
    container.attendance_service.auto_mark_due_attendances()
    dto = container.student_service.get_student_by_id(student_id)
    all_classes = container.class_repo.get_all()
    return _enrich_student(dto, all_classes)


@router.post("", status_code=201)
def create_student(
    payload: StudentCreatePayload,
    container: AppContainer = Depends(get_container),
):
    """Create a student with multi-session offline enrollment or auto-created 1-on-1/Online class & schedules."""
    offline_ids = list(dict.fromkeys([cid for cid in payload.offline_class_ids if cid]))

    # 1. Validate recurring slots BEFORE creating any class or student
    if payload.class_type in (ClassType.ONE_ON_ONE, ClassType.ONLINE) and payload.recurring_slots:
        _validate_student_recurring_slots(container, payload.recurring_slots)

    # 2. Validate all offline class capacities upfront
    if payload.class_type == ClassType.OFFLINE and offline_ids:
        for cid in offline_ids:
            cl = container.class_repo.get_by_id(cid)
            if not cl:
                raise NotFoundError(f"Lớp học ID '{cid}' không tồn tại.")
            if len(cl.student_ids) >= cl.max_students:
                raise CapacityExceededError(
                    f"Lớp '{cl.name}' đã đầy sĩ số ({cl.max_students}/{cl.max_students})."
                )

    # 3. Determine primary class_id (auto-creating class for 1-on-1/Online if omitted)
    class_id = payload.class_id
    if payload.class_type == ClassType.OFFLINE and offline_ids:
        class_id = offline_ids[0]
    elif payload.class_type in (ClassType.ONE_ON_ONE, ClassType.ONLINE) and not class_id:
        class_id = _get_or_create_personal_class(container, payload.name, payload.class_type)

    created = container.student_service.create_student(
        StudentCreateDTO(
            name=payload.name,
            phone=payload.phone or "",
            date_of_birth=payload.date_of_birth or "",
            class_type=payload.class_type,
            class_id=class_id,
            remaining_lessons=payload.remaining_lessons,
            tuition_fee=payload.tuition_fee if payload.tuition_fee is not None else 0,
        )
    )

    # 4. Enroll in all selected offline classes
    if payload.class_type == ClassType.OFFLINE and offline_ids:
        for cid in offline_ids:
            cl = container.class_repo.get_by_id(cid)
            if cl and created.id not in cl.student_ids:
                cl.student_ids.append(created.id)
                container.class_repo.update(cl)

    # 5. Generate recurring weekly schedules for 1-on-1 or Online
    if payload.class_type in (ClassType.ONE_ON_ONE, ClassType.ONLINE) and payload.recurring_slots:
        slots_dicts = [s.model_dump() for s in payload.recurring_slots]
        container.schedule_service.create_student_recurring_schedules(
            created.id,
            slots_dicts,
            payload.class_type,
            num_weeks=8,
            class_id=class_id,
        )

    all_classes = container.class_repo.get_all()
    refreshed = container.student_service.get_student_by_id(created.id)
    return _enrich_student(refreshed, all_classes)


@router.put("/{student_id}")
def update_student(
    student_id: str,
    payload: StudentUpdatePayload,
    container: AppContainer = Depends(get_container),
):
    """Update student details, offline multi-class enrollments, or weekly recurring schedules."""
    existing = container.student_service.get_student_by_id(student_id)
    offline_ids = (
        list(dict.fromkeys([cid for cid in payload.offline_class_ids if cid]))
        if payload.offline_class_ids is not None
        else None
    )

    # 1. Validate recurring slots upfront if updating schedule
    if (
        payload.update_schedule
        and payload.class_type in (ClassType.ONE_ON_ONE, ClassType.ONLINE)
        and payload.recurring_slots
    ):
        _validate_student_recurring_slots(container, payload.recurring_slots, exclude_student_id=student_id)

    # 2. Validate offline class capacity upfront
    if payload.class_type == ClassType.OFFLINE and offline_ids is not None:
        for cid in offline_ids:
            cl = container.class_repo.get_by_id(cid)
            if not cl:
                raise NotFoundError(f"Lớp học ID '{cid}' không tồn tại.")
            if student_id not in cl.student_ids and len(cl.student_ids) >= cl.max_students:
                raise CapacityExceededError(
                    f"Lớp '{cl.name}' đã đầy sĩ số ({cl.max_students}/{cl.max_students})."
                )

    # 3. Resolve final class_id
    if payload.class_type == ClassType.OFFLINE and offline_ids is not None:
        final_class_id = offline_ids[0] if offline_ids else payload.class_id
    elif payload.class_type in (ClassType.ONE_ON_ONE, ClassType.ONLINE) and existing.class_type != payload.class_type:
        provided_cls = container.class_repo.get_by_id(payload.class_id) if payload.class_id else None
        if provided_cls and provided_cls.class_type == payload.class_type:
            final_class_id = provided_cls.id
        else:
            final_class_id = _get_or_create_personal_class(container, payload.name, payload.class_type)
    elif payload.class_id is not None:
        final_class_id = payload.class_id
    else:
        final_class_id = existing.class_id

    updated = container.student_service.update_student(
        StudentUpdateDTO(
            id=student_id,
            name=payload.name,
            phone=payload.phone or "",
            date_of_birth=payload.date_of_birth if payload.date_of_birth is not None else (existing.date_of_birth or ""),
            class_type=payload.class_type,
            class_id=final_class_id,
            remaining_lessons=payload.remaining_lessons,
            tuition_fee=payload.tuition_fee if payload.tuition_fee is not None else 0,
            is_active=payload.is_active,
        )
    )

    # 4. Sync offline class enrollments (including cleanup when switching away from OFFLINE)
    if payload.class_type == ClassType.OFFLINE and offline_ids is not None:
        _sync_student_class_rosters(container, student_id, target_offline_ids=set(offline_ids))
    elif payload.class_type != ClassType.OFFLINE:
        _sync_student_class_rosters(container, student_id, target_offline_ids=set())

    # 5. Recreate future SCHEDULED recurring slots if requested
    if (
        payload.update_schedule
        and payload.class_type in (ClassType.ONE_ON_ONE, ClassType.ONLINE)
        and payload.recurring_slots is not None
    ):
        today_s = today_str()
        for s in container.schedule_repo.get_by_student_id(student_id):
            if s.date >= today_s and s.status == ScheduleStatus.SCHEDULED:
                container.schedule_service.delete_schedule(s.id)

        if payload.recurring_slots:
            slots_dicts = [s.model_dump() for s in payload.recurring_slots]
            container.schedule_service.create_student_recurring_schedules(
                student_id,
                slots_dicts,
                payload.class_type,
                num_weeks=8,
                class_id=updated.class_id,
            )

    all_classes = container.class_repo.get_all()
    refreshed = container.student_service.get_student_by_id(student_id)
    return _enrich_student(refreshed, all_classes)


@router.delete("/{student_id}")
def delete_student(
    student_id: str,
    container: AppContainer = Depends(get_container),
):
    """Delete a student, remove from all class rosters, and cascade-remove individual schedules."""
    deleted = container.student_service.delete_student(student_id)
    if not deleted:
        raise NotFoundError(f"Không tìm thấy học sinh ID '{student_id}'.")
    _sync_student_class_rosters(container, student_id, remove_from_all=True)
    return {"status": "ok", "deleted_id": student_id}


@router.patch("/{student_id}/lessons")
def adjust_student_lessons(
    student_id: str,
    payload: AdjustLessonsPayload,
    container: AppContainer = Depends(get_container),
):
    """Quickly adjust remaining lessons (absolute or delta) and optionally tuition fee."""
    updated = container.student_service.adjust_remaining_lessons(
        student_id=student_id,
        value=payload.value,
        is_delta=payload.is_delta,
        tuition_fee=payload.tuition_fee,
    )
    all_classes = container.class_repo.get_all()
    return _enrich_student(updated, all_classes)

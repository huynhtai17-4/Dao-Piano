"""Attendance marking and batch class rescheduling API endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Dict, List
from fastapi import APIRouter, Depends

from backend.api.dependencies import AppContainer, get_container
from backend.api.schemas import AttendanceBatchMarkPayload, AttendanceMarkPayload
from backend.application.dto.attendance_dto import AttendanceCreateDTO
from backend.application.dto.class_dto import ClassCreateDTO
from backend.application.dto.schedule_dto import ScheduleCreateDTO
from backend.application.services.attendance_service import is_schedule_due
from backend.core.dates import format_date_display, parse_date
from backend.core.enums import AttendanceStatus, ClassType, ScheduleStatus
from backend.core.event_bus import event_bus
from backend.core.exceptions import (
    CapacityExceededError,
    NotFoundError,
    ScheduleConflictError,
    ValidationError,
)
from backend.core.time_utils import is_time_overlap, time_to_minutes
from backend.domain.models.schedule import Schedule

router = APIRouter(prefix="/api/attendances", tags=["Attendances"])


@router.get("/schedule/{schedule_id}")
def get_schedule_attendance(
    schedule_id: str,
    container: AppContainer = Depends(get_container),
):
    """Return schedule details, enrolled students paired with their attendance records, and raw records."""
    container.attendance_service.auto_mark_due_attendances()
    sch = container.schedule_repo.get_by_id(schedule_id)
    if not sch:
        raise NotFoundError(f"Không tìm thấy buổi lịch ID '{schedule_id}'.")

    sch_dto = container.schedule_service._to_response_dto(sch)
    sch_data = sch_dto.model_dump()
    sch_data["is_due"] = is_schedule_due(sch.date, sch.end_time, now=datetime.now())
    students = []

    if sch.class_id:
        try:
            cls_dto = container.class_service.get_class_by_id(sch.class_id)
            for sid in cls_dto.student_ids:
                try:
                    students.append(container.student_service.get_student_by_id(sid))
                except NotFoundError:
                    continue
        except NotFoundError:
            pass

    if not students and sch.student_id:
        try:
            students.append(container.student_service.get_student_by_id(sch.student_id))
        except NotFoundError:
            pass

    records = container.attendance_service.get_attendance_for_schedule(schedule_id)
    records_by_student = {r.student_id: r for r in records}

    return {
        "schedule": sch_data,
        "students": [
            {
                "student": st.model_dump(),
                "attendance": (
                    records_by_student[st.id].model_dump()
                    if st.id in records_by_student
                    else None
                ),
            }
            for st in students
        ],
        "records": [r.model_dump() for r in records],
    }


@router.post("/mark")
def mark_single_attendance(
    payload: AttendanceMarkPayload,
    container: AppContainer = Depends(get_container),
):
    """Mark attendance for a single student, supporting rescheduling to a new date/time."""
    orig_sch = container.schedule_repo.get_by_id(payload.schedule_id)
    if not orig_sch:
        raise NotFoundError(f"Không tìm thấy buổi lịch ID '{payload.schedule_id}'.")

    att_date = payload.attendance_date or orig_sch.date
    note = payload.note.strip()
    new_sch_dto = None

    if payload.status == AttendanceStatus.RESCHEDULED:
        if not payload.reschedule:
            raise ValidationError("Vui lòng chọn ngày và khung giờ mới khi đổi lịch.")

        new_date = payload.reschedule.date
        new_st = payload.reschedule.start_time
        new_et = payload.reschedule.end_time
        if time_to_minutes(new_et) <= time_to_minutes(new_st):
            raise ValidationError("Giờ kết thúc phải sau giờ bắt đầu.")

        # Match AttendanceDialog._check_resched_conflicts: no overlap with any non-cancelled session except orig_sch
        day_schs = container.schedule_repo.get_by_date_range(new_date, new_date)
        conflicts = [
            s
            for s in day_schs
            if s.status != ScheduleStatus.CANCELLED
            and s.id != orig_sch.id
            and is_time_overlap(new_st, new_et, s.start_time, s.end_time)
        ]
        if conflicts:
            c_desc = ", ".join(
                f"'{c.lesson_title}' ({c.start_time}-{c.end_time})" for c in conflicts[:2]
            )
            raise ScheduleConflictError(
                f"Trùng giờ với: {c_desc}! Vui lòng chọn giờ khác."
            )

        new_sch_model = Schedule(
            class_id=orig_sch.class_id,
            student_id=payload.student_id,
            date=new_date,
            start_time=new_st,
            end_time=new_et,
            location=orig_sch.location,
            online_url=orig_sch.online_url,
            lesson_title=orig_sch.lesson_title,
            color=orig_sch.color,
            original_schedule_id=orig_sch.id,
        )
        persisted_new = container.schedule_repo.create(new_sch_model)
        new_sch_dto = container.schedule_service._to_response_dto(persisted_new)
        event_bus.emit("schedules_changed", persisted_new.id)

        resched_note = f"Đổi sang ngày {format_date_display(parse_date(new_date))} ({new_st} - {new_et})"
        note = f"{resched_note}: {note}" if note else resched_note

    att_dto = container.attendance_service.mark_attendance(
        AttendanceCreateDTO(
            schedule_id=orig_sch.id,
            student_id=payload.student_id,
            attendance_date=att_date,
            status=payload.status,
            note=note,
        )
    )

    if payload.status == AttendanceStatus.RESCHEDULED and new_sch_dto is not None:
        orig_sch.status = ScheduleStatus.RESCHEDULED
        orig_sch.rescheduled_to_id = new_sch_dto.id
        container.schedule_repo.update(orig_sch)
        event_bus.emit("schedules_changed", orig_sch.id)

    return {
        "attendance": att_dto.model_dump(),
        "rescheduled_schedule": new_sch_dto.model_dump() if new_sch_dto else None,
        "original_schedule_status": orig_sch.status.value,
    }


@router.post("/mark-batch")
def mark_batch_attendance(
    payload: AttendanceBatchMarkPayload,
    container: AppContainer = Depends(get_container),
):
    """Mark attendance for an offline class roster with single-student or whole-class rescheduling."""
    orig_sch = container.schedule_repo.get_by_id(payload.schedule_id)
    if not orig_sch:
        raise NotFoundError(f"Không tìm thấy buổi lịch ID '{payload.schedule_id}'.")

    att_date = payload.attendance_date or orig_sch.date
    orig_class = (
        container.class_service.get_class_by_id(orig_sch.class_id)
        if orig_sch.class_id
        else None
    )

    # Phase 1: Validate all reschedule targets before mutating state
    for item in payload.items:
        container.student_service.get_student_by_id(item.student_id)
        if item.status != AttendanceStatus.RESCHEDULED or not item.reschedule:
            continue

        r = item.reschedule
        if time_to_minutes(r.end_time) <= time_to_minutes(r.start_time):
            raise ValidationError("Giờ kết thúc phải sau giờ bắt đầu.")

        if r.mode == "new":
            if not r.new_class_name or not r.new_class_name.strip():
                raise ValidationError("Vui lòng nhập tên cho lớp học mới.")
            day_schs = container.schedule_repo.get_by_date_range(r.date, r.date)
            for existing in day_schs:
                if existing.status != ScheduleStatus.CANCELLED and is_time_overlap(
                    r.start_time, r.end_time, existing.start_time, existing.end_time
                ):
                    c_title = existing.lesson_title or "lớp khác"
                    raise ScheduleConflictError(
                        f"Trùng lịch: Khung giờ {r.start_time}-{r.end_time} ngày {r.date} đã có '{c_title}' ({existing.start_time}-{existing.end_time})!"
                    )
        else:
            if not r.target_class_id:
                raise ValidationError("Vui lòng chọn lớp offline đích khi đổi lịch.")
            target_cls = container.class_service.get_class_by_id(r.target_class_id)
            if target_cls.id != orig_sch.class_id and target_cls.is_full:
                raise CapacityExceededError(
                    f"Lớp '{target_cls.name}' đã đầy sĩ số ({target_cls.current_student_count}/{target_cls.max_students})."
                )
            container.schedule_service.check_conflicts(
                target_date=r.date,
                start_time=r.start_time,
                end_time=r.end_time,
                student_id=item.student_id,
                class_id=None,
                ignore_schedule_id=orig_sch.id,
            )

    # Phase 2: Execute reschedules and mark attendances
    created_new_classes: Dict[tuple, tuple[str, str]] = {}
    created_schedules: set = set()
    created_new_sch_ids: List[str] = []
    marked_records: List[dict] = []

    rescheduled_items_count = sum(
        1 for it in payload.items if it.status == AttendanceStatus.RESCHEDULED and it.reschedule
    )

    for item in payload.items:
        st_dto = container.student_service.get_student_by_id(item.student_id)
        note = item.note.strip()

        if item.status == AttendanceStatus.RESCHEDULED and item.reschedule:
            r = item.reschedule
            loc = r.location or "Phòng học 1"

            if r.mode == "new":
                new_name = (r.new_class_name or "").strip()
                cls_key = (new_name, r.date, r.start_time, r.end_time)
                if cls_key not in created_new_classes:
                    max_stu = max(6, rescheduled_items_count)
                    created_cls = container.class_service.create_class(
                        ClassCreateDTO(
                            name=new_name,
                            class_type=ClassType.OFFLINE,
                            max_students=max_stu,
                        )
                    )
                    created_new_classes[cls_key] = (created_cls.id, created_cls.name)
                target_class_id, target_class_name = created_new_classes[cls_key]

                # Enroll student in the new class if not already enrolled
                cls_model = container.class_repo.get_by_id(target_class_id)
                if cls_model and item.student_id not in cls_model.student_ids:
                    cls_model.student_ids.append(item.student_id)
                    container.class_repo.update(cls_model)
            else:
                target_cls = container.class_service.get_class_by_id(r.target_class_id or "")
                target_class_id = target_cls.id
                target_class_name = target_cls.name

            resched_note = (
                f"Đổi sang lớp {target_class_name}, ngày {r.date} ({r.start_time} - {r.end_time})"
            )
            note = f"{resched_note}: {note}" if note else resched_note

            sch_key = (target_class_id, None, r.date, r.start_time, r.end_time)
            day_schs = container.schedule_repo.get_by_date_range(r.date, r.date)
            exact_session = any(
                s.class_id == target_class_id
                and s.start_time == r.start_time
                and s.end_time == r.end_time
                and s.status != ScheduleStatus.CANCELLED
                for s in day_schs
            )

            if not exact_session and sch_key not in created_schedules:
                is_single_makeup = rescheduled_items_count == 1 and (
                    orig_class is None or len(orig_class.student_ids) > 1 or r.mode == "existing"
                )
                lesson_title = (
                    f"[Học bù] {st_dto.name} - {target_class_name}"
                    if is_single_makeup
                    else f"[Đổi lịch] {target_class_name}"
                )
                new_sch = container.schedule_service.create_schedule(
                    ScheduleCreateDTO(
                        class_id=target_class_id,
                        student_id=None,
                        date=r.date,
                        start_time=r.start_time,
                        end_time=r.end_time,
                        location=loc,
                        online_url=None,
                        lesson_title=lesson_title,
                        original_schedule_id=orig_sch.id,
                    )
                )
                created_schedules.add(sch_key)
                created_new_sch_ids.append(new_sch.id)

        att_dto = container.attendance_service.mark_attendance(
            AttendanceCreateDTO(
                schedule_id=orig_sch.id,
                student_id=item.student_id,
                attendance_date=att_date,
                status=item.status,
                note=note,
            )
        )
        marked_records.append(att_dto.model_dump())

    # Phase 3: Mark original schedule RESCHEDULED if all (or single) students rescheduled
    total_students = (
        len(orig_class.student_ids) if orig_class else len(payload.items)
    )
    all_records = container.attendance_service.get_attendance_for_schedule(orig_sch.id)
    resched_count = sum(
        1 for r in all_records if r.status == AttendanceStatus.RESCHEDULED
    )
    if resched_count > 0 and (resched_count >= total_students or total_students <= 1):
        orig_sch.status = ScheduleStatus.RESCHEDULED
        if created_new_sch_ids:
            orig_sch.rescheduled_to_id = created_new_sch_ids[0]
        container.schedule_repo.update(orig_sch)
        event_bus.emit("schedules_changed", orig_sch.id)

    return {
        "marked": marked_records,
        "created_schedule_ids": created_new_sch_ids,
        "original_schedule_status": orig_sch.status.value,
    }

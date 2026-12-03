"""Attendance tracking service enforcing lesson balance invariance and idempotency."""

from __future__ import annotations
from datetime import datetime
import threading
from typing import TYPE_CHECKING, List, Optional
from backend.domain.models.attendance import Attendance
from backend.domain.repositories.attendance_repository import AttendanceRepository
from backend.domain.repositories.class_repository import ClassRepository
from backend.domain.repositories.student_repository import StudentRepository
from backend.domain.repositories.schedule_repository import ScheduleRepository
from backend.application.dto.attendance_dto import AttendanceCreateDTO, AttendanceResponseDTO
from backend.core.enums import AttendanceStatus, ScheduleStatus
from backend.core.exceptions import NotFoundError, InsufficientLessonsError
from backend.core.event_bus import event_bus

if TYPE_CHECKING:
    from backend.application.services.holiday_service import HolidayService


def is_schedule_due(
    schedule_date: str,
    end_time: str,
    now: Optional[datetime] = None,
) -> bool:
    """Return True if a schedule's end time has passed relative to `now`."""
    current = now or datetime.now()
    today_iso = current.strftime("%Y-%m-%d")
    now_hhmm = current.strftime("%H:%M")
    return (schedule_date < today_iso) or (
        schedule_date == today_iso and now_hhmm >= end_time
    )


class AttendanceService:
    """Manages attendance records and transactional remaining lesson adjustments."""

    def __init__(
        self,
        attendance_repo: AttendanceRepository,
        student_repo: StudentRepository,
        schedule_repo: ScheduleRepository,
        class_repo: Optional[ClassRepository] = None,
        holiday_service: Optional[HolidayService] = None,
    ) -> None:
        self.attendance_repo = attendance_repo
        self.student_repo = student_repo
        self.schedule_repo = schedule_repo
        self.class_repo = class_repo
        self.holiday_service = holiday_service
        self._auto_lock = threading.RLock()

    def _to_response_dto(self, a: Attendance) -> AttendanceResponseDTO:
        student = self.student_repo.get_by_id(a.student_id)
        student_name = student.name if student else None
        return AttendanceResponseDTO(
            id=a.id,
            schedule_id=a.schedule_id,
            student_id=a.student_id,
            student_name=student_name,
            attendance_date=a.attendance_date,
            status=a.status,
            status_display=a.status.display_name,
            note=a.note,
            created_at=a.created_at,
        )

    def get_attendance_for_schedule(self, schedule_id: str) -> List[AttendanceResponseDTO]:
        records = self.attendance_repo.get_by_schedule_id(schedule_id)
        return [self._to_response_dto(a) for a in records]

    def get_attendance_for_student(self, student_id: str) -> List[AttendanceResponseDTO]:
        records = self.attendance_repo.get_by_student_id(student_id)
        return [self._to_response_dto(a) for a in records]

    def mark_attendance(self, dto: AttendanceCreateDTO) -> AttendanceResponseDTO:
        """Record or update attendance with transactional lesson balance adjustments."""
        student = self.student_repo.get_by_id(dto.student_id)
        if not student:
            raise NotFoundError(f"Không tìm thấy học sinh ID '{dto.student_id}'.")

        existing = self.attendance_repo.get_by_schedule_and_student(
            schedule_id=dto.schedule_id, student_id=dto.student_id
        )

        old_status = existing.status if existing else None
        new_status = dto.status

        # Calculate exact lesson balance delta:
        # None / ABSENT / RESCHEDULED -> PRESENT  => -1
        # PRESENT -> ABSENT / RESCHEDULED         => +1 (refund)
        # PRESENT -> PRESENT                      =>  0 (idempotent, no double deduction)
        # ABSENT -> ABSENT                        =>  0
        delta = 0
        if old_status != AttendanceStatus.PRESENT and new_status == AttendanceStatus.PRESENT:
            delta = -1
        elif old_status == AttendanceStatus.PRESENT and new_status != AttendanceStatus.PRESENT:
            delta = 1

        # Check balance invariant
        if delta < 0 and student.remaining_lessons + delta < 0:
            raise InsufficientLessonsError(
                f"Học sinh '{student.name}' không còn buổi học khả dụng (số buổi hiện tại: {student.remaining_lessons}). Vui lòng nạp thêm học phí."
            )

        # Apply delta to student if changed
        if delta != 0:
            student.remaining_lessons += delta
            self.student_repo.update(student)

        # Save or update attendance entity
        if existing:
            existing.status = new_status
            existing.note = dto.note
            persisted = self.attendance_repo.update(existing)
        else:
            new_record = Attendance(
                schedule_id=dto.schedule_id,
                student_id=dto.student_id,
                attendance_date=dto.attendance_date,
                status=new_status,
                note=dto.note,
            )
            persisted = self.attendance_repo.create(new_record)

        event_bus.emit("attendance_changed", persisted.id)
        event_bus.emit("students_changed", student.id)
        return self._to_response_dto(persisted)

    def delete_attendance(self, attendance_id: str) -> bool:
        """Delete an attendance record and refund the deducted lesson if status was PRESENT."""
        record = self.attendance_repo.get_by_id(attendance_id)
        if not record:
            return False

        if record.status == AttendanceStatus.PRESENT:
            student = self.student_repo.get_by_id(record.student_id)
            if student:
                student.remaining_lessons += 1
                self.student_repo.update(student)
                event_bus.emit("students_changed", student.id)

        result = self.attendance_repo.delete(attendance_id)
        event_bus.emit("attendance_changed", attendance_id)
        return result

    def auto_mark_due_attendances(self, now: Optional[datetime] = None) -> int:
        """Automatically mark due scheduled lessons as PRESENT and deduct 1 lesson."""
        with self._auto_lock:
            current = now or datetime.now()
            all_schedules = sorted(
                self.schedule_repo.get_all(),
                key=lambda s: (s.date, s.start_time),
            )
            if not all_schedules:
                return 0

            existing_keys = {
                (a.schedule_id, a.student_id)
                for a in self.attendance_repo.get_all()
            }
            students_map = {
                st.id: st for st in self.student_repo.get_all(active_only=False)
            }
            classes_map = (
                {c.id: c for c in self.class_repo.get_all()}
                if self.class_repo
                else {}
            )

            created_count = 0
            for s in all_schedules:
                if s.status not in (ScheduleStatus.SCHEDULED, ScheduleStatus.COMPLETED):
                    continue
                if not is_schedule_due(s.date, s.end_time, now=current):
                    continue
                if self.holiday_service and self.holiday_service.is_schedule_holiday(
                    s.date, s.start_time, s.end_time
                ):
                    continue

                if s.student_id:
                    target_student_ids = [s.student_id]
                elif s.class_id and s.class_id in classes_map:
                    target_student_ids = list(classes_map[s.class_id].student_ids)
                else:
                    target_student_ids = []

                for sid in target_student_ids:
                    student = students_map.get(sid)
                    if not student or not student.is_active:
                        continue
                    if student.created_at and s.date < student.created_at[:10]:
                        continue
                    if (s.id, sid) in existing_keys:
                        continue
                    if student.remaining_lessons <= 0:
                        continue

                    student.remaining_lessons -= 1
                    self.student_repo.update(student)

                    record = Attendance(
                        schedule_id=s.id,
                        student_id=sid,
                        attendance_date=s.date,
                        status=AttendanceStatus.PRESENT,
                        note="Tự động điểm danh có mặt",
                    )
                    self.attendance_repo.create(record)
                    existing_keys.add((s.id, sid))
                    created_count += 1

            if created_count > 0:
                event_bus.emit("attendance_changed", None)
                event_bus.emit("students_changed", None)
            return created_count

"""Pydantic request and response schemas for the DaoPiano FastAPI REST API."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

from backend.core.enums import AttendanceStatus, ClassType, ScheduleStatus
from backend.core.dates import parse_date
from backend.core.time_utils import time_to_minutes, validate_time_format
from backend.core.validators import sanitize_phone, validate_phone


class RecurringSlotIn(BaseModel):
    """Recurring weekly time slot input."""

    day_idx: int = Field(..., ge=0, le=6, description="0=Thứ 2 .. 6=Chủ Nhật")
    start_time: str = Field(..., description="Giờ bắt đầu (HH:MM)")
    end_time: str = Field(..., description="Giờ kết thúc (HH:MM)")
    location: Optional[str] = Field(default=None)

    @field_validator("start_time", "end_time")
    @classmethod
    def check_time_format(cls, v: str) -> str:
        s = v.strip()
        if not validate_time_format(s):
            raise ValueError(f"Giờ học '{v}' không đúng định dạng HH:MM.")
        return s

    @field_validator("end_time")
    @classmethod
    def check_end_after_start(cls, v: str, info) -> str:
        st = info.data.get("start_time")
        if st and time_to_minutes(v) <= time_to_minutes(st):
            raise ValueError("Giờ kết thúc phải sau giờ bắt đầu.")
        return v


def _clean_optional_phone(v: Optional[str]) -> str:
    if v is None:
        return ""
    cleaned = sanitize_phone(str(v))
    if not cleaned:
        return ""
    if not validate_phone(cleaned):
        raise ValueError(f"Số điện thoại '{v}' không hợp lệ (cần 10 chữ số).")
    return cleaned


def _clean_optional_tuition_fee(v: Optional[int]) -> int:
    if v is None or v == "":
        return 0
    val = int(v)
    if val < 0:
        raise ValueError("Học phí không được là số âm.")
    return val


class StudentCreatePayload(BaseModel):
    """Payload to register a new student with optional multi-session offline or recurring 1-on-1/online schedules."""

    name: str = Field(..., min_length=1)
    phone: Optional[str] = Field(default="")
    date_of_birth: Optional[str] = Field(default="")
    class_type: ClassType = Field(default=ClassType.ONE_ON_ONE)
    class_id: Optional[str] = Field(default=None)
    remaining_lessons: int = Field(default=0, ge=0)
    tuition_fee: Optional[int] = Field(default=0, ge=0)
    offline_class_ids: List[str] = Field(default_factory=list)
    recurring_slots: List[RecurringSlotIn] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Tên học sinh không được để trống.")
        return s

    @field_validator("phone", mode="before")
    @classmethod
    def clean_phone(cls, v: Optional[str]) -> str:
        return _clean_optional_phone(v)

    @field_validator("tuition_fee", mode="before")
    @classmethod
    def clean_tuition_fee(cls, v: Optional[int]) -> int:
        return _clean_optional_tuition_fee(v)


class StudentUpdatePayload(BaseModel):
    """Payload to update an existing student."""

    name: str = Field(..., min_length=1)
    phone: Optional[str] = Field(default="")
    date_of_birth: Optional[str] = Field(default="")
    class_type: ClassType = Field(...)
    class_id: Optional[str] = Field(default=None)
    remaining_lessons: int = Field(default=0, ge=0)
    tuition_fee: Optional[int] = Field(default=0, ge=0)
    is_active: bool = Field(default=True)
    offline_class_ids: Optional[List[str]] = Field(default=None)
    update_schedule: bool = Field(default=False)
    recurring_slots: Optional[List[RecurringSlotIn]] = Field(default=None)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Tên học sinh không được để trống.")
        return s

    @field_validator("phone", mode="before")
    @classmethod
    def clean_phone(cls, v: Optional[str]) -> str:
        return _clean_optional_phone(v)

    @field_validator("tuition_fee", mode="before")
    @classmethod
    def clean_tuition_fee(cls, v: Optional[int]) -> int:
        return _clean_optional_tuition_fee(v)


class AdjustLessonsPayload(BaseModel):
    """Payload for quick remaining lessons and tuition fee adjustment."""

    value: int = Field(...)
    is_delta: bool = Field(default=False)
    tuition_fee: Optional[int] = Field(default=None, ge=0)


class ClassCreatePayload(BaseModel):
    """Payload to create a new class with optional weekly recurring slots."""

    name: str = Field(..., min_length=1)
    class_type: ClassType = Field(default=ClassType.OFFLINE)
    max_students: int = Field(default=1, ge=1)
    recurring_slots: List[RecurringSlotIn] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Tên lớp không được để trống.")
        return s


class ClassUpdatePayload(BaseModel):
    """Payload to update an existing class with optional recurring slots replacement."""

    name: Optional[str] = Field(default=None)
    class_type: Optional[ClassType] = Field(default=None)
    max_students: int = Field(..., ge=1)
    recurring_slots: Optional[List[RecurringSlotIn]] = Field(default=None)


class ScheduleCreatePayload(BaseModel):
    """Payload to create a single schedule session."""

    class_id: Optional[str] = None
    student_id: Optional[str] = None
    date: str = Field(...)
    start_time: str = Field(...)
    end_time: str = Field(...)
    location: Optional[str] = "Phòng học 1"
    online_url: Optional[str] = None
    lesson_title: str = "Học đàn Piano"
    color: Optional[str] = None

    @field_validator("date")
    @classmethod
    def check_date(cls, v: str) -> str:
        parse_date(v)
        return v

    @field_validator("start_time", "end_time")
    @classmethod
    def check_times(cls, v: str) -> str:
        s = v.strip()
        if not validate_time_format(s):
            raise ValueError(f"Giờ '{v}' không đúng định dạng HH:MM.")
        return s


class ScheduleUpdatePayload(BaseModel):
    """Payload to update an existing schedule session."""

    class_id: Optional[str] = None
    student_id: Optional[str] = None
    date: str = Field(...)
    start_time: str = Field(...)
    end_time: str = Field(...)
    location: Optional[str] = None
    online_url: Optional[str] = None
    lesson_title: str = "Học đàn Piano"
    status: Optional[ScheduleStatus] = None
    color: Optional[str] = None

    @field_validator("date")
    @classmethod
    def check_date(cls, v: str) -> str:
        parse_date(v)
        return v

    @field_validator("start_time", "end_time")
    @classmethod
    def check_times(cls, v: str) -> str:
        s = v.strip()
        if not validate_time_format(s):
            raise ValueError(f"Giờ '{v}' không đúng định dạng HH:MM.")
        return s


class SingleReschedulePayload(BaseModel):
    """Reschedule details when marking single-student attendance as RESCHEDULED."""

    date: str = Field(...)
    start_time: str = Field(...)
    end_time: str = Field(...)

    @field_validator("date")
    @classmethod
    def check_date(cls, v: str) -> str:
        parse_date(v)
        return v

    @field_validator("start_time", "end_time")
    @classmethod
    def check_times(cls, v: str) -> str:
        s = v.strip()
        if not validate_time_format(s):
            raise ValueError(f"Giờ '{v}' không đúng định dạng HH:MM.")
        return s


class AttendanceMarkPayload(BaseModel):
    """Payload to mark attendance for a single student."""

    schedule_id: str = Field(...)
    student_id: str = Field(...)
    attendance_date: Optional[str] = Field(default=None)
    status: AttendanceStatus = Field(default=AttendanceStatus.PRESENT)
    note: str = Field(default="")
    reschedule: Optional[SingleReschedulePayload] = Field(default=None)


class BatchReschedulePayload(BaseModel):
    """Reschedule details for a student (or whole class) inside batch offline attendance."""

    mode: Literal["existing", "new"] = Field(default="existing")
    target_class_id: Optional[str] = Field(default=None)
    new_class_name: Optional[str] = Field(default=None)
    date: str = Field(...)
    start_time: str = Field(...)
    end_time: str = Field(...)
    location: Optional[str] = Field(default="Phòng học 1")

    @field_validator("date")
    @classmethod
    def check_date(cls, v: str) -> str:
        parse_date(v)
        return v

    @field_validator("start_time", "end_time")
    @classmethod
    def check_times(cls, v: str) -> str:
        s = v.strip()
        if not validate_time_format(s):
            raise ValueError(f"Giờ '{v}' không đúng định dạng HH:MM.")
        return s


class BatchAttendanceItemPayload(BaseModel):
    """Single student attendance entry inside a batch submission."""

    student_id: str = Field(...)
    status: AttendanceStatus = Field(default=AttendanceStatus.PRESENT)
    note: str = Field(default="")
    reschedule: Optional[BatchReschedulePayload] = Field(default=None)


class AttendanceBatchMarkPayload(BaseModel):
    """Payload to mark attendance for an offline class roster."""

    schedule_id: str = Field(...)
    attendance_date: Optional[str] = Field(default=None)
    items: List[BatchAttendanceItemPayload] = Field(default_factory=list)


class PaymentCreatePayload(BaseModel):
    """Payload to record a tuition payment."""

    student_id: str = Field(...)
    amount: int = Field(..., gt=0)
    payment_date: str = Field(...)
    lessons_added: int = Field(default=0, ge=0)
    note: str = Field(default="")


class ToggleTuitionStatusPayload(BaseModel):
    """Payload to quick-toggle a student's tuition status."""

    student_id: str = Field(...)
    mark_as_paid: bool = Field(...)


class HolidayCreatePayload(BaseModel):
    """Payload to create a holiday / leave period."""

    title: str = Field(default="Nghỉ dạy")
    start_date: str = Field(...)
    end_date: str = Field(...)
    start_time: str = Field(default="00:00")
    end_time: str = Field(default="23:59")
    is_all_day: bool = Field(default=True)

    @field_validator("start_date", "end_date")
    @classmethod
    def check_dates(cls, v: str) -> str:
        parse_date(v)
        return v

    @field_validator("start_time", "end_time")
    @classmethod
    def check_times(cls, v: str) -> str:
        s = v.strip()
        if not validate_time_format(s):
            raise ValueError(f"Giờ '{v}' không đúng định dạng HH:MM.")
        return s


class SettingsUpdatePayload(BaseModel):
    """Payload to update studio configuration settings."""

    center_name: Optional[str] = None
    teacher_name: Optional[str] = None
    phone: Optional[str] = None
    theme: Optional[str] = None
    first_day_of_week: Optional[str] = None
    default_lesson_duration: Optional[int] = Field(default=None, ge=15, le=240)
    default_start_hour: Optional[int] = Field(default=None, ge=0, le=23)
    default_end_hour: Optional[int] = Field(default=None, ge=1, le=23)
    backup_enabled: Optional[bool] = None
    backup_frequency: Optional[str] = None


class BackupCreatePayload(BaseModel):
    """Optional payload when creating a manual backup."""

    reason: str = Field(default="manual")


class DataImportPayload(BaseModel):
    """Payload to import a full JSON backup bundle or raw collections map."""

    model_config = ConfigDict(extra="allow")

    data: Optional[Dict[str, Any]] = None

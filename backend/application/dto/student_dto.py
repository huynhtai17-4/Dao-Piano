"""Data Transfer Objects for Student workflows."""

from __future__ import annotations
from typing import Optional
from pydantic import BaseModel, Field, field_validator, ConfigDict
from backend.core.enums import ClassType
from backend.core.validators import validate_phone, sanitize_phone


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


class StudentCreateDTO(BaseModel):
    """Input payload to register a new student."""

    name: str = Field(..., min_length=1, description="Tên học sinh")
    phone: Optional[str] = Field(default="", description="Số điện thoại")
    date_of_birth: Optional[str] = Field(default="", description="Ngày sinh")
    class_type: ClassType = Field(default=ClassType.ONE_ON_ONE)
    class_id: Optional[str] = Field(default=None)
    remaining_lessons: int = Field(default=0, ge=0)
    tuition_fee: Optional[int] = Field(default=0, ge=0, description="Mức học phí theo khóa (VNĐ)")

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


class StudentUpdateDTO(BaseModel):
    """Input payload to update an existing student."""

    id: str = Field(...)
    name: str = Field(..., min_length=1)
    phone: Optional[str] = Field(default="")
    date_of_birth: Optional[str] = Field(default="")
    class_type: ClassType = Field(...)
    class_id: Optional[str] = Field(default=None)
    remaining_lessons: int = Field(default=0, ge=0)
    tuition_fee: Optional[int] = Field(default=0, ge=0, description="Mức học phí theo khóa (VNĐ)")
    is_active: bool = Field(default=True)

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


class StudentResponseDTO(BaseModel):
    """Safe response model representing a student."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    phone: str
    date_of_birth: Optional[str] = ""
    class_type: ClassType
    class_type_display: str
    class_id: Optional[str]
    class_name: Optional[str] = None
    remaining_lessons: int
    tuition_fee: int = 0
    tuition_fee_display: str = "0 ₫"
    created_at: str
    updated_at: str
    is_active: bool
    status_level: str  # "normal", "warning" (<=2), "critical" (0)

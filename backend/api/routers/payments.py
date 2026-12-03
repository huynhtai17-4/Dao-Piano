"""Tuition payment and quick status toggle API endpoints."""

from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Depends, Query

from backend.api.dependencies import AppContainer, get_container
from backend.api.schemas import PaymentCreatePayload, ToggleTuitionStatusPayload
from backend.application.dto.payment_dto import PaymentCreateDTO

router = APIRouter(prefix="/api/payments", tags=["Payments"])


@router.get("")
def list_payments(
    student_id: Optional[str] = Query(default=None),
    container: AppContainer = Depends(get_container),
):
    """List tuition payment records ordered newest first."""
    payments = container.payment_service.get_payments(student_id=student_id)
    return [p.model_dump() for p in payments]


@router.post("", status_code=201)
def record_payment(
    payload: PaymentCreatePayload,
    container: AppContainer = Depends(get_container),
):
    """Record a tuition payment and credit lesson balance."""
    created = container.payment_service.record_payment(
        PaymentCreateDTO(
            student_id=payload.student_id,
            amount=payload.amount,
            payment_date=payload.payment_date,
            lessons_added=payload.lessons_added,
            note=payload.note,
        )
    )
    return created.model_dump()


@router.post("/toggle-status")
def toggle_tuition_status(
    payload: ToggleTuitionStatusPayload,
    container: AppContainer = Depends(get_container),
):
    """Toggle a student's paid/unpaid status (adds 8 lessons + payment or reverts last payment)."""
    container.payment_service.toggle_tuition_status(
        student_id=payload.student_id,
        mark_as_paid=payload.mark_as_paid,
    )
    updated_student = container.student_service.get_student_by_id(payload.student_id)
    return {
        "status": "ok",
        "student": updated_student.model_dump(),
    }

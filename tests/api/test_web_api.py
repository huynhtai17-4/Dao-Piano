"""End-to-end API tests for DaoPiano FastAPI REST backend."""

from __future__ import annotations

import tempfile
from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.api.app import create_api_app
from backend.core.dates import format_date_iso, get_week_days, today_date, today_str


@pytest.fixture
def api_client():
    """Create an isolated FastAPI TestClient backed by a temporary data/backup directory."""
    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_path = Path(tmp_dir)
        data_dir = tmp_path / "data"
        backup_dir = tmp_path / "backups"
        web_dir = tmp_path / "web"
        web_dir.mkdir(parents=True, exist_ok=True)
        (web_dir / "index.html").write_text("<html><body>DaoPiano Web</body></html>", encoding="utf-8")
        (web_dir / "styles.css").write_text("body { color: #000; }", encoding="utf-8")

        app = create_api_app(data_dir=data_dir, backup_dir=backup_dir, web_dir=web_dir)
        with TestClient(app) as client:
            yield client


def test_health_and_spa_fallback(api_client: TestClient):
    res = api_client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}

    # Static file and SPA route fallback
    res_index = api_client.get("/")
    assert res_index.status_code == 200
    assert "DaoPiano Web" in res_index.text

    res_css = api_client.get("/styles.css")
    assert res_css.status_code == 200
    assert "color: #000" in res_css.text

    res_spa = api_client.get("/students/unknown-route")
    assert res_spa.status_code == 200
    assert "DaoPiano Web" in res_spa.text

    res_missing_api = api_client.get("/api/does-not-exist")
    assert res_missing_api.status_code == 404


def test_student_one_on_one_auto_class_schedules_and_conflict(api_client: TestClient):
    # Create 1-on-1 student with 2 recurring weekly slots
    payload = {
        "name": "Nguyễn Minh Anh",
        "phone": "0912345678",
        "class_type": "ONE_ON_ONE",
        "remaining_lessons": 8,
        "tuition_fee": 1600000,
        "recurring_slots": [
            {"day_idx": 0, "start_time": "17:30", "end_time": "18:30"},
            {"day_idx": 3, "start_time": "18:00", "end_time": "19:00"},
        ],
    }
    res = api_client.post("/api/students", json=payload)
    assert res.status_code == 201, res.text
    student = res.json()
    assert student["name"] == "Nguyễn Minh Anh"
    assert student["class_id"] is not None
    assert student["class_name"] == "1 Kèm 1 - Nguyễn Minh Anh"

    # Verify auto-created class exists in classes list with recurring slots & student_names
    res_cls = api_client.get("/api/classes", params={"class_type": "ONE_ON_ONE"})
    assert res_cls.status_code == 200
    classes = res_cls.json()
    assert len(classes) == 1
    assert classes[0]["max_students"] == 1
    assert classes[0]["student_names"] == ["Nguyễn Minh Anh"]
    assert len(classes[0]["recurring_slots"]) == 2

    # Verify student slots endpoint
    res_slots = api_client.get(f"/api/schedules/student/{student['id']}/slots")
    assert res_slots.status_code == 200
    assert len(res_slots.json()["slots"]) == 2

    # Verify busy-slots endpoint
    res_busy = api_client.get("/api/schedules/busy-slots")
    assert res_busy.status_code == 200
    by_wd = res_busy.json()["by_weekday"]
    assert len(by_wd["0"]) == 1
    assert by_wd["0"][0]["start_time"] == "17:30"

    # Excluded student's own slots shouldn't appear when exclude_student_id is set
    res_busy_excl = api_client.get(
        "/api/schedules/busy-slots", params={"exclude_student_id": student["id"]}
    )
    assert res_busy_excl.json()["by_weekday"]["0"] == []

    # Creating another student with conflicting Monday 18:00-19:00 slot must fail with 409
    conflict_res = api_client.post(
        "/api/students",
        json={
            "name": "Trần Bảo",
            "phone": "0987654321",
            "class_type": "ONLINE",
            "remaining_lessons": 4,
            "recurring_slots": [
                {"day_idx": 0, "start_time": "18:00", "end_time": "19:00"},
            ],
        },
    )
    assert conflict_res.status_code == 409
    err = conflict_res.json()
    assert err["code"] == "ScheduleConflictError"

    # Confirm conflicted student was NOT partially persisted
    all_students = api_client.get("/api/students").json()
    assert len(all_students) == 1

    # Update student lessons & schedule
    res_patch = api_client.patch(
        f"/api/students/{student['id']}/lessons",
        json={"value": 2, "is_delta": True, "tuition_fee": 2000000},
    )
    assert res_patch.status_code == 200
    assert res_patch.json()["remaining_lessons"] == 10
    assert res_patch.json()["tuition_fee"] == 2000000

    res_put = api_client.put(
        f"/api/students/{student['id']}",
        json={
            "name": "Nguyễn Minh Anh",
            "phone": "0912345678",
            "class_type": "ONE_ON_ONE",
            "remaining_lessons": 10,
            "tuition_fee": 2000000,
            "update_schedule": True,
            "recurring_slots": [
                {"day_idx": 1, "start_time": "19:00", "end_time": "20:00"},
            ],
        },
    )
    assert res_put.status_code == 200
    slots_after = api_client.get(f"/api/schedules/student/{student['id']}/slots").json()["slots"]
    # Future scheduled slots replaced; past week days (if any) in current week may remain or only Tuesday
    assert any(s["day_idx"] == 1 and s["start_time"] == "19:00" for s in slots_after)

    # Delete student cascades schedules
    res_del = api_client.delete(f"/api/students/{student['id']}")
    assert res_del.status_code == 200
    assert api_client.get(f"/api/students/{student['id']}").status_code == 404


def test_offline_classes_multi_enrollment_and_restrictions(api_client: TestClient):
    # Create two offline classes with recurring slots
    c1 = api_client.post(
        "/api/classes",
        json={
            "name": "Piano Nhí A",
            "class_type": "OFFLINE",
            "max_students": 2,
            "recurring_slots": [
                {"day_idx": 1, "start_time": "17:30", "end_time": "19:00"},
            ],
        },
    ).json()
    c2 = api_client.post(
        "/api/classes",
        json={
            "name": "Piano Nhí B",
            "class_type": "OFFLINE",
            "max_students": 1,
            "recurring_slots": [
                {"day_idx": 4, "start_time": "17:30", "end_time": "19:00"},
            ],
        },
    ).json()

    # Check upcoming sessions
    upcoming = api_client.get(
        f"/api/classes/{c1['id']}/upcoming-sessions",
        params={"ref_date": today_str()},
    )
    assert upcoming.status_code == 200
    assert len(upcoming.json()) > 0
    assert upcoming.json()[0]["start_time"] == "17:30"

    # Enroll student in BOTH offline classes
    s1 = api_client.post(
        "/api/students",
        json={
            "name": "Bé Bo",
            "phone": "0901112223",
            "class_type": "OFFLINE",
            "remaining_lessons": 8,
            "tuition_fee": 1600000,
            "offline_class_ids": [c1["id"], c2["id"]],
        },
    )
    assert s1.status_code == 201
    s1_data = s1.json()
    assert set(s1_data["enrolled_class_ids"]) == {c1["id"], c2["id"]}

    # c2 now has max_students=1 and is full -> enrolling another student must return 400 CapacityExceededError
    s2 = api_client.post(
        "/api/students",
        json={
            "name": "Bé Bi",
            "phone": "0903334445",
            "class_type": "OFFLINE",
            "remaining_lessons": 8,
            "offline_class_ids": [c2["id"]],
        },
    )
    assert s2.status_code == 400
    assert s2.json()["code"] == "CapacityExceededError"

    # OFFLINE class cannot be renamed -> 400 ClassEditRestrictedError
    rename_res = api_client.put(
        f"/api/classes/{c1['id']}",
        json={"name": "Renamed Offline", "class_type": "OFFLINE", "max_students": 4},
    )
    assert rename_res.status_code == 400
    assert rename_res.json()["code"] == "ClassEditRestrictedError"

    # Increasing max_students and replacing slots succeeds
    upd_res = api_client.put(
        f"/api/classes/{c1['id']}",
        json={
            "name": "Piano Nhí A",
            "class_type": "OFFLINE",
            "max_students": 4,
            "recurring_slots": [
                {"day_idx": 2, "start_time": "18:00", "end_time": "19:30"},
            ],
        },
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["max_students"] == 4
    assert upd_res.json()["recurring_slots"][0]["day_idx"] == 2

    # Filtering students by search_query and class_type
    filtered = api_client.get(
        "/api/students",
        params={"class_type": "OFFLINE", "search_query": "Bo"},
    ).json()
    assert len(filtered) == 1
    assert filtered[0]["id"] == s1_data["id"]


def test_multi_session_offline_student_cleanup_on_update_and_delete(api_client: TestClient):
    c1 = api_client.post(
        "/api/classes",
        json={"name": "Offline A", "class_type": "OFFLINE", "max_students": 4},
    ).json()
    c2 = api_client.post(
        "/api/classes",
        json={"name": "Offline B", "class_type": "OFFLINE", "max_students": 4},
    ).json()

    # Student 1: enrolled in c1 + c2, then switched to ONE_ON_ONE
    s1 = api_client.post(
        "/api/students",
        json={
            "name": "Chuyển Hình Thức",
            "phone": "0911111111",
            "class_type": "OFFLINE",
            "remaining_lessons": 8,
            "offline_class_ids": [c1["id"], c2["id"]],
        },
    ).json()
    assert api_client.get(f"/api/classes/{c1['id']}").json()["current_student_count"] == 1
    assert api_client.get(f"/api/classes/{c2['id']}").json()["current_student_count"] == 1

    upd = api_client.put(
        f"/api/students/{s1['id']}",
        json={
            "name": "Chuyển Hình Thức",
            "phone": "0911111111",
            "class_type": "ONE_ON_ONE",
            "class_id": c1["id"],
            "remaining_lessons": 8,
            "tuition_fee": 1600000,
        },
    )
    assert upd.status_code == 200
    assert upd.json()["class_type"] == "ONE_ON_ONE"
    assert upd.json()["class_id"] != c1["id"]
    assert api_client.get(f"/api/classes/{c1['id']}").json()["current_student_count"] == 0
    assert api_client.get(f"/api/classes/{c2['id']}").json()["current_student_count"] == 0

    # Student 2: enrolled in c1 + c2, then deleted -> both rosters must be 0
    s2 = api_client.post(
        "/api/students",
        json={
            "name": "Xóa Multi Offline",
            "phone": "0922222222",
            "class_type": "OFFLINE",
            "remaining_lessons": 8,
            "offline_class_ids": [c1["id"], c2["id"]],
        },
    ).json()
    assert api_client.get(f"/api/classes/{c1['id']}").json()["current_student_count"] == 1
    assert api_client.get(f"/api/classes/{c2['id']}").json()["current_student_count"] == 1

    del_res = api_client.delete(f"/api/students/{s2['id']}")
    assert del_res.status_code == 200
    assert api_client.get(f"/api/classes/{c1['id']}").json()["current_student_count"] == 0
    assert api_client.get(f"/api/classes/{c2['id']}").json()["current_student_count"] == 0


def test_student_optional_phone_and_tuition_fee_api(api_client: TestClient):
    # Create student without phone or tuition_fee
    res_create = api_client.post(
        "/api/students",
        json={
            "name": "Học Viên Không SĐT",
            "class_type": "ONE_ON_ONE",
            "remaining_lessons": 0,
        },
    )
    assert res_create.status_code == 201, res_create.text
    stu = res_create.json()
    assert stu["phone"] == ""
    assert stu["tuition_fee"] == 0

    # Reminder message should not contain empty "()"
    reminders = api_client.get("/api/reminders").json()
    rem = next(r for r in reminders if r["reference_id"] == stu["id"])
    assert "()" not in rem["message"]

    # Update student omitting phone and tuition_fee (or passing empty/null)
    res_update = api_client.put(
        f"/api/students/{stu['id']}",
        json={
            "name": "Học Viên Không SĐT 2",
            "phone": "  ",
            "class_type": "ONE_ON_ONE",
            "remaining_lessons": 5,
            "tuition_fee": None,
        },
    )
    assert res_update.status_code == 200, res_update.text
    assert res_update.json()["phone"] == ""
    assert res_update.json()["tuition_fee"] == 0

    # Non-empty invalid phone still rejected with 422
    res_bad = api_client.post(
        "/api/students",
        json={"name": "SĐT Sai", "phone": "12345", "class_type": "ONE_ON_ONE"},
    )
    assert res_bad.status_code == 422


def test_single_attendance_reschedule_and_restore(api_client: TestClient):
    stu = api_client.post(
        "/api/students",
        json={
            "name": "Lê Hà",
            "phone": "0911223344",
            "class_type": "ONE_ON_ONE",
            "remaining_lessons": 2,
            "tuition_fee": 1600000,
        },
    ).json()

    # Create a schedule this week
    week_days = get_week_days(today_date())
    d1 = format_date_iso(week_days[0])
    d2 = format_date_iso(week_days[2])

    sch = api_client.post(
        "/api/schedules",
        json={
            "class_id": stu["class_id"],
            "student_id": stu["id"],
            "date": d1,
            "start_time": "09:00",
            "end_time": "10:00",
            "lesson_title": "1 Kèm 1 - Lê Hà",
        },
    ).json()

    # Week query includes event with class_student_count
    week = api_client.get("/api/schedules/week", params={"target_date": d1}).json()
    assert len(week["days"]) == 7
    assert len(week["days"][0]["events"]) == 1
    assert week["days"][0]["events"][0]["class_student_count"] == 1

    # Mark PRESENT -> remaining_lessons becomes 1
    mark_present = api_client.post(
        "/api/attendances/mark",
        json={"schedule_id": sch["id"], "student_id": stu["id"], "status": "PRESENT"},
    )
    assert mark_present.status_code == 200
    assert api_client.get(f"/api/students/{stu['id']}").json()["remaining_lessons"] == 1

    # Idempotent PRESENT -> still 1
    api_client.post(
        "/api/attendances/mark",
        json={"schedule_id": sch["id"], "student_id": stu["id"], "status": "PRESENT"},
    )
    assert api_client.get(f"/api/students/{stu['id']}").json()["remaining_lessons"] == 1

    # Reschedule to d2 15:00-16:00 -> refunds lesson (back to 2), creates new schedule, hides original
    resched = api_client.post(
        "/api/attendances/mark",
        json={
            "schedule_id": sch["id"],
            "student_id": stu["id"],
            "status": "RESCHEDULED",
            "note": "Học sinh bận thi",
            "reschedule": {"date": d2, "start_time": "15:00", "end_time": "16:00"},
        },
    )
    assert resched.status_code == 200
    resched_data = resched.json()
    assert resched_data["original_schedule_status"] == "RESCHEDULED"
    new_sch_id = resched_data["rescheduled_schedule"]["id"]
    assert resched_data["rescheduled_schedule"]["original_schedule_id"] == sch["id"]
    assert api_client.get(f"/api/students/{stu['id']}").json()["remaining_lessons"] == 2

    # Original day is now empty on week calendar; d2 has the rescheduled event
    week_after = api_client.get("/api/schedules/week", params={"target_date": d1}).json()
    assert week_after["days"][0]["events"] == []
    assert len(week_after["days"][2]["events"]) == 1

    # Deleting the rescheduled session restores the original session
    del_res = api_client.delete(f"/api/schedules/{new_sch_id}")
    assert del_res.status_code == 200
    week_restored = api_client.get("/api/schedules/week", params={"target_date": d1}).json()
    assert len(week_restored["days"][0]["events"]) == 1
    assert week_restored["days"][2]["events"] == []


def test_batch_offline_attendance_and_reschedule_new_class(api_client: TestClient):
    cls_orig = api_client.post(
        "/api/classes",
        json={"name": "Offline Gốc", "class_type": "OFFLINE", "max_students": 4},
    ).json()
    s1 = api_client.post(
        "/api/students",
        json={
            "name": "Học Viên 1",
            "phone": "0901000001",
            "class_type": "OFFLINE",
            "remaining_lessons": 5,
            "offline_class_ids": [cls_orig["id"]],
        },
    ).json()
    s2 = api_client.post(
        "/api/students",
        json={
            "name": "Học Viên 2",
            "phone": "0901000002",
            "class_type": "OFFLINE",
            "remaining_lessons": 5,
            "offline_class_ids": [cls_orig["id"]],
        },
    ).json()

    target_d = format_date_iso(today_date() + timedelta(days=1))
    makeup_d = format_date_iso(today_date() + timedelta(days=3))

    sch = api_client.post(
        "/api/schedules",
        json={
            "class_id": cls_orig["id"],
            "date": target_d,
            "start_time": "17:30",
            "end_time": "19:00",
            "lesson_title": "Offline Gốc",
        },
    ).json()

    # GET schedule attendance roster
    roster = api_client.get(f"/api/attendances/schedule/{sch['id']}")
    assert roster.status_code == 200
    assert len(roster.json()["students"]) == 2

    # Whole class reschedules into ONE new class -> should create 1 class and 1 deduplicated schedule
    batch_res = api_client.post(
        "/api/attendances/mark-batch",
        json={
            "schedule_id": sch["id"],
            "items": [
                {
                    "student_id": s1["id"],
                    "status": "RESCHEDULED",
                    "reschedule": {
                        "mode": "new",
                        "new_class_name": "Lớp Học Bù Nhóm",
                        "date": makeup_d,
                        "start_time": "14:00",
                        "end_time": "15:30",
                    },
                },
                {
                    "student_id": s2["id"],
                    "status": "RESCHEDULED",
                    "reschedule": {
                        "mode": "new",
                        "new_class_name": "Lớp Học Bù Nhóm",
                        "date": makeup_d,
                        "start_time": "14:00",
                        "end_time": "15:30",
                    },
                },
            ],
        },
    )
    assert batch_res.status_code == 200, batch_res.text
    bdata = batch_res.json()
    assert bdata["original_schedule_status"] == "RESCHEDULED"
    assert len(bdata["created_schedule_ids"]) == 1

    offline_classes = api_client.get("/api/classes", params={"class_type": "OFFLINE"}).json()
    new_cls = next(c for c in offline_classes if c["name"] == "Lớp Học Bù Nhóm")
    assert set(new_cls["student_names"]) == {"Học Viên 1", "Học Viên 2"}


def test_payments_reminders_dashboard_holidays_settings_backups(api_client: TestClient):
    stu = api_client.post(
        "/api/students",
        json={
            "name": "Phạm An",
            "phone": "0933445566",
            "class_type": "ONE_ON_ONE",
            "remaining_lessons": 0,
            "tuition_fee": 1600000,
        },
    ).json()

    # Reminder & Dashboard before payment
    reminders = api_client.get("/api/reminders").json()
    assert any(r["type"] == "NO_LESSONS" and r["reference_id"] == stu["id"] for r in reminders)

    summary = api_client.get("/api/dashboard/summary").json()
    assert summary["total_students"] == 1
    assert summary["zero_lessons_count"] == 1

    # Toggle paid (+8 lessons + payment)
    tog_paid = api_client.post(
        "/api/payments/toggle-status",
        json={"student_id": stu["id"], "mark_as_paid": True},
    )
    assert tog_paid.status_code == 200
    assert tog_paid.json()["student"]["remaining_lessons"] == 8

    # Record additional payment
    pay_res = api_client.post(
        "/api/payments",
        json={
            "student_id": stu["id"],
            "amount": 800000,
            "payment_date": today_str(),
            "lessons_added": 4,
            "note": "Đóng thêm 4 buổi",
        },
    )
    assert pay_res.status_code == 201
    assert api_client.get(f"/api/students/{stu['id']}").json()["remaining_lessons"] == 12
    assert len(api_client.get("/api/payments", params={"student_id": stu["id"]}).json()) == 2

    # Toggle unpaid (reverts last payment and resets remaining_lessons to 0)
    tog_unpaid = api_client.post(
        "/api/payments/toggle-status",
        json={"student_id": stu["id"], "mark_as_paid": False},
    )
    assert tog_unpaid.status_code == 200
    assert tog_unpaid.json()["student"]["remaining_lessons"] == 0
    assert len(api_client.get("/api/payments", params={"student_id": stu["id"]}).json()) == 1

    # Holidays create & delete
    today_d = today_str()
    sch = api_client.post(
        "/api/schedules",
        json={
            "class_id": stu["class_id"],
            "student_id": stu["id"],
            "date": today_d,
            "start_time": "10:00",
            "end_time": "11:00",
            "lesson_title": "1 Kèm 1 - Phạm An",
        },
    ).json()

    hol = api_client.post(
        "/api/holidays",
        json={
            "title": "Nghỉ lễ",
            "start_date": today_d,
            "end_date": today_d,
            "is_all_day": True,
        },
    )
    assert hol.status_code == 201
    hol_id = hol.json()["id"]

    week_hol = api_client.get("/api/schedules/week", params={"target_date": today_d}).json()
    today_day = next(d for d in week_hol["days"] if d["date"] == today_d)
    assert today_day["holiday"] is not None
    assert today_day["events"][0]["status"] == "HOLIDAY"

    del_hol = api_client.delete(f"/api/holidays/{hol_id}")
    assert del_hol.status_code == 200
    week_after_hol = api_client.get("/api/schedules/week", params={"target_date": today_d}).json()
    today_day_after = next(d for d in week_after_hol["days"] if d["date"] == today_d)
    assert today_day_after["holiday"] is None
    assert today_day_after["events"][0]["status"] == "SCHEDULED"

    # Settings & Backups
    upd_settings = api_client.put(
        "/api/settings",
        json={"center_name": "DaoPiano Pro Studio", "default_lesson_duration": 90},
    )
    assert upd_settings.status_code == 200
    assert upd_settings.json()["center_name"] == "DaoPiano Pro Studio"

    backup_res = api_client.post("/api/backups", json={"reason": "test_snap"})
    assert backup_res.status_code == 201
    folder_name = backup_res.json()["folder_name"]
    assert len(api_client.get("/api/backups").json()) >= 1

    # Mutate settings & delete student, then restore backup
    api_client.put("/api/settings", json={"center_name": "Changed Name"})
    api_client.delete(f"/api/students/{stu['id']}")
    assert api_client.get("/api/students").json() == []

    restore_res = api_client.post(f"/api/backups/{folder_name}/restore")
    assert restore_res.status_code == 200
    assert api_client.get("/api/settings").json()["center_name"] == "DaoPiano Pro Studio"
    assert len(api_client.get("/api/students").json()) == 1

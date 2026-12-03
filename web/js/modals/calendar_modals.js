/**
 * Calendar Modals — 100% feature parity with:
 * - frontend/dialogs/schedule_dialog.py
 * - frontend/dialogs/attendance_dialog.py (Single & Class Attendance)
 * - frontend/dialogs/reschedule_dialog.py
 * - frontend/dialogs/holiday_dialog.py
 */

import { api } from '../api.js';
import {
  showToast,
  openModal,
  confirmDialog,
  renderCalendarPicker,
  formatDateDisplay,
  todayIso,
  escapeHtml,
} from '../components.js';

const WEEKDAY_VN = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật'];

function ensureModalStyles() {
  if (document.getElementById('daopiano-cal-modal-styles')) return;
  const style = document.createElement('style');
  style.id = 'daopiano-cal-modal-styles';
  style.textContent = `
    .cm-stack {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .cm-student-banner {
      background: var(--emerald-light);
      border: 1px solid var(--emerald-border);
      border-radius: 10px;
      padding: 12px 14px;
    }
    .cm-student-banner-name {
      font-size: 14px;
      font-weight: 700;
      color: #065F46;
      margin-bottom: 3px;
    }
    .cm-student-banner-bal {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--emerald-text);
    }
    .cm-radio-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .cm-radio-opt {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 9px 12px;
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      cursor: pointer;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--text-primary);
      background: var(--bg-card);
    }
    .cm-radio-opt:hover {
      background: var(--bg-window);
    }
    .cm-resched-box {
      background: var(--bg-card);
      border: 1.5px solid var(--purple);
      border-radius: 10px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .cm-resched-title {
      font-size: 13.5px;
      font-weight: 700;
      color: var(--purple-hover);
    }
    .cm-busy-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-size: 12px;
    }
    .cm-busy-chip {
      background: var(--danger-light);
      border: 1px solid var(--danger-border);
      color: var(--danger-hover);
      border-radius: 4px;
      padding: 2px 6px;
      font-weight: 700;
      font-size: 11.5px;
    }
    .cm-feedback {
      font-size: 12.5px;
      font-weight: 700;
      line-height: 1.35;
    }
    .cm-feedback.ok { color: var(--emerald-hover); }
    .cm-feedback.warn { color: var(--warning-text); }
    .cm-feedback.err { color: var(--danger-hover); }
    .cm-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      background: var(--bg-muted);
      border-radius: 10px;
      padding: 10px 12px;
    }
    .cm-toolbar-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .cm-roster-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 360px;
      overflow-y: auto;
      padding-right: 2px;
    }
    .cm-roster-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      background: var(--bg-card);
      border: 1px solid var(--border-subtle);
      border-radius: 10px;
      padding: 10px 12px;
    }
    .cm-roster-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 180px;
      flex: 1;
    }
    .cm-roster-name {
      font-size: 13.5px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .cm-roster-sub {
      font-size: 12px;
      color: var(--text-secondary);
    }
    .cm-roster-sub.low {
      color: var(--danger-hover);
      font-weight: 700;
    }
    .cm-roster-resched {
      font-size: 12px;
      font-weight: 700;
      color: var(--purple-hover);
      margin-top: 2px;
    }
    .cm-roster-opts {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .cm-roster-radio {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      color: var(--text-primary);
    }
    .cm-tabs-full {
      display: grid;
      grid-template-columns: 1fr 1fr;
      width: 100%;
    }
    .cm-badge-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .cm-class-chip {
      border-radius: 6px;
      padding: 5px 9px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      border-width: 1px;
      border-style: solid;
    }
    .cm-class-chip.avail {
      background: var(--emerald-light);
      border-color: var(--emerald);
      color: #065F46;
    }
    .cm-class-chip.full {
      background: var(--danger-light);
      border-color: var(--danger);
      color: var(--danger-hover);
    }
    .cm-status-box {
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 12.5px;
      font-weight: 700;
      border-width: 1.5px;
      border-style: solid;
    }
    .cm-status-box.avail {
      background: var(--emerald-light);
      border-color: var(--emerald);
      color: #065F46;
    }
    .cm-status-box.full {
      background: var(--danger-light);
      border-color: var(--danger);
      color: var(--danger-hover);
    }
    .cm-time-display {
      background: var(--bg-window);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      padding: 9px 12px;
      font-size: 13.5px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .cm-quick-slots {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .cm-slot-chip {
      background: var(--bg-muted);
      border: 1px solid var(--border-subtle);
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-primary);
      cursor: pointer;
    }
    .cm-slot-chip:hover {
      background: var(--emerald-light);
      border-color: var(--emerald);
    }
    .cm-holiday-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      background: #FEF2F2;
      border: 1.5px solid var(--danger);
      border-radius: 10px;
      padding: 12px 14px;
    }
    .cm-info-callout {
      background: #FEF2F2;
      border: 1px solid var(--danger);
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 12px;
      color: var(--danger-text);
    }
    .cm-info-note {
      background: var(--info-light);
      border: 1px solid var(--info-border);
      border-radius: 9px;
      padding: 9px 12px;
      font-size: 12.5px;
      line-height: 1.4;
      color: var(--info-text);
    }
    .cm-auto-hint {
      font-size: 11.5px;
      font-weight: 600;
      color: var(--emerald-text);
      margin-top: 2px;
    }
    .cm-footer-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
      flex-wrap: wrap;
    }
    .cm-footer-left, .cm-footer-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
  `;
  document.head.appendChild(style);
}

function parseIsoDate(iso) {
  const [y, m, d] = (iso || todayIso()).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIso(iso, days) {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

function getWeekdayMon0(iso) {
  const d = parseIsoDate(iso);
  return (d.getDay() + 6) % 7;
}

function isValidIsoDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function validateTimeFormat(t) {
  if (!/^\d{2}:\d{2}$/.test(t)) return false;
  const [hh, mm] = t.split(':').map(Number);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

function timeToMinutes(t) {
  const [hh, mm] = t.split(':').map(Number);
  return hh * 60 + mm;
}

function isTimeOverlap(s1, e1, s2, e2) {
  return timeToMinutes(s1) < timeToMinutes(e2) && timeToMinutes(s2) < timeToMinutes(e1);
}

function normalizeSlotTuple(slot) {
  if (Array.isArray(slot)) return [slot[0], slot[1]];
  return [slot.start_time, slot.end_time];
}

function computeIsDue(ev) {
  if (!ev || !ev.date) return false;
  const now = new Date();
  const today = todayIso();
  if (ev.date < today) return true;
  if (ev.date > today) return false;
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}` >= (ev.end_time || '23:59');
}

function createWeekLookup() {
  const cache = new Map();
  return async (dateIso) => {
    for (const data of cache.values()) {
      if (data.week_start <= dateIso && dateIso <= data.week_end) {
        const day = (data.days || []).find((d) => d.date === dateIso);
        return day ? day.events || [] : [];
      }
    }
    const data = await api.getWeekSchedules(dateIso);
    cache.set(`${data.week_start}_${data.week_end}`, data);
    const day = (data.days || []).find((d) => d.date === dateIso);
    return day ? day.events || [] : [];
  };
}

/**
 * 1. Schedule Modal (Add / Edit lesson schedule)
 */
export async function openScheduleModal({ schedule = null, initialDate = null, onSaved } = {}) {
  ensureModalStyles();
  const isEdit = Boolean(schedule);
  const defaultDate = schedule?.date || initialDate || todayIso();

  let students = [];
  let classes = [];
  try {
    [students, classes] = await Promise.all([
      api.getStudents({ active_only: true }),
      api.getClasses(),
    ]);
  } catch (err) {
    showToast(err.message || 'Không thể tải danh sách học sinh/lớp học.', 'error');
    return;
  }

  const classOptionsHtml = [
    '<option value="">-- Chọn lớp học --</option>',
    ...classes.map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${
          schedule?.class_id === c.id ? 'selected' : ''
        }>${escapeHtml(c.name)} (${escapeHtml(c.class_type_display || c.class_type)})</option>`
    ),
  ].join('');

  const studentOptionsHtml = [
    '<option value="">-- Chọn học sinh 1-kèm-1 --</option>',
    ...students.map((s) => {
      const phonePart = s.phone ? ` (${escapeHtml(s.phone)})` : '';
      return `<option value="${escapeHtml(s.id)}" ${
        schedule?.student_id === s.id ? 'selected' : ''
      }>${escapeHtml(s.name)}${phonePart}</option>`;
    }),
  ].join('');

  const modal = openModal({
    title: isEdit ? 'Chỉnh sửa ca học' : 'Thêm ca học mới',
    subtitle: 'Chọn thời gian và học sinh hoặc lớp học',
    size: 'md',
    bodyHtml: `
      <div class="cm-stack">
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="sch-title">Tiêu đề buổi học *</label>
          <input id="sch-title" class="form-input" type="text" value="${escapeHtml(
            schedule?.lesson_title || 'Buổi học đàn Piano'
          )}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="sch-date">Ngày học (YYYY-MM-DD) *</label>
          <input id="sch-date" class="form-input" type="date" value="${escapeHtml(defaultDate)}" />
        </div>
        <div class="form-row">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="sch-start">Giờ bắt đầu (HH:MM) *</label>
            <input id="sch-start" class="form-input" type="text" placeholder="08:00" value="${escapeHtml(
              schedule?.start_time || '08:00'
            )}" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="sch-end">Giờ kết thúc (HH:MM) *</label>
            <input id="sch-end" class="form-input" type="text" placeholder="09:00" value="${escapeHtml(
              schedule?.end_time || '09:00'
            )}" />
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="sch-class">Lớp học</label>
          <select id="sch-class" class="form-select">${classOptionsHtml}</select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="sch-student">Học sinh (1-Kèm-1)</label>
          <select id="sch-student" class="form-select">${studentOptionsHtml}</select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="sch-location">Địa điểm / Phòng</label>
          <input id="sch-location" class="form-input" type="text" value="${escapeHtml(
            schedule ? schedule.location || '' : 'Phòng học 1'
          )}" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="sch-url">Link học Online</label>
          <input id="sch-url" class="form-input" type="url" placeholder="https://meet.google.com/..." value="${escapeHtml(
            schedule?.online_url || ''
          )}" />
        </div>
      </div>
    `,
    footerHtml: `
      <div class="cm-footer-row">
        <div class="cm-footer-left">
          ${
            isEdit
              ? '<button type="button" class="btn btn-danger btn-sm" id="sch-delete-btn">🗑️ Xóa ca học</button>'
              : ''
          }
        </div>
        <div class="cm-footer-right">
          <button type="button" class="btn btn-outline" id="sch-cancel-btn">Hủy</button>
          <button type="button" class="btn btn-primary" id="sch-save-btn">Lưu lịch học</button>
        </div>
      </div>
    `,
  });

  const bodyEl = modal.bodyEl;
  const footerEl = modal.footerEl;

  footerEl.querySelector('#sch-cancel-btn').addEventListener('click', () => modal.close());

  const delBtn = footerEl.querySelector('#sch-delete-btn');
  if (delBtn) {
    delBtn.addEventListener('click', () => {
      confirmDialog({
        title: 'Xóa buổi học',
        message: `Bạn có chắc muốn xóa ca học '${schedule.lesson_title}' (${schedule.start_time} - ${schedule.end_time}) ngày ${schedule.date}?`,
        confirmText: 'Xóa ca học',
        isDanger: true,
        onConfirm: async () => {
          await api.deleteSchedule(schedule.id);
          showToast('Đã xóa ca học thành công.', 'success');
          modal.close();
          if (onSaved) onSaved();
        },
      });
    });
  }

  footerEl.querySelector('#sch-save-btn').addEventListener('click', async () => {
    modal.setError('');
    const title = bodyEl.querySelector('#sch-title').value.trim();
    const dateStr = bodyEl.querySelector('#sch-date').value.trim();
    const startT = bodyEl.querySelector('#sch-start').value.trim();
    const endT = bodyEl.querySelector('#sch-end').value.trim();
    const classId = bodyEl.querySelector('#sch-class').value || null;
    const studentId = bodyEl.querySelector('#sch-student').value || null;
    const location = bodyEl.querySelector('#sch-location').value.trim() || null;
    const onlineUrl = bodyEl.querySelector('#sch-url').value.trim() || null;

    if (!title) {
      modal.setError('Tiêu đề buổi học không được để trống.');
      return;
    }
    if (!isValidIsoDate(dateStr)) {
      modal.setError('Định dạng ngày học không hợp lệ (YYYY-MM-DD).');
      return;
    }
    if (!validateTimeFormat(startT) || !validateTimeFormat(endT)) {
      modal.setError('Giờ học không đúng định dạng HH:MM (ví dụ: 08:30).');
      return;
    }
    if (timeToMinutes(endT) <= timeToMinutes(startT)) {
      modal.setError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    if (!classId && !studentId) {
      modal.setError('Vui lòng chọn ít nhất một Lớp học hoặc Học sinh.');
      return;
    }

    const payload = {
      class_id: classId,
      student_id: studentId,
      date: dateStr,
      start_time: startT,
      end_time: endT,
      location,
      online_url: onlineUrl,
      lesson_title: title,
    };

    try {
      if (isEdit) {
        payload.status = schedule.status || 'SCHEDULED';
        await api.updateSchedule(schedule.id, payload);
        showToast('Đã cập nhật ca học thành công.', 'success');
      } else {
        await api.createSchedule(payload);
        showToast('Đã thêm ca học mới thành công.', 'success');
      }
      modal.close();
      if (onSaved) onSaved();
    } catch (err) {
      modal.setError(err.message || 'Không thể lưu ca học.');
    }
  });
}

/**
 * 2. Single Attendance Modal (1-on-1 & Online with rescheduling + conflict detection)
 */
export async function openSingleAttendanceModal(event, onSaved) {
  ensureModalStyles();

  let attData;
  let busyData = { by_weekday: {} };
  try {
    [attData, busyData] = await Promise.all([
      api.getScheduleAttendance(event.id),
      api.getBusySlots({ exclude_schedule_id: event.id }).catch(() => ({ by_weekday: {} })),
    ]);
  } catch (err) {
    showToast(err.message || 'Không thể tải dữ liệu điểm danh.', 'error');
    return;
  }

  const firstEntry = (attData.students || [])[0];
  const targetStudentId = event.student_id || firstEntry?.student?.id || null;
  let student = firstEntry?.student || null;
  if (!student && targetStudentId) {
    try {
      student = await api.getStudent(targetStudentId);
    } catch (_) {
      student = null;
    }
  }

  const existingRecords = attData.records || [];
  const currentRecord =
    existingRecords.find((r) => r.student_id === targetStudentId) ||
    firstEntry?.attendance ||
    null;

  const studentName = student?.name || event.student_name || 'Học sinh';
  const studentPhone = student?.phone ? ` • SĐT: ${student.phone}` : '';
  const lessonsLeft = student?.remaining_lessons ?? 0;
  const isDue =
    typeof attData.schedule?.is_due === 'boolean'
      ? attData.schedule.is_due
      : typeof event.is_due === 'boolean'
      ? event.is_due
      : computeIsDue(event);
  // Pre-select ABSENT when no record exists yet (upcoming session) for 1-click mark absent
  const defaultStatus = currentRecord ? currentRecord.status : 'ABSENT';

  let statusBadgeHtml = '';
  if (currentRecord?.status === 'PRESENT') {
    statusBadgeHtml = '<span class="badge badge-emerald">✓ Đã tự động tính Có mặt</span>';
  } else if (currentRecord?.status === 'ABSENT') {
    statusBadgeHtml = '<span class="badge badge-warning">✕ Đã đánh vắng</span>';
  } else if (currentRecord?.status === 'RESCHEDULED') {
    statusBadgeHtml = '<span class="badge badge-purple">🔄 Đã đổi lịch</span>';
  } else if (isDue) {
    statusBadgeHtml = '<span class="badge badge-muted">Chưa điểm danh (hết giờ)</span>';
  } else {
    statusBadgeHtml = '<span class="badge badge-info">⏳ Chưa tới giờ (mặc định Có mặt)</span>';
  }

  let selectedReschedDate = addDaysIso(event.date, 1);
  const fetchDayEvents = createWeekLookup();
  let lastConflictOk = true;

  const modal = openModal({
    title: 'Điểm danh buổi học',
    subtitle: `${event.lesson_title || studentName} • Ngày ${event.date} (${event.start_time} - ${event.end_time})`,
    size: 'md',
    bodyHtml: `
      <div class="cm-stack">
        <div class="cm-student-banner">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
            <div class="cm-student-banner-name" style="margin-bottom:0;">Học sinh: ${escapeHtml(studentName)}${escapeHtml(studentPhone)}</div>
            ${statusBadgeHtml}
          </div>
          <div class="cm-student-banner-bal">Số buổi học hiện có: ${lessonsLeft} buổi</div>
        </div>

        <div class="cm-info-note">
          ℹ️ Hệ thống tự động tính <strong>Có mặt (-1 buổi)</strong> khi hết giờ học. Chỉ cần vào đây để đánh dấu <strong>Vắng mặt</strong> hoặc <strong>Đổi lịch</strong> khi học sinh nghỉ (nếu đã trừ buổi, hệ thống sẽ hoàn lại +1 buổi).
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <div class="form-label">Trạng thái buổi học: *</div>
          <div class="cm-radio-list">
            <label class="cm-radio-opt">
              <input type="radio" name="single-att-status" value="PRESENT" ${
                defaultStatus === 'PRESENT' ? 'checked' : ''
              } />
              <span>Có mặt (Trừ 1 buổi)</span>
            </label>
            <label class="cm-radio-opt">
              <input type="radio" name="single-att-status" value="ABSENT" ${
                defaultStatus === 'ABSENT' ? 'checked' : ''
              } />
              <span>Vắng mặt (Không trừ / Hoàn lại 1 buổi)</span>
            </label>
            <label class="cm-radio-opt">
              <input type="radio" name="single-att-status" value="RESCHEDULED" ${
                defaultStatus === 'RESCHEDULED' ? 'checked' : ''
              } />
              <span>Đổi lịch học (Chuyển sang ngày / giờ khác)</span>
            </label>
          </div>
        </div>

        <div class="cm-resched-box" id="single-resched-box" style="display:${
          defaultStatus === 'RESCHEDULED' ? 'flex' : 'none'
        };">
          <div class="cm-resched-title">🔄 Chọn ngày và khung giờ học mới:</div>
          <div id="single-resched-picker"></div>
          <div class="form-row">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="single-resched-st">Giờ bắt đầu mới *</label>
              <input id="single-resched-st" class="form-input" type="text" value="${escapeHtml(
                event.start_time
              )}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="single-resched-et">Giờ kết thúc mới *</label>
              <input id="single-resched-et" class="form-input" type="text" value="${escapeHtml(
                event.end_time
              )}" />
            </div>
          </div>
          <div class="cm-busy-row" id="single-busy-row"></div>
          <div class="cm-feedback" id="single-conflict-fb"></div>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label" for="single-att-note">Ghi chú buổi học (tùy chọn):</label>
          <input id="single-att-note" class="form-input" type="text" value="${escapeHtml(
            currentRecord?.note || ''
          )}" />
        </div>
      </div>
    `,
    footerHtml: `
      <div class="cm-footer-row">
        <div class="cm-footer-left">
          ${
            event.original_schedule_id
              ? '<button type="button" class="btn btn-danger btn-sm" id="single-del-resched">🗑️ Hủy đổi lịch (Khôi phục ca cũ)</button>'
              : ''
          }
          <button type="button" class="btn btn-outline btn-sm" id="single-edit-sch">✏️ Sửa ca học</button>
        </div>
        <div class="cm-footer-right">
          <button type="button" class="btn btn-outline" id="single-cancel-btn">Đóng</button>
          <button type="button" class="btn btn-primary" id="single-save-btn">Xác nhận điểm danh</button>
        </div>
      </div>
    `,
  });

  const bodyEl = modal.bodyEl;
  const footerEl = modal.footerEl;
  const reschedBox = bodyEl.querySelector('#single-resched-box');
  const pickerWrap = bodyEl.querySelector('#single-resched-picker');
  const stInput = bodyEl.querySelector('#single-resched-st');
  const etInput = bodyEl.querySelector('#single-resched-et');
  const busyRow = bodyEl.querySelector('#single-busy-row');
  const conflictFb = bodyEl.querySelector('#single-conflict-fb');

  function updateBusyHours(dateIso) {
    const wIdx = getWeekdayMon0(dateIso);
    const dayName = WEEKDAY_VN[wIdx];
    const slots = (busyData.by_weekday && busyData.by_weekday[String(wIdx)]) || [];
    const seen = new Set();
    const dedup = [];
    for (const sl of slots) {
      const [s, e] = normalizeSlotTuple(sl);
      const k = `${s}-${e}`;
      if (s && e && !seen.has(k)) {
        seen.add(k);
        dedup.push([s, e]);
      }
    }
    dedup.sort((a, b) => a[0].localeCompare(b[0]));

    if (dedup.length === 0) {
      busyRow.innerHTML = `
        <span style="font-weight:700; color:#B91C1C;">Đã có lịch (${dayName}):</span>
        <span style="color:#059669; font-weight:600;">✓ Chưa có lịch nào (trống cả ngày)</span>
      `;
    } else {
      const chips = dedup
        .slice(0, 4)
        .map(([s, e]) => `<span class="cm-busy-chip">🔒 ${escapeHtml(s)}-${escapeHtml(e)}</span>`)
        .join('');
      const extra =
        dedup.length > 4 ? `<span style="color:#64748B;">+${dedup.length - 4} ca</span>` : '';
      busyRow.innerHTML = `
        <span style="font-weight:700; color:#B91C1C;">Đã có lịch (${dayName}):</span>
        ${chips}${extra}
      `;
    }
  }

  async function checkConflicts() {
    const st = stInput.value.trim();
    const et = etInput.value.trim();

    if (!validateTimeFormat(st) || !validateTimeFormat(et)) {
      conflictFb.className = 'cm-feedback warn';
      conflictFb.textContent = '⚠️ Định dạng giờ không hợp lệ (HH:MM).';
      lastConflictOk = false;
      return false;
    }
    if (timeToMinutes(et) <= timeToMinutes(st)) {
      conflictFb.className = 'cm-feedback warn';
      conflictFb.textContent = '⚠️ Giờ kết thúc phải sau giờ bắt đầu.';
      lastConflictOk = false;
      return false;
    }

    try {
      const dayEvents = await fetchDayEvents(selectedReschedDate);
      const conflicts = dayEvents.filter(
        (s) =>
          s.status !== 'CANCELLED' &&
          s.id !== event.id &&
          isTimeOverlap(st, et, s.start_time, s.end_time)
      );
      if (conflicts.length > 0) {
        const desc = conflicts
          .slice(0, 2)
          .map((c) => `'${c.lesson_title || c.class_name || 'Ca học'}' (${c.start_time}-${c.end_time})`)
          .join(', ');
        conflictFb.className = 'cm-feedback err';
        conflictFb.textContent = `❌ Trùng giờ với: ${desc}! Vui lòng chọn giờ khác.`;
        lastConflictOk = false;
        return false;
      }
      conflictFb.className = 'cm-feedback ok';
      conflictFb.textContent = '✓ Khung giờ học trống, không bị trùng lịch.';
      lastConflictOk = true;
      return true;
    } catch (_) {
      conflictFb.className = 'cm-feedback ok';
      conflictFb.textContent = '✓ Sẵn sàng kiểm tra khi lưu.';
      lastConflictOk = true;
      return true;
    }
  }

  renderCalendarPicker(pickerWrap, {
    mode: 'single',
    initialDate: selectedReschedDate,
    onSelect: (iso) => {
      selectedReschedDate = iso;
      updateBusyHours(iso);
      checkConflicts();
    },
  });

  stInput.addEventListener('input', checkConflicts);
  etInput.addEventListener('input', checkConflicts);

  function syncStatusView() {
    const checked = bodyEl.querySelector('input[name="single-att-status"]:checked')?.value;
    if (checked === 'RESCHEDULED') {
      reschedBox.style.display = 'flex';
      updateBusyHours(selectedReschedDate);
      checkConflicts();
    } else {
      reschedBox.style.display = 'none';
    }
  }

  bodyEl.querySelectorAll('input[name="single-att-status"]').forEach((rb) => {
    rb.addEventListener('change', syncStatusView);
  });
  syncStatusView();

  footerEl.querySelector('#single-cancel-btn').addEventListener('click', () => modal.close());

  footerEl.querySelector('#single-edit-sch').addEventListener('click', () => {
    modal.close();
    openScheduleModal({ schedule: event, onSaved });
  });

  const delReschedBtn = footerEl.querySelector('#single-del-resched');
  if (delReschedBtn) {
    delReschedBtn.addEventListener('click', () => {
      confirmDialog({
        title: 'Hủy ca đổi lịch',
        message:
          'Bạn có chắc muốn xóa ca đổi lịch này?\nCa học cũ sẽ được tự động khôi phục lại trên lịch.',
        confirmText: 'Xóa & khôi phục',
        isDanger: true,
        onConfirm: async () => {
          await api.deleteSchedule(event.id);
          showToast('Đã xóa ca đổi lịch và khôi phục ca học cũ.', 'success');
          modal.close();
          if (onSaved) onSaved();
        },
      });
    });
  }

  footerEl.querySelector('#single-save-btn').addEventListener('click', async () => {
    modal.setError('');
    if (!targetStudentId) {
      modal.setError('Lịch học này chưa gán học sinh cụ thể.');
      return;
    }

    const status = bodyEl.querySelector('input[name="single-att-status"]:checked')?.value || 'PRESENT';
    const note = bodyEl.querySelector('#single-att-note').value.trim();

    const payload = {
      schedule_id: event.id,
      student_id: targetStudentId,
      attendance_date: event.date,
      status,
      note,
    };

    if (status === 'RESCHEDULED') {
      const ok = await checkConflicts();
      if (!ok || !lastConflictOk) {
        modal.setError('Vui lòng chọn khung giờ học hợp lệ và không bị trùng.');
        return;
      }
      payload.reschedule = {
        date: selectedReschedDate,
        start_time: stInput.value.trim(),
        end_time: etInput.value.trim(),
      };
    }

    try {
      await api.markAttendance(payload);
      if (status === 'RESCHEDULED') {
        showToast(
          `🔄 Đã đổi lịch học cho ${studentName} sang ngày ${formatDateDisplay(
            selectedReschedDate
          )} (${stInput.value.trim()}-${etInput.value.trim()}).`,
          'success'
        );
      } else if (status === 'PRESENT') {
        showToast(`✓ Đã điểm danh Có mặt cho ${studentName} (-1 buổi).`, 'success');
      } else {
        showToast(`Đã ghi nhận Vắng mặt cho ${studentName}.`, 'info');
      }
      modal.close();
      if (onSaved) onSaved();
    } catch (err) {
      modal.setError(err.message || 'Lỗi khi lưu điểm danh.');
    }
  });
}

/**
 * 3. Class Attendance Modal (Offline Group Class Roster + Per-student / Whole-class Reschedule)
 */
export async function openClassAttendanceModal(event, onSaved) {
  ensureModalStyles();

  let attData;
  try {
    attData = await api.getScheduleAttendance(event.id);
  } catch (err) {
    showToast(err.message || 'Không thể tải danh sách lớp.', 'error');
    return;
  }

  const entries = attData.students || [];
  const isDue =
    typeof attData.schedule?.is_due === 'boolean'
      ? attData.schedule.is_due
      : typeof event.is_due === 'boolean'
      ? event.is_due
      : computeIsDue(event);

  const statusByStudent = {};
  const rescheduleByStudent = {};
  const prevStatusByStudent = {};
  const dirtyStudents = new Set();

  for (const item of entries) {
    const st = item.student;
    const rec = item.attendance;
    const initStatus = rec?.status || 'PRESENT';
    statusByStudent[st.id] = initStatus;
    prevStatusByStudent[st.id] = initStatus;
  }

  const classTitle = event.class_name || event.lesson_title || 'Lớp Offline';
  const modal = openModal({
    title: `Điểm danh: ${classTitle}`,
    subtitle: `Lớp Offline • Ngày ${event.date} (${event.start_time} - ${event.end_time}) • ${
      event.location || 'Phòng học 1'
    }`,
    size: 'lg',
    bodyHtml: `
      <div class="cm-stack">
        <div class="cm-info-note">
          ℹ️ Hệ thống tự động tính <strong>Có mặt (-1 buổi)</strong> cho cả lớp khi hết giờ học. Chỉ cần chọn <strong>Vắng</strong> hoặc <strong>Đổi lịch</strong> cho những học sinh nghỉ (nếu đã trừ buổi, hệ thống sẽ hoàn lại +1 buổi).
        </div>
        <div class="cm-toolbar">
          <span class="form-label">📋 Sĩ số: ${entries.length} học sinh</span>
          <div class="cm-toolbar-actions">
            <button type="button" class="btn btn-primary btn-xs" id="cls-all-present">✓ Tất cả có mặt</button>
            <button type="button" class="btn btn-soft-warning btn-xs" id="cls-all-absent">✕ Tất cả vắng</button>
            <button type="button" class="btn btn-purple btn-xs" id="cls-all-resched">🔄 Đổi lịch cả lớp</button>
          </div>
        </div>
        <div class="cm-roster-list" id="cls-roster-list"></div>
      </div>
    `,
    footerHtml: `
      <div class="cm-footer-row">
        <div class="cm-footer-left">
          ${
            event.original_schedule_id
              ? '<button type="button" class="btn btn-danger btn-sm" id="cls-del-resched">🗑️ Hủy đổi lịch (Khôi phục ca cũ)</button>'
              : ''
          }
          <button type="button" class="btn btn-outline btn-sm" id="cls-edit-sch">✏️ Sửa ca học</button>
        </div>
        <div class="cm-footer-right">
          <button type="button" class="btn btn-outline" id="cls-cancel-btn">Đóng</button>
          <button type="button" class="btn btn-primary" id="cls-save-btn">Lưu điểm danh</button>
        </div>
      </div>
    `,
  });

  const bodyEl = modal.bodyEl;
  const footerEl = modal.footerEl;
  const rosterList = bodyEl.querySelector('#cls-roster-list');

  function renderRoster() {
    if (entries.length === 0) {
      rosterList.innerHTML = `
        <div style="text-align:center; padding:32px 16px; color:var(--text-secondary); font-size:13.5px;">
          Lớp học này hiện chưa có học sinh nào.<br/>
          Vui lòng thêm học sinh vào lớp trong màn hình 'Danh sách lớp học'.
        </div>
      `;
      return;
    }

    rosterList.innerHTML = '';
    for (const { student: st, attendance: rec } of entries) {
      const bal = st.remaining_lessons ?? 0;
      const currentStatus = statusByStudent[st.id] || 'PRESENT';
      const rData = rescheduleByStudent[st.id];

      let reschedPreview = '';
      if (currentStatus === 'RESCHEDULED') {
        if (rData) {
          reschedPreview = `🔄 Đổi sang: ${rData.target_class_name} • Ngày ${rData.date} (${rData.start_time} - ${rData.end_time})`;
        } else if (rec?.note) {
          reschedPreview = `🔄 ${rec.note}`;
        }
      }

      let autoHintHtml = '';
      if (!isDue && !rec && !dirtyStudents.has(st.id)) {
        autoHintHtml = '<div class="cm-auto-hint">⏳ Có mặt (tự động khi hết giờ)</div>';
      } else if (rec?.status === 'PRESENT' && currentStatus === 'PRESENT' && !dirtyStudents.has(st.id)) {
        autoHintHtml = '<div class="cm-auto-hint">✓ Đã tính Có mặt</div>';
      }

      const row = document.createElement('div');
      row.className = 'cm-roster-row';
      row.innerHTML = `
        <div class="cm-roster-info">
          <div class="cm-roster-name">${escapeHtml(st.name)}</div>
          <div class="cm-roster-sub ${bal <= 1 ? 'low' : ''}">
            ${st.phone ? `SĐT: ${escapeHtml(st.phone)} &nbsp;•&nbsp; ` : ''}Còn lại: ${bal} buổi
          </div>
          ${autoHintHtml}
          ${
            reschedPreview
              ? `<div class="cm-roster-resched">${escapeHtml(reschedPreview)}</div>`
              : ''
          }
        </div>
        <div class="cm-roster-opts">
          <label class="cm-roster-radio">
            <input type="radio" name="att-${escapeHtml(st.id)}" value="PRESENT" ${
        currentStatus === 'PRESENT' ? 'checked' : ''
      } />
            <span>Có mặt</span>
          </label>
          <label class="cm-roster-radio">
            <input type="radio" name="att-${escapeHtml(st.id)}" value="ABSENT" ${
        currentStatus === 'ABSENT' ? 'checked' : ''
      } />
            <span>Vắng</span>
          </label>
          <label class="cm-roster-radio">
            <input type="radio" name="att-${escapeHtml(st.id)}" value="RESCHEDULED" ${
        currentStatus === 'RESCHEDULED' ? 'checked' : ''
      } />
            <span>Đổi lịch</span>
          </label>
        </div>
      `;

      const radios = row.querySelectorAll(`input[name="att-${CSS.escape(st.id)}"]`);
      radios.forEach((rb) => {
        if (rb.value === 'PRESENT') {
          rb.addEventListener('click', () => {
            // Explicit click on pre-selected "Có mặt" marks this student dirty so teacher can save early if desired
            if (!dirtyStudents.has(st.id) && !rec) {
              dirtyStudents.add(st.id);
              statusByStudent[st.id] = 'PRESENT';
              prevStatusByStudent[st.id] = 'PRESENT';
              renderRoster();
            }
          });
        }
        rb.addEventListener('change', () => {
          const val = rb.value;
          if (val === 'RESCHEDULED') {
            openRescheduleModal({
              schedule: event,
              studentId: st.id,
              studentName: st.name,
              onConfirmed: (data) => {
                rescheduleByStudent[st.id] = data;
                statusByStudent[st.id] = 'RESCHEDULED';
                prevStatusByStudent[st.id] = 'RESCHEDULED';
                dirtyStudents.add(st.id);
                renderRoster();
              },
              onCancelled: () => {
                statusByStudent[st.id] = prevStatusByStudent[st.id] || 'PRESENT';
                renderRoster();
              },
            });
          } else {
            delete rescheduleByStudent[st.id];
            statusByStudent[st.id] = val;
            prevStatusByStudent[st.id] = val;
            dirtyStudents.add(st.id);
            renderRoster();
          }
        });
      });

      rosterList.appendChild(row);
    }
  }

  renderRoster();

  bodyEl.querySelector('#cls-all-present').addEventListener('click', () => {
    for (const { student: st } of entries) {
      delete rescheduleByStudent[st.id];
      statusByStudent[st.id] = 'PRESENT';
      prevStatusByStudent[st.id] = 'PRESENT';
      dirtyStudents.add(st.id);
    }
    renderRoster();
  });

  bodyEl.querySelector('#cls-all-absent').addEventListener('click', () => {
    for (const { student: st } of entries) {
      delete rescheduleByStudent[st.id];
      statusByStudent[st.id] = 'ABSENT';
      prevStatusByStudent[st.id] = 'ABSENT';
      dirtyStudents.add(st.id);
    }
    renderRoster();
  });

  bodyEl.querySelector('#cls-all-resched').addEventListener('click', () => {
    openRescheduleModal({
      schedule: event,
      studentId: null,
      studentName: null,
      onConfirmed: (data) => {
        for (const { student: st } of entries) {
          rescheduleByStudent[st.id] = {
            ...data,
            student_id: st.id,
            student_name: st.name,
          };
          statusByStudent[st.id] = 'RESCHEDULED';
          prevStatusByStudent[st.id] = 'RESCHEDULED';
          dirtyStudents.add(st.id);
        }
        renderRoster();
      },
    });
  });

  footerEl.querySelector('#cls-cancel-btn').addEventListener('click', () => modal.close());

  footerEl.querySelector('#cls-edit-sch').addEventListener('click', () => {
    modal.close();
    openScheduleModal({ schedule: event, onSaved });
  });

  const delReschedBtn = footerEl.querySelector('#cls-del-resched');
  if (delReschedBtn) {
    delReschedBtn.addEventListener('click', () => {
      confirmDialog({
        title: 'Hủy ca đổi lịch',
        message:
          'Bạn có chắc muốn xóa ca đổi lịch này?\nCa học cũ sẽ được tự động khôi phục lại trên lịch.',
        confirmText: 'Xóa & khôi phục',
        isDanger: true,
        onConfirm: async () => {
          await api.deleteSchedule(event.id);
          showToast('Đã xóa ca đổi lịch và khôi phục ca học cũ.', 'success');
          modal.close();
          if (onSaved) onSaved();
        },
      });
    });
  }

  footerEl.querySelector('#cls-save-btn').addEventListener('click', async () => {
    modal.setError('');
    if (entries.length === 0) {
      modal.close();
      return;
    }

    if (dirtyStudents.size === 0) {
      showToast(
        isDue
          ? 'Chưa có thay đổi điểm danh nào.'
          : 'Chưa có thay đổi. Hệ thống sẽ tự động tính Có mặt khi hết giờ học.',
        'info'
      );
      modal.close();
      return;
    }

    const items = [];
    for (const { student: st, attendance: rec } of entries) {
      if (!dirtyStudents.has(st.id)) continue;
      const status = statusByStudent[st.id] || 'PRESENT';
      const rData = rescheduleByStudent[st.id];
      let note = '';
      let reschedulePayload = null;

      if (status === 'RESCHEDULED') {
        if (rData) {
          reschedulePayload = {
            mode: rData.mode || 'existing',
            target_class_id: rData.target_class_id || null,
            new_class_name: rData.new_class_name || null,
            date: rData.date,
            start_time: rData.start_time,
            end_time: rData.end_time,
            location: rData.location || 'Phòng học 1',
          };
        } else if (rec?.status === 'RESCHEDULED') {
          note = rec.note || '';
        } else {
          modal.setError(`Vui lòng chọn lớp/giờ đổi lịch cho ${st.name}.`);
          return;
        }
      }

      items.push({
        student_id: st.id,
        status,
        note,
        reschedule: reschedulePayload,
      });
    }

    try {
      await api.markBatchAttendance({
        schedule_id: event.id,
        attendance_date: event.date,
        items,
      });
      showToast('Đã lưu điểm danh lớp học thành công.', 'success');
      modal.close();
      if (onSaved) onSaved();
    } catch (err) {
      modal.setError(err.message || 'Lỗi khi lưu điểm danh.');
    }
  });
}

/**
 * 4. Reschedule Modal (2-tab stack-safe modal: Existing Class vs Create New Class)
 */
export async function openRescheduleModal({
  schedule,
  studentId = null,
  studentName = null,
  onConfirmed,
  onCancelled = null,
} = {}) {
  ensureModalStyles();

  const resolvedStudentId = studentId || schedule?.student_id || null;
  let resolvedStudentName = studentName || schedule?.student_name || 'Học sinh';
  if (resolvedStudentId && !studentName) {
    try {
      const st = await api.getStudent(resolvedStudentId);
      if (st?.name) resolvedStudentName = st.name;
    } catch (_) {
      // ignore
    }
  }

  let offlineClasses = [];
  try {
    offlineClasses = await api.getClasses({ class_type: 'OFFLINE' });
  } catch (err) {
    showToast(err.message || 'Không thể tải danh sách lớp Offline.', 'error');
    if (onCancelled) onCancelled();
    return;
  }

  const classOptions = [];
  if (schedule?.class_id) {
    const currName = schedule.class_name || 'Lớp hiện tại';
    classOptions.push({
      key: `keep_${schedule.class_id}`,
      label: `-- Giữ nguyên lớp (${currName}) --`,
      classId: schedule.class_id,
      className: currName,
      isFull: false,
      isKeepCurrent: true,
      infoText: `Giữ nguyên lớp học hiện tại (${currName})`,
    });
  }

  for (const c of offlineClasses) {
    const count = c.current_student_count ?? 0;
    const max = c.max_students ?? 6;
    const isFull = count >= max;
    const rem = Math.max(0, max - count);
    classOptions.push({
      key: c.id,
      label: isFull
        ? `🔴 [ĐÃ ĐỦ SĨ SỐ] ${c.name} (${count}/${max})`
        : `🟢 ${c.name} (Còn ${rem}/${max} chỗ)`,
      classId: c.id,
      className: c.name,
      count,
      max,
      rem,
      isFull,
      isKeepCurrent: false,
      infoText: isFull
        ? `⛔ Lớp '${c.name}' đã ĐỦ sĩ số (${count}/${max}). Không thể chọn lớp này!`
        : `✓ Lớp '${c.name}' còn ${rem} chỗ trống (${count}/${max}) - Có thể chuyển vào`,
    });
  }

  if (classOptions.length === 0) {
    classOptions.push({
      key: 'empty',
      label: '-- Chưa có lớp offline nào --',
      classId: null,
      className: '',
      isFull: false,
      isKeepCurrent: false,
      infoText: 'Chưa có lớp offline nào. Hãy sang tab "+ Tạo lớp mới".',
    });
  }

  const classTitle = schedule?.class_name || schedule?.lesson_title || '';
  let confirmedFlag = false;

  const modal = openModal({
    title: `Đổi lịch học (Lớp Offline): ${resolvedStudentName}`,
    subtitle: `Buổi gốc: ${schedule?.date || ''} (${schedule?.start_time || ''} - ${
      schedule?.end_time || ''
    }) • ${classTitle}`,
    size: 'md',
    bodyHtml: `
      <div>
        <div class="segmented-control cm-tabs-full" style="margin-bottom:14px;">
          <button type="button" class="segmented-btn active" data-tab="EXISTING">Chuyển vào lớp có sẵn</button>
          <button type="button" class="segmented-btn" data-tab="NEW">+ Tạo lớp mới (Chưa có)</button>
        </div>

        <div id="res-panel-existing" class="cm-stack">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="res-class-select">Chuyển qua lớp Offline nào? *</label>
            <select id="res-class-select" class="form-select">
              ${classOptions
                .map((o) => `<option value="${escapeHtml(o.key)}">${escapeHtml(o.label)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="cm-badge-wrap" id="res-class-badges"></div>
          <div class="cm-status-box avail" id="res-status-box"></div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="res-session-select">Lịch ngày học của lớp: *</label>
            <select id="res-session-select" class="form-select">
              <option>-- Đang tải lịch học --</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <div class="form-label">Khung giờ học (Tự động theo lớp):</div>
            <div class="cm-time-display" id="res-time-display">⏰ --:-- - --:--</div>
          </div>
        </div>

        <div id="res-panel-new" class="cm-stack" style="display:none;">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="res-new-name">Tên lớp mới: *</label>
            <input id="res-new-name" class="form-input" type="text" placeholder="Ví dụ: Lớp Piano Nhí Cơ Bản K2" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <div class="form-label">Ngày / thứ học: * (Chọn ngày trên bảng bên dưới)</div>
            <div id="res-new-picker"></div>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <div class="form-label">Giờ học: * (Tuyệt đối không trùng các lớp đã có sẵn)</div>
            <div class="form-row">
              <input id="res-new-st" class="form-input" type="text" value="${escapeHtml(
                schedule?.start_time || '17:30'
              )}" />
              <input id="res-new-et" class="form-input" type="text" value="${escapeHtml(
                schedule?.end_time || '19:00'
              )}" />
            </div>
          </div>
          <div class="cm-quick-slots">
            <button type="button" class="cm-slot-chip" data-st="08:30" data-et="09:30">08:30-09:30</button>
            <button type="button" class="cm-slot-chip" data-st="14:00" data-et="15:30">14:00-15:30</button>
            <button type="button" class="cm-slot-chip" data-st="17:30" data-et="19:00">17:30-19:00</button>
            <button type="button" class="cm-slot-chip" data-st="19:30" data-et="20:30">19:30-20:30</button>
          </div>
          <div class="cm-feedback" id="res-new-conflict"></div>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-outline" id="res-cancel-btn">Hủy</button>
      <button type="button" class="btn btn-primary" id="res-confirm-btn">Xác nhận đổi lịch</button>
    `,
  });

  // Ensure cancelling via Escape, X button, or backdrop calls onCancelled
  const origClose = modal.close.bind(modal);
  modal.close = () => {
    origClose();
    if (!confirmedFlag && onCancelled) {
      onCancelled();
    }
  };

  const bodyEl = modal.bodyEl;
  const footerEl = modal.footerEl;

  const panelExisting = bodyEl.querySelector('#res-panel-existing');
  const panelNew = bodyEl.querySelector('#res-panel-new');
  const classSelect = bodyEl.querySelector('#res-class-select');
  const badgesWrap = bodyEl.querySelector('#res-class-badges');
  const statusBox = bodyEl.querySelector('#res-status-box');
  const sessionSelect = bodyEl.querySelector('#res-session-select');
  const timeDisplay = bodyEl.querySelector('#res-time-display');
  const confirmBtn = footerEl.querySelector('#res-confirm-btn');
  const newNameInput = bodyEl.querySelector('#res-new-name');
  const newStInput = bodyEl.querySelector('#res-new-st');
  const newEtInput = bodyEl.querySelector('#res-new-et');
  const newConflictEl = bodyEl.querySelector('#res-new-conflict');

  let activeMode = 'EXISTING';
  let currentSessions = [];
  let newClassDate = addDaysIso(schedule?.date || todayIso(), 7);
  let newConflictValid = true;
  const fetchDayEvents = createWeekLookup();

  badgesWrap.innerHTML = '';
  for (const opt of classOptions) {
    if (opt.isKeepCurrent || !opt.classId) continue;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `cm-class-chip ${opt.isFull ? 'full' : 'avail'}`;
    chip.textContent = opt.isFull
      ? `🔴 ${opt.className} (ĐÃ ĐỦ: ${opt.count}/${opt.max})`
      : `🟢 ${opt.className} (Còn ${opt.rem}/${opt.max})`;
    chip.addEventListener('click', () => {
      classSelect.value = opt.key;
      onClassChanged();
    });
    badgesWrap.appendChild(chip);
  }

  function updateSessionTimeDisplay() {
    const idx = Number(sessionSelect.value);
    const s = currentSessions[idx];
    if (!s) return;
    let dur = 60;
    if (validateTimeFormat(s.start_time) && validateTimeFormat(s.end_time)) {
      dur = timeToMinutes(s.end_time) - timeToMinutes(s.start_time);
    }
    timeDisplay.textContent = `⏰ ${s.start_time}  đến  ${s.end_time}  (${dur} phút)`;
  }

  async function onClassChanged() {
    modal.setError('');
    const opt = classOptions.find((o) => o.key === classSelect.value) || classOptions[0];
    if (opt.isFull) {
      statusBox.className = 'cm-status-box full';
      statusBox.textContent = opt.infoText;
      confirmBtn.disabled = true;
      modal.setError('Lớp này đã đủ số lượng học sinh. Vui lòng chọn lớp khác còn chỗ!');
    } else {
      statusBox.className = 'cm-status-box avail';
      statusBox.textContent = opt.infoText;
      confirmBtn.disabled = false;
    }

    if (!opt.classId) {
      currentSessions = [];
      sessionSelect.innerHTML = '<option value="-1">-- Không có lịch --</option>';
      timeDisplay.textContent = '⏰ --:--';
      return;
    }

    sessionSelect.innerHTML = '<option value="-1">-- Đang tải lịch học --</option>';
    try {
      const sessions = await api.getClassUpcomingSessions(opt.classId, schedule?.date || todayIso());
      currentSessions = Array.isArray(sessions) && sessions.length > 0 ? sessions : [];
    } catch (_) {
      currentSessions = [];
    }

    if (currentSessions.length === 0) {
      currentSessions = [
        {
          date: schedule?.date || todayIso(),
          start_time: schedule?.start_time || '17:30',
          end_time: schedule?.end_time || '19:00',
          location: schedule?.location || 'Phòng học 1',
        },
      ];
    }

    const refIso = schedule?.date || todayIso();
    const refMs = parseIsoDate(refIso).getTime();
    let bestIdx = 0;
    let minDiff = Infinity;

    sessionSelect.innerHTML = currentSessions
      .map((s, idx) => {
        const wVn = WEEKDAY_VN[getWeekdayMon0(s.date)];
        const dDisp = formatDateDisplay(s.date);
        const diff = Math.round((parseIsoDate(s.date).getTime() - refMs) / 86400000);
        if (diff >= 0 && diff < minDiff) {
          minDiff = diff;
          bestIdx = idx;
        }
        return `<option value="${idx}">${escapeHtml(wVn)}, ${escapeHtml(dDisp)} (${escapeHtml(
          s.start_time
        )} - ${escapeHtml(s.end_time)})</option>`;
      })
      .join('');

    sessionSelect.value = String(bestIdx);
    updateSessionTimeDisplay();
  }

  sessionSelect.addEventListener('change', updateSessionTimeDisplay);
  classSelect.addEventListener('change', onClassChanged);

  async function checkNewClassConflict() {
    const st = newStInput.value.trim();
    const et = newEtInput.value.trim();

    if (!validateTimeFormat(st) || !validateTimeFormat(et) || timeToMinutes(et) <= timeToMinutes(st)) {
      newConflictEl.className = 'cm-feedback warn';
      newConflictEl.textContent =
        '⚠️ Giờ học không hợp lệ (HH:MM) hoặc giờ kết thúc trước giờ bắt đầu.';
      newConflictValid = false;
      confirmBtn.disabled = true;
      return false;
    }

    try {
      const dayEvents = await fetchDayEvents(newClassDate);
      const conflicts = dayEvents.filter(
        (ex) => ex.status !== 'CANCELLED' && isTimeOverlap(st, et, ex.start_time, ex.end_time)
      );
      if (conflicts.length > 0) {
        const desc = conflicts
          .map((c) => `'${c.lesson_title || c.class_name || 'Ca học khác'}' (${c.start_time}-${c.end_time})`)
          .join(', ');
        newConflictEl.className = 'cm-feedback err';
        newConflictEl.textContent = `❌ Trùng giờ với: ${desc}! Vui lòng chọn giờ khác.`;
        newConflictValid = false;
        confirmBtn.disabled = true;
        return false;
      }
      newConflictEl.className = 'cm-feedback ok';
      newConflictEl.textContent = '✓ Khung giờ học trống, tuyệt đối không bị trùng lớp nào.';
      newConflictValid = true;
      confirmBtn.disabled = false;
      return true;
    } catch (_) {
      newConflictEl.className = 'cm-feedback ok';
      newConflictEl.textContent = '✓ Sẵn sàng tạo lớp mới.';
      newConflictValid = true;
      confirmBtn.disabled = false;
      return true;
    }
  }

  renderCalendarPicker(bodyEl.querySelector('#res-new-picker'), {
    mode: 'single',
    initialDate: newClassDate,
    onSelect: (iso) => {
      newClassDate = iso;
      checkNewClassConflict();
    },
  });

  newStInput.addEventListener('input', checkNewClassConflict);
  newEtInput.addEventListener('input', checkNewClassConflict);
  bodyEl.querySelectorAll('.cm-slot-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      newStInput.value = btn.dataset.st;
      newEtInput.value = btn.dataset.et;
      checkNewClassConflict();
    });
  });

  bodyEl.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      bodyEl.querySelectorAll('[data-tab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeMode = btn.dataset.tab;
      modal.setError('');

      if (activeMode === 'EXISTING') {
        panelNew.style.display = 'none';
        panelExisting.style.display = 'flex';
        confirmBtn.textContent = 'Xác nhận đổi lịch';
        onClassChanged();
      } else {
        panelExisting.style.display = 'none';
        panelNew.style.display = 'flex';
        confirmBtn.textContent = 'Xác nhận tạo lớp & đổi lịch';
        checkNewClassConflict();
      }
    });
  });

  footerEl.querySelector('#res-cancel-btn').addEventListener('click', () => modal.close());

  confirmBtn.addEventListener('click', async () => {
    modal.setError('');
    if (activeMode === 'EXISTING') {
      const opt = classOptions.find((o) => o.key === classSelect.value) || classOptions[0];
      if (opt.isFull) {
        modal.setError('Lớp này đã đủ số lượng học sinh, không thể chuyển vào!');
        return;
      }
      if (!opt.classId) {
        modal.setError('Vui lòng chọn một lớp học offline hợp lệ.');
        return;
      }
      const sess = currentSessions[Number(sessionSelect.value)];
      if (!sess) {
        modal.setError('Vui lòng chọn một ngày học từ danh sách của lớp.');
        return;
      }

      const data = {
        mode: 'existing',
        student_id: resolvedStudentId,
        student_name: resolvedStudentName,
        target_class_id: opt.classId,
        target_class_name: opt.className,
        date: sess.date,
        start_time: sess.start_time,
        end_time: sess.end_time,
        location: sess.location || 'Phòng học 1',
        online_url: null,
        note: '',
        lesson_title: resolvedStudentId
          ? `[Học bù] ${resolvedStudentName} - ${opt.className}`
          : `[Đổi lịch] ${opt.className}`,
      };
      confirmedFlag = true;
      modal.close();
      if (onConfirmed) onConfirmed(data);
    } else {
      const newName = newNameInput.value.trim();
      if (!newName) {
        modal.setError('Vui lòng nhập tên cho lớp học mới.');
        return;
      }
      const ok = await checkNewClassConflict();
      if (!ok || !newConflictValid) {
        modal.setError('Giờ học không hợp lệ hoặc đang bị trùng lớp khác.');
        return;
      }
      const st = newStInput.value.trim();
      const et = newEtInput.value.trim();
      const data = {
        mode: 'new',
        student_id: resolvedStudentId,
        student_name: resolvedStudentName,
        target_class_id: null,
        new_class_name: newName,
        target_class_name: newName,
        date: newClassDate,
        start_time: st,
        end_time: et,
        location: 'Phòng học 1',
        online_url: null,
        note: '',
        lesson_title: resolvedStudentId
          ? `[Học bù] ${resolvedStudentName} - ${newName}`
          : `${newName}`,
      };
      confirmedFlag = true;
      modal.close();
      if (onConfirmed) onConfirmed(data);
    }
  });

  await onClassChanged();
}

/**
 * 5. Holiday Modal (2-tab: Đặt lịch nghỉ mới & Danh sách lịch nghỉ)
 */
export async function openHolidayModal({ initialTab = 'create', initialDate = null, onSaved } = {}) {
  ensureModalStyles();

  const initDate = initialDate || todayIso();
  const initEndDate = addDaysIso(initDate, 2);

  let holidays = [];
  try {
    holidays = await api.getHolidays();
  } catch (_) {
    holidays = [];
  }

  let activeTab = initialTab === 'list' ? 'list' : 'create';
  let holidayType = 'SINGLE';

  const modal = openModal({
    title: '🏖️ Đặt lịch nghỉ dạy',
    subtitle: 'Tạm hoãn ca dạy khi bận / nghỉ lễ và quản lý xóa lịch nghỉ',
    size: 'md',
    bodyHtml: `
      <div>
        <div class="segmented-control cm-tabs-full" style="margin-bottom:14px;">
          <button type="button" class="segmented-btn ${
            activeTab === 'create' ? 'active' : ''
          }" data-htab="create">➕ Đặt lịch nghỉ mới</button>
          <button type="button" class="segmented-btn ${
            activeTab === 'list' ? 'active' : ''
          }" data-htab="list" id="hol-tab-list-btn">📋 Danh sách lịch nghỉ (${
      holidays.length
    })</button>
        </div>

        <div id="hol-panel-create" class="cm-stack" style="display:${
          activeTab === 'create' ? 'flex' : 'none'
        };">
          <div style="display:flex; align-items:center; gap:16px; flex-wrap:wrap;">
            <span class="form-label">Hình thức nghỉ: *</span>
            <label style="display:inline-flex; align-items:center; gap:6px; font-weight:700; font-size:13.5px; cursor:pointer;">
              <input type="radio" name="hol-type" value="SINGLE" checked />
              <span>Nghỉ 1 ngày</span>
            </label>
            <label style="display:inline-flex; align-items:center; gap:6px; font-weight:700; font-size:13.5px; cursor:pointer;">
              <input type="radio" name="hol-type" value="RANGE" />
              <span>Nghỉ nhiều ngày</span>
            </label>
          </div>

          <div id="hol-calendar-picker"></div>

          <div style="background:var(--bg-card); border:1px solid var(--border-subtle); border-radius:10px; padding:10px 12px; display:flex; flex-direction:column; gap:8px;">
            <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
              <span class="form-label">⏰ Khung giờ nghỉ:</span>
              <label style="display:inline-flex; align-items:center; gap:6px; font-weight:700; font-size:13px; cursor:pointer;">
                <input type="checkbox" id="hol-all-day" checked />
                <span>Nghỉ cả ngày</span>
              </label>
            </div>
            <div id="hol-time-inputs" style="display:none; flex-direction:column; gap:8px;">
              <div class="form-row">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label" for="hol-st">Từ giờ:</label>
                  <input id="hol-st" class="form-input" type="text" value="08:00" />
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label" for="hol-et">Đến giờ:</label>
                  <input id="hol-et" class="form-input" type="text" value="12:00" />
                </div>
              </div>
              <div class="cm-quick-slots">
                <button type="button" class="cm-slot-chip" data-hst="08:00" data-het="12:00">Sáng (08:00-12:00)</button>
                <button type="button" class="cm-slot-chip" data-hst="14:00" data-het="17:30">Chiều (14:00-17:30)</button>
                <button type="button" class="cm-slot-chip" data-hst="17:30" data-het="21:00">Tối (17:30-21:00)</button>
              </div>
            </div>
          </div>

          <div class="cm-info-callout">
            ℹ️ Các ca học trong khung thời gian nghỉ sẽ tạm ngưng. Học sinh không bị trừ số buổi học.
          </div>
        </div>

        <div id="hol-panel-list" class="cm-stack" style="display:${
          activeTab === 'list' ? 'flex' : 'none'
        }; max-height:420px; overflow-y:auto;"></div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-outline" id="hol-close-btn">Đóng</button>
      <button type="button" class="btn btn-primary" id="hol-save-btn" style="display:${
        activeTab === 'create' ? 'inline-flex' : 'none'
      };">Xác nhận đặt lịch nghỉ</button>
    `,
  });

  const bodyEl = modal.bodyEl;
  const footerEl = modal.footerEl;
  const panelCreate = bodyEl.querySelector('#hol-panel-create');
  const panelList = bodyEl.querySelector('#hol-panel-list');
  const pickerContainer = bodyEl.querySelector('#hol-calendar-picker');
  const allDayCb = bodyEl.querySelector('#hol-all-day');
  const timeInputsWrap = bodyEl.querySelector('#hol-time-inputs');
  const stInput = bodyEl.querySelector('#hol-st');
  const etInput = bodyEl.querySelector('#hol-et');
  const saveBtn = footerEl.querySelector('#hol-save-btn');
  const listTabBtn = bodyEl.querySelector('#hol-tab-list-btn');

  const pickerHandle = renderCalendarPicker(pickerContainer, {
    mode: 'single',
    initialDate: initDate,
    initialEndDate: initEndDate,
    onSelect: () => modal.setError(''),
    onRangeSelect: () => modal.setError(''),
  });

  bodyEl.querySelectorAll('input[name="hol-type"]').forEach((rb) => {
    rb.addEventListener('change', () => {
      holidayType = rb.value;
      pickerHandle.setMode(holidayType === 'RANGE' ? 'range' : 'single');
      modal.setError('');
    });
  });

  allDayCb.addEventListener('change', () => {
    timeInputsWrap.style.display = allDayCb.checked ? 'none' : 'flex';
  });

  bodyEl.querySelectorAll('.cm-slot-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      stInput.value = btn.dataset.hst;
      etInput.value = btn.dataset.het;
    });
  });

  async function renderHolidayList() {
    try {
      holidays = await api.getHolidays();
    } catch (_) {
      // keep existing
    }
    listTabBtn.textContent = `📋 Danh sách lịch nghỉ (${holidays.length})`;

    if (!holidays.length) {
      panelList.innerHTML = `
        <div style="text-align:center; padding:36px 16px; color:var(--text-secondary); font-size:13.5px;">
          Hiện chưa có lịch nghỉ dạy nào.<br/>
          Bạn có thể sang tab 'Đặt lịch nghỉ mới' để tạo thêm.
        </div>
      `;
      return;
    }

    panelList.innerHTML = '';
    for (const h of holidays) {
      const dateLbl =
        h.start_date === h.end_date
          ? `📅 Ngày nghỉ: ${formatDateDisplay(h.start_date)} (${h.start_date})`
          : `📅 Từ ngày: ${formatDateDisplay(h.start_date)} đến ${formatDateDisplay(h.end_date)}`;
      const timeText =
        h.is_all_day !== false ? 'Cả ngày' : `${h.start_time || '00:00'} - ${h.end_time || '23:59'}`;

      const card = document.createElement('div');
      card.className = 'cm-holiday-card';
      card.innerHTML = `
        <div>
          <div style="font-size:13.5px; font-weight:700; color:#DC2626;">🏖️ LỊCH NGHỈ DẠY</div>
          <div style="font-size:12.5px; font-weight:700; color:#991B1B; margin-top:3px;">${escapeHtml(
            dateLbl
          )}</div>
          <div style="font-size:12px; color:#7F1D1D; margin-top:2px;">⏰ Khung giờ: ${escapeHtml(
            timeText
          )}</div>
        </div>
        <button type="button" class="btn btn-danger btn-sm js-hol-del">🗑️ Xóa</button>
      `;

      card.querySelector('.js-hol-del').addEventListener('click', () => {
        confirmDialog({
          title: 'Xóa lịch nghỉ',
          message:
            'Bạn có chắc muốn xóa lịch nghỉ này? Tất cả các ca dạy trong thời gian này sẽ được kích hoạt lại bình thường.',
          confirmText: 'Xóa lịch nghỉ',
          isDanger: true,
          onConfirm: async () => {
            await api.deleteHoliday(h.id);
            showToast('Đã xóa lịch nghỉ và khôi phục các ca dạy thành công.', 'success');
            await renderHolidayList();
            if (onSaved) onSaved();
          },
        });
      });

      panelList.appendChild(card);
    }
  }

  bodyEl.querySelectorAll('[data-htab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      bodyEl.querySelectorAll('[data-htab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTab = btn.dataset.htab;
      modal.setError('');
      if (activeTab === 'create') {
        panelList.style.display = 'none';
        panelCreate.style.display = 'flex';
        saveBtn.style.display = 'inline-flex';
      } else {
        panelCreate.style.display = 'none';
        panelList.style.display = 'flex';
        saveBtn.style.display = 'none';
        renderHolidayList();
      }
    });
  });

  if (activeTab === 'list') {
    await renderHolidayList();
  }

  footerEl.querySelector('#hol-close-btn').addEventListener('click', () => modal.close());

  saveBtn.addEventListener('click', async () => {
    modal.setError('');
    const isRange = holidayType === 'RANGE';
    const isAllDay = allDayCb.checked;

    let startDateStr;
    let endDateStr;
    if (isRange) {
      [startDateStr, endDateStr] = pickerHandle.getRange();
    } else {
      startDateStr = pickerHandle.getDate();
      endDateStr = startDateStr;
    }

    let st = '00:00';
    let et = '23:59';

    if (!isAllDay) {
      st = stInput.value.trim();
      et = etInput.value.trim();
      if (!validateTimeFormat(st) || !validateTimeFormat(et)) {
        modal.setError('Định dạng giờ không hợp lệ (HH:MM).');
        return;
      }
      if (startDateStr === endDateStr && timeToMinutes(et) <= timeToMinutes(st)) {
        modal.setError('Giờ kết thúc phải sau giờ bắt đầu.');
        return;
      }
    }

    try {
      await api.createHoliday({
        title: 'Nghỉ dạy',
        start_date: startDateStr,
        end_date: endDateStr,
        start_time: st,
        end_time: et,
        is_all_day: isAllDay,
      });

      const timeDesc = isAllDay ? 'cả ngày' : `${st} - ${et}`;
      const msg =
        startDateStr === endDateStr
          ? `Đã đặt lịch nghỉ ngày ${formatDateDisplay(startDateStr)} (${timeDesc}).`
          : `Đã đặt lịch nghỉ từ ${formatDateDisplay(startDateStr)} đến ${formatDateDisplay(
              endDateStr
            )}.`;

      showToast(`🏖️ ${msg}`, 'success');
      modal.close();
      if (onSaved) onSaved();
    } catch (err) {
      modal.setError(`Lỗi: ${err.message || 'Không thể đặt lịch nghỉ.'}`);
    }
  });
}

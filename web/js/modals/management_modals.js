/**
 * Management Modals: Student, Quick Lessons, Payment, and Class dialogs.
 * Mirrors frontend/dialogs/student_dialog.py, quick_lessons_dialog.py,
 * payment_dialog.py, and class_dialog.py.
 */

import { api } from '../api.js';
import {
  showToast,
  openModal,
  formatVnd,
  todayIso,
  escapeHtml,
  iconSvg,
} from '../components.js';

const WEEKDAY_NAMES = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật'];

const TIME_SLOT_PRESETS = [
  '17:30 - 18:30',
  '18:00 - 19:00',
  '18:30 - 19:30',
  '19:00 - 20:00',
  '19:30 - 20:30',
  '20:00 - 21:00',
  '08:00 - 09:00',
  '09:00 - 10:00',
  '10:00 - 11:00',
  '14:00 - 15:00',
  '15:00 - 16:00',
  '16:00 - 17:00',
  'Tự nhập giờ...',
];

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function validateTimeFormat(str) {
  return TIME_REGEX.test(String(str || '').trim());
}

function timeToMinutes(str) {
  const [h, m] = String(str || '').trim().split(':').map(Number);
  return h * 60 + m;
}

function isTimeOverlap(startA, endA, startB, endB) {
  const sA = timeToMinutes(startA);
  const eA = timeToMinutes(endA);
  const sB = timeToMinutes(startB);
  const eB = timeToMinutes(endB);
  return Math.max(sA, sB) < Math.min(eA, eB);
}

function sanitizePhone(raw) {
  let cleaned = String(raw || '').trim().replace(/[\s\-.]/g, '');
  if (cleaned.startsWith('+84')) {
    cleaned = '0' + cleaned.slice(3);
  }
  return cleaned;
}

function validatePhone(phone) {
  return /^(0|\+84)[0-9]{8,10}$/.test(String(phone || '').trim());
}

function parseMoneyInput(raw) {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[.,\s₫đĐ]/g, '');
  if (!cleaned) return 0;
  if (!/^\d+$/.test(cleaned)) return null;
  const val = Number(cleaned);
  return Number.isSafeInteger(val) && val >= 0 ? val : null;
}

function getLessonsStatusMeta(rem) {
  if (rem <= 0) {
    return { text: '⚠️ Hết số buổi (Chưa đóng)', color: 'var(--danger-text)' };
  }
  if (rem <= 2) {
    return { text: `⚡ Sắp hết (${rem} buổi)`, color: 'var(--warning-text)' };
  }
  return { text: `✓ Còn ${rem} buổi học`, color: 'var(--emerald-text)' };
}

// =========================================
// 1. Class Modal
// =========================================

export async function openClassModal({
  classModel = null,
  initialType = 'OFFLINE',
  onSaved = null,
} = {}) {
  let resolvedModel = classModel;
  if (classModel && !Array.isArray(classModel.recurring_slots)) {
    try {
      resolvedModel = await api.getClass(classModel.id);
    } catch {
      resolvedModel = classModel;
    }
  }

  const isEdit = Boolean(resolvedModel);
  const initType = resolvedModel ? resolvedModel.class_type : initialType;
  const initMax = resolvedModel
    ? resolvedModel.max_students
    : initType === 'ONE_ON_ONE'
      ? 1
      : 6;

  const existingSlots = Array.isArray(resolvedModel?.recurring_slots)
    ? resolvedModel.recurring_slots
    : [];
  const initSlotCount =
    isEdit && existingSlots.length > 0
      ? Math.min(3, existingSlots.length)
      : !isEdit && initType === 'OFFLINE'
        ? 2
        : 0;

  const defaultDays = [0, 3, 2, 5]; // Thứ 2, Thứ 5, Thứ 4, Thứ 7
  const defaultTimes = [
    ['17:30', '19:00'],
    ['17:30', '19:00'],
    ['19:00', '20:30'],
  ];

  let slotRowsState = Array.from({ length: 3 }, (_, idx) => {
    const pre = existingSlots[idx];
    return {
      day_idx: pre ? Number(pre.day_idx) : defaultDays[idx % defaultDays.length],
      start_time: pre ? pre.start_time : defaultTimes[idx % defaultTimes.length][0],
      end_time: pre ? pre.end_time : defaultTimes[idx % defaultTimes.length][1],
    };
  });

  const bodyHtml = `
    <div class="form-group">
      <label class="form-label" for="cls-type">Loại lớp:</label>
      <select id="cls-type" class="form-select" ${isEdit ? 'disabled' : ''}>
        <option value="OFFLINE" ${initType === 'OFFLINE' ? 'selected' : ''}>Lớp Offline</option>
        <option value="ONLINE" ${initType === 'ONLINE' ? 'selected' : ''}>Lớp Online</option>
        <option value="ONE_ON_ONE" ${initType === 'ONE_ON_ONE' ? 'selected' : ''}>1 Kèm 1</option>
      </select>
    </div>

    <div class="form-group">
      <label class="form-label" for="cls-name">Tên lớp: *</label>
      <input
        id="cls-name"
        type="text"
        class="form-input"
        placeholder="Ví dụ: Lớp Piano Nhí Cơ Bản 1"
        value="${escapeHtml(resolvedModel?.name || '')}"
        ${isEdit && resolvedModel?.class_type === 'OFFLINE' ? 'disabled' : ''}
      />
    </div>

    <div class="form-group">
      <label class="form-label" for="cls-max">Sĩ số tối đa: *</label>
      <input
        id="cls-max"
        type="number"
        min="1"
        class="form-input"
        value="${escapeHtml(String(initMax))}"
        ${initType === 'ONE_ON_ONE' ? 'disabled' : ''}
      />
      <div id="cls-rule-hint" class="form-hint" style="margin-top: 2px;"></div>
    </div>

    <div id="cls-slots-section" style="margin-top: 8px; padding-top: 12px; border-top: 1px solid var(--border-subtle);">
      <div class="form-group" style="margin-bottom: 10px;">
        <label class="form-label" for="cls-slot-count">🗓️ Suất học trong tuần:</label>
        <select id="cls-slot-count" class="form-select">
          <option value="0" ${initSlotCount === 0 ? 'selected' : ''}>Chưa xếp lịch suất học</option>
          <option value="1" ${initSlotCount === 1 ? 'selected' : ''}>1 buổi / tuần</option>
          <option value="2" ${initSlotCount === 2 ? 'selected' : ''}>2 buổi / tuần</option>
          <option value="3" ${initSlotCount === 3 ? 'selected' : ''}>3 buổi / tuần</option>
        </select>
      </div>
      <div id="cls-slots-container" style="display: flex; flex-direction: column; gap: 8px;"></div>
    </div>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-outline" data-action="cancel">Hủy</button>
    <button type="button" class="btn btn-primary" data-action="save">Lưu lớp học</button>
  `;

  openModal({
    title: isEdit ? 'Chỉnh sửa lớp học' : 'Thêm lớp học mới',
    subtitle: 'Quy định sĩ số, hình thức giảng dạy và xếp lịch suất học cố định',
    size: 'md',
    bodyHtml,
    footerHtml,
    onMount: (ctrl) => {
      const selType = ctrl.bodyEl.querySelector('#cls-type');
      const inpName = ctrl.bodyEl.querySelector('#cls-name');
      const inpMax = ctrl.bodyEl.querySelector('#cls-max');
      const ruleHint = ctrl.bodyEl.querySelector('#cls-rule-hint');
      const slotsSection = ctrl.bodyEl.querySelector('#cls-slots-section');
      const selSlotCount = ctrl.bodyEl.querySelector('#cls-slot-count');
      const slotsContainer = ctrl.bodyEl.querySelector('#cls-slots-container');
      const btnCancel = ctrl.footerEl.querySelector('[data-action="cancel"]');
      const btnSave = ctrl.footerEl.querySelector('[data-action="save"]');

      function syncSlotRowsFromDom() {
        slotsContainer.querySelectorAll('[data-slot-idx]').forEach((rowEl) => {
          const idx = Number(rowEl.dataset.slotIdx);
          slotRowsState[idx] = {
            day_idx: Number(rowEl.querySelector('[data-field="day"]').value),
            start_time: rowEl.querySelector('[data-field="start"]').value.trim(),
            end_time: rowEl.querySelector('[data-field="end"]').value.trim(),
          };
        });
      }

      function renderSlots() {
        const count = Number(selSlotCount.value) || 0;
        if (count <= 0) {
          slotsContainer.innerHTML = '';
          return;
        }
        slotsContainer.innerHTML = Array.from({ length: count }, (_, idx) => {
          const st = slotRowsState[idx];
          return `
            <div data-slot-idx="${idx}" style="background: var(--bg-muted); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 10px 12px;">
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
                <span class="fw-bold" style="min-width: 56px; font-size: 12.5px;">Suất ${idx + 1}:</span>
                <select class="form-select" data-field="day" style="width: 130px; height: 34px; font-size: 12.5px;">
                  ${WEEKDAY_NAMES.map(
                    (name, wIdx) =>
                      `<option value="${wIdx}" ${st.day_idx === wIdx ? 'selected' : ''}>${name}</option>`
                  ).join('')}
                </select>
                <span class="text-secondary" style="font-size: 12px;">Từ:</span>
                <input type="text" class="form-input" data-field="start" value="${escapeHtml(st.start_time)}" placeholder="HH:MM" style="width: 80px; height: 34px; text-align: center;" />
                <span class="text-secondary" style="font-size: 12px;">đến</span>
                <input type="text" class="form-input" data-field="end" value="${escapeHtml(st.end_time)}" placeholder="HH:MM" style="width: 80px; height: 34px; text-align: center;" />
              </div>
            </div>
          `;
        }).join('');
      }

      function updateTypeUI() {
        const typeVal = selType.value;
        if (typeVal === 'ONE_ON_ONE') {
          inpMax.value = '1';
          inpMax.disabled = true;
          slotsSection.style.display = 'none';
        } else {
          inpMax.disabled = false;
          if (!inpMax.value || inpMax.value === '1') {
            inpMax.value = isEdit ? String(resolvedModel.max_students) : '6';
          }
          slotsSection.style.display = '';
        }

        if (isEdit && resolvedModel?.class_type === 'OFFLINE') {
          ruleHint.textContent = '* Quy tắc: Lớp Offline chỉ cho phép sửa sĩ số tối đa, không thể đổi tên.';
        } else if (typeVal === 'ONE_ON_ONE') {
          ruleHint.textContent = '* Quy tắc: Lớp 1-Kèm-1 luôn cố định sĩ số tối đa = 1.';
        } else {
          ruleHint.textContent = '* Lớp học nhóm cho phép điều chỉnh sĩ số theo phòng và các suất học.';
        }
      }

      selType.addEventListener('change', updateTypeUI);
      selSlotCount.addEventListener('change', () => {
        syncSlotRowsFromDom();
        renderSlots();
      });

      updateTypeUI();
      renderSlots();

      btnCancel?.addEventListener('click', () => ctrl.close());
      btnSave?.addEventListener('click', async () => {
        ctrl.setError('');
        const name = inpName.value.trim();
        if (!name) {
          ctrl.setError('Tên lớp học không được để trống.');
          return;
        }

        const classType = selType.value;
        const maxStudents = Number(inpMax.value);
        if (!Number.isInteger(maxStudents) || maxStudents <= 0) {
          ctrl.setError('Sĩ số tối đa phải là số nguyên lớn hơn 0.');
          return;
        }

        syncSlotRowsFromDom();
        const slotCount = classType === 'ONE_ON_ONE' ? 0 : Number(selSlotCount.value) || 0;
        const parsedSlots = [];

        for (let i = 0; i < slotCount; i++) {
          const s = slotRowsState[i];
          if (!validateTimeFormat(s.start_time) || !validateTimeFormat(s.end_time)) {
            ctrl.setError(`Giờ học '${s.start_time} - ${s.end_time}' không đúng định dạng HH:MM.`);
            return;
          }
          if (timeToMinutes(s.end_time) <= timeToMinutes(s.start_time)) {
            ctrl.setError('Giờ kết thúc phải sau giờ bắt đầu.');
            return;
          }
          parsedSlots.push({
            day_idx: s.day_idx,
            start_time: s.start_time,
            end_time: s.end_time,
          });
        }

        btnSave.disabled = true;
        try {
          let savedClass;
          if (isEdit) {
            savedClass = await api.updateClass(resolvedModel.id, {
              name,
              class_type: classType,
              max_students: maxStudents,
              recurring_slots: classType === 'ONE_ON_ONE' ? null : parsedSlots,
            });
            showToast(`Đã cập nhật lớp "${savedClass.name}"!`, 'success');
          } else {
            savedClass = await api.createClass({
              name,
              class_type: classType,
              max_students: maxStudents,
              recurring_slots: parsedSlots,
            });
            showToast(`Đã thêm lớp "${savedClass.name}"!`, 'success');
          }
          ctrl.close();
          if (typeof onSaved === 'function') {
            await onSaved(savedClass);
          }
        } catch (err) {
          btnSave.disabled = false;
          ctrl.setError(err?.message || 'Không thể lưu lớp học.');
        }
      });
    },
  });
}

// =========================================
// 2. Quick Lessons & Tuition Modal
// =========================================

export function openQuickLessonsModal(student, onSaved = null) {
  if (!student) return;
  const initFee = student.tuition_fee && student.tuition_fee > 0 ? String(student.tuition_fee) : '';

  const bodyHtml = `
    <div style="background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px 14px; margin-bottom: 12px;">
      <div class="form-label" style="margin-bottom: 8px;">🔢 Số buổi học còn lại:</div>
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <button type="button" id="ql-minus" class="btn btn-outline" style="width: 38px; padding: 0; font-size: 14px;">➖</button>
        <input
          id="ql-lessons"
          type="number"
          min="0"
          class="form-input"
          value="${escapeHtml(String(student.remaining_lessons ?? 0))}"
          style="width: 84px; text-align: center; font-size: 16px; font-weight: 700;"
        />
        <button type="button" id="ql-plus" class="btn btn-soft-emerald" style="width: 38px; padding: 0; font-size: 14px;">➕</button>
        <span id="ql-lessons-hint" style="font-size: 12px; font-weight: 700; margin-left: 4px;"></span>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px;">
        <button type="button" class="btn btn-xs btn-outline" data-preset="delta" data-val="1">+1</button>
        <button type="button" class="btn btn-xs btn-outline" data-preset="delta" data-val="-1">-1</button>
        <button type="button" class="btn btn-xs btn-outline" data-preset="delta" data-val="8">+8 buổi</button>
        <button type="button" class="btn btn-xs btn-outline" data-preset="delta" data-val="16">+16 buổi</button>
        <button type="button" class="btn btn-xs btn-outline" data-preset="set" data-val="0">Về 0</button>
      </div>
    </div>

    <div style="background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px 14px;">
      <div class="form-label" style="margin-bottom: 8px;">💰 Mức học phí (VNĐ / khóa):</div>
      <div style="display: flex; align-items: center; gap: 10px;">
        <input
          id="ql-fee"
          type="text"
          class="form-input"
          placeholder="0 (không bắt buộc)"
          value="${escapeHtml(initFee)}"
          style="flex: 1; font-weight: 700;"
        />
        <span id="ql-fee-hint" style="font-size: 12.5px; font-weight: 700; white-space: nowrap;"></span>
      </div>
    </div>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-outline" data-action="cancel">Hủy</button>
    <button type="button" class="btn btn-primary" data-action="save">Cập nhật</button>
  `;

  openModal({
    title: `Điều chỉnh học sinh: ${student.name}`,
    subtitle: `Hiện tại: ${student.remaining_lessons} buổi${student.phone ? ` • SĐT: ${student.phone}` : ''}`,
    size: 'sm',
    bodyHtml,
    footerHtml,
    onMount: (ctrl) => {
      const inpLessons = ctrl.bodyEl.querySelector('#ql-lessons');
      const lblLessonsHint = ctrl.bodyEl.querySelector('#ql-lessons-hint');
      const inpFee = ctrl.bodyEl.querySelector('#ql-fee');
      const lblFeeHint = ctrl.bodyEl.querySelector('#ql-fee-hint');
      const btnMinus = ctrl.bodyEl.querySelector('#ql-minus');
      const btnPlus = ctrl.bodyEl.querySelector('#ql-plus');
      const btnCancel = ctrl.footerEl.querySelector('[data-action="cancel"]');
      const btnSave = ctrl.footerEl.querySelector('[data-action="save"]');

      function updateHints() {
        const val = parseInt(inpLessons.value, 10);
        const safeVal = Number.isFinite(val) ? val : 0;
        if (safeVal <= 0) {
          lblLessonsHint.textContent = '⚠️ Đã hết buổi';
          lblLessonsHint.style.color = 'var(--danger-text)';
        } else if (safeVal <= 2) {
          lblLessonsHint.textContent = `⚡ Sắp hết (${safeVal} buổi)`;
          lblLessonsHint.style.color = 'var(--warning-text)';
        } else {
          lblLessonsHint.textContent = `✓ Còn ${safeVal} buổi`;
          lblLessonsHint.style.color = 'var(--emerald-text)';
        }

        const parsedFee = parseMoneyInput(inpFee.value);
        if (parsedFee === null) {
          lblFeeHint.textContent = '⚠️ Sai định dạng';
          lblFeeHint.style.color = 'var(--warning-text)';
        } else if (parsedFee === 0) {
          lblFeeHint.textContent = '0 ₫';
          lblFeeHint.style.color = 'var(--text-muted)';
        } else {
          lblFeeHint.textContent = `✓ ${formatVnd(parsedFee)}`;
          lblFeeHint.style.color = 'var(--emerald-text)';
        }
      }

      function adjust(delta) {
        const curr = parseInt(inpLessons.value, 10);
        const next = Math.max(0, (Number.isFinite(curr) ? curr : 0) + delta);
        inpLessons.value = String(next);
        updateHints();
      }

      btnMinus.addEventListener('click', () => adjust(-1));
      btnPlus.addEventListener('click', () => adjust(1));
      inpLessons.addEventListener('input', updateHints);
      inpFee.addEventListener('input', updateHints);

      ctrl.bodyEl.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.preset;
          const val = Number(btn.dataset.val);
          if (mode === 'delta') {
            adjust(val);
          } else {
            inpLessons.value = String(Math.max(0, val));
            updateHints();
          }
        });
      });

      updateHints();

      btnCancel?.addEventListener('click', () => ctrl.close());
      btnSave?.addEventListener('click', async () => {
        ctrl.setError('');
        const rawLessons = inpLessons.value.trim();
        const lessonsVal = Number(rawLessons);
        if (!rawLessons || !Number.isInteger(lessonsVal) || lessonsVal < 0) {
          ctrl.setError('Số buổi phải là số nguyên >= 0.');
          return;
        }

        const feeVal = parseMoneyInput(inpFee.value);
        if (feeVal === null || feeVal < 0) {
          ctrl.setError('Học phí phải là số nguyên >= 0.');
          return;
        }

        btnSave.disabled = true;
        try {
          await api.adjustStudentLessons(student.id, {
            value: lessonsVal,
            is_delta: false,
            tuition_fee: feeVal,
          });
          showToast(`Đã cập nhật số buổi cho ${student.name}!`, 'success');
          ctrl.close();
          if (typeof onSaved === 'function') {
            await onSaved();
          }
        } catch (err) {
          btnSave.disabled = false;
          ctrl.setError(err?.message || 'Lỗi cập nhật số buổi.');
        }
      });
    },
  });
}

// =========================================
// 3. Detailed Payment Modal
// =========================================

export async function openPaymentModal({
  preselectedStudentId = null,
  onSaved = null,
} = {}) {
  let students = [];
  try {
    students = await api.getStudents({ active_only: true });
  } catch (err) {
    showToast(err?.message || 'Không thể tải danh sách học sinh.', 'error');
    return;
  }

  const studentMap = new Map(students.map((s) => [s.id, s]));
  const preStudent = preselectedStudentId ? studentMap.get(preselectedStudentId) : null;
  const initAmount = preStudent && preStudent.tuition_fee > 0 ? preStudent.tuition_fee : 1600000;

  const bodyHtml = `
    <div class="form-group">
      <label class="form-label" for="pay-student">Học sinh *</label>
      <select id="pay-student" class="form-select">
        <option value="">-- Chọn học sinh --</option>
        ${students
          .map(
            (s) =>
              `<option value="${escapeHtml(s.id)}" ${
                preselectedStudentId === s.id ? 'selected' : ''
              }>${escapeHtml(s.name)}${s.phone ? ` (${escapeHtml(s.phone)})` : ''}</option>`
          )
          .join('')}
      </select>
    </div>

    <div class="form-group">
      <label class="form-label" for="pay-amount">Số tiền (VNĐ) *</label>
      <div style="display: flex; align-items: center; gap: 10px;">
        <input id="pay-amount" type="text" class="form-input" value="${escapeHtml(String(initAmount))}" style="flex: 1;" />
        <span id="pay-amount-preview" style="font-size: 12.5px; font-weight: 700; color: var(--emerald-text); white-space: nowrap;"></span>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;">
        ${[800000, 1600000, 2400000, 3200000]
          .map(
            (amt) =>
              `<button type="button" class="btn btn-xs btn-outline" data-quick-amt="${amt}">${escapeHtml(
                formatVnd(amt)
              )}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label class="form-label" for="pay-lessons">Số buổi cộng thêm *</label>
        <input id="pay-lessons" type="number" min="0" class="form-input" value="8" />
      </div>
      <div class="form-group">
        <label class="form-label" for="pay-date">Ngày nộp tiền *</label>
        <input id="pay-date" type="date" class="form-input" value="${todayIso()}" />
      </div>
    </div>

    <div class="form-group" style="margin-bottom: 4px;">
      <label class="form-label" for="pay-note">Ghi chú khóa học</label>
      <input id="pay-note" type="text" class="form-input" value="Học phí khóa Piano cơ bản" />
    </div>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-outline" data-action="cancel">Hủy</button>
    <button type="button" class="btn btn-primary" data-action="save">Xác nhận thu tiền</button>
  `;

  openModal({
    title: 'Thu học phí',
    subtitle: 'Ghi nhận học phí và cộng thêm số buổi học cho học viên',
    size: 'md',
    bodyHtml,
    footerHtml,
    onMount: (ctrl) => {
      const selStudent = ctrl.bodyEl.querySelector('#pay-student');
      const inpAmount = ctrl.bodyEl.querySelector('#pay-amount');
      const lblPreview = ctrl.bodyEl.querySelector('#pay-amount-preview');
      const inpLessons = ctrl.bodyEl.querySelector('#pay-lessons');
      const inpDate = ctrl.bodyEl.querySelector('#pay-date');
      const inpNote = ctrl.bodyEl.querySelector('#pay-note');
      const btnCancel = ctrl.footerEl.querySelector('[data-action="cancel"]');
      const btnSave = ctrl.footerEl.querySelector('[data-action="save"]');

      function updateAmountPreview() {
        const val = parseMoneyInput(inpAmount.value);
        if (val === null || val <= 0) {
          lblPreview.textContent = val === 0 ? '0 ₫' : '⚠️ Không hợp lệ';
          lblPreview.style.color = 'var(--warning-text)';
        } else {
          lblPreview.textContent = `✓ ${formatVnd(val)}`;
          lblPreview.style.color = 'var(--emerald-text)';
        }
      }

      selStudent.addEventListener('change', () => {
        const st = studentMap.get(selStudent.value);
        if (st && st.tuition_fee > 0) {
          inpAmount.value = String(st.tuition_fee);
          updateAmountPreview();
        }
      });

      inpAmount.addEventListener('input', updateAmountPreview);
      ctrl.bodyEl.querySelectorAll('[data-quick-amt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          inpAmount.value = btn.dataset.quickAmt;
          updateAmountPreview();
        });
      });

      updateAmountPreview();

      btnCancel?.addEventListener('click', () => ctrl.close());
      btnSave?.addEventListener('click', async () => {
        ctrl.setError('');
        const studentId = selStudent.value;
        if (!studentId) {
          ctrl.setError('Vui lòng chọn học sinh nộp tiền.');
          return;
        }

        const amount = parseMoneyInput(inpAmount.value);
        if (amount === null || amount <= 0) {
          ctrl.setError('Số tiền học phí phải là số nguyên lớn hơn 0.');
          return;
        }

        const lessonsAdded = Number(inpLessons.value.trim());
        if (!inpLessons.value.trim() || !Number.isInteger(lessonsAdded) || lessonsAdded < 0) {
          ctrl.setError('Số buổi học phải là số nguyên >= 0.');
          return;
        }

        const paymentDate = inpDate.value.trim();
        if (!paymentDate) {
          ctrl.setError('Vui lòng chọn ngày nộp tiền.');
          return;
        }

        btnSave.disabled = true;
        try {
          await api.recordPayment({
            student_id: studentId,
            amount,
            payment_date: paymentDate,
            lessons_added: lessonsAdded,
            note: inpNote.value.trim(),
          });
          const st = studentMap.get(studentId);
          showToast(
            `Đã thu ${formatVnd(amount)} cho ${st?.name || 'học viên'} (+${lessonsAdded} buổi)!`,
            'success'
          );
          ctrl.close();
          if (typeof onSaved === 'function') {
            await onSaved();
          }
        } catch (err) {
          btnSave.disabled = false;
          ctrl.setError(err?.message || 'Lỗi ghi nhận thu học phí.');
        }
      });
    },
  });
}

// =========================================
// 4. Student Add / Edit Modal
// =========================================

export async function openStudentModal({ student = null, onSaved = null } = {}) {
  const isEdit = Boolean(student);

  let offlineClasses = [];
  let busyByWeekday = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  let existingStudentSlots = [];

  try {
    const requests = [
      api.getClasses({ class_type: 'OFFLINE' }),
      api.getBusySlots(isEdit ? { exclude_student_id: student.id } : {}),
    ];
    if (isEdit && student.class_type !== 'OFFLINE') {
      requests.push(api.getStudentSlots(student.id));
    }
    const [classesRes, busyRes, slotsRes] = await Promise.all(requests);
    offlineClasses = Array.isArray(classesRes) ? classesRes : [];
    busyByWeekday = busyRes?.by_weekday || busyByWeekday;
    existingStudentSlots = Array.isArray(slotsRes?.slots) ? slotsRes.slots : [];
  } catch (err) {
    showToast(err?.message || 'Không thể tải dữ liệu lớp và lịch học.', 'error');
    return;
  }

  const initLessons = student ? student.remaining_lessons : 8;
  const initFee = student && student.tuition_fee > 0 ? String(student.tuition_fee) : '';
  const initClassType = student ? student.class_type : 'OFFLINE';

  // Determine initial offline class picks
  const offlineClassIdSet = new Set(offlineClasses.map((c) => c.id));
  const rawEnrolled = Array.isArray(student?.enrolled_class_ids)
    ? student.enrolled_class_ids
    : student?.class_id
      ? [student.class_id]
      : [];
  const initEnrolledOffline = rawEnrolled.filter((cid) => offlineClassIdSet.has(cid));
  const initOfflineCount =
    isEdit && initClassType === 'OFFLINE' && initEnrolledOffline.length > 0
      ? Math.min(3, Math.max(1, initEnrolledOffline.length))
      : 2;

  const offlineSelectionState = [0, 1, 2].map((idx) => {
    if (isEdit && initEnrolledOffline[idx]) return initEnrolledOffline[idx];
    if (!isEdit && offlineClasses.length > 0) {
      return offlineClasses[Math.min(idx, offlineClasses.length - 1)].id;
    }
    return '';
  });

  // Initial recurring slots state for 1-on-1 / Online (up to 4)
  const defaultDays = [0, 3, 2, 5]; // Thứ 2, Thứ 5, Thứ 4, Thứ 7
  const defaultSlots = [
    ['18:00', '19:00'],
    ['18:00', '19:00'],
    ['19:30', '20:30'],
    ['08:30', '09:30'],
  ];
  const initWeeklyCount =
    isEdit && existingStudentSlots.length > 0
      ? Math.min(4, Math.max(1, existingStudentSlots.length))
      : 2;

  const weeklySlotsState = [0, 1, 2, 3].map((idx) => {
    const ex = existingStudentSlots[idx];
    return {
      day_idx: ex ? Number(ex.day_idx) : defaultDays[idx % defaultDays.length],
      start_time: ex ? ex.start_time : defaultSlots[idx % defaultSlots.length][0],
      end_time: ex ? ex.end_time : defaultSlots[idx % defaultSlots.length][1],
    };
  });

  const bodyHtml = `
    <div class="form-row">
      <div class="form-group">
        <label class="form-label" for="stu-name">Họ và tên: *</label>
        <input id="stu-name" type="text" class="form-input" placeholder="Ví dụ: Nguyễn Văn An" value="${escapeHtml(student?.name || '')}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="stu-phone">Số điện thoại:</label>
        <input id="stu-phone" type="text" class="form-input" placeholder="Không bắt buộc (VD: 0987654321)" value="${escapeHtml(student?.phone || '')}" />
      </div>
    </div>

    <div class="form-group">
      <label class="form-label" for="stu-lessons">${isEdit ? 'Số buổi còn lại: *' : 'Số buổi đăng ký: *'}</label>
      <div style="background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; padding: 10px 12px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <button type="button" id="stu-less-minus" class="btn btn-outline" style="width: 38px; padding: 0;">➖</button>
        <input id="stu-lessons" type="number" min="0" class="form-input" value="${escapeHtml(String(initLessons))}" style="width: 84px; text-align: center; font-size: 16px; font-weight: 700;" />
        <button type="button" id="stu-less-plus" class="btn btn-soft-emerald" style="width: 38px; padding: 0;">➕</button>
        <span id="stu-lessons-status" style="font-size: 12.5px; font-weight: 700;"></span>
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label class="form-label" for="stu-fee">Học phí (VNĐ):</label>
        <div style="display: flex; align-items: center; gap: 8px;">
          <input id="stu-fee" type="text" class="form-input" placeholder="0 (không bắt buộc)" value="${escapeHtml(initFee)}" style="flex: 1;" />
          <span id="stu-fee-preview" style="font-size: 12px; font-weight: 700; white-space: nowrap;"></span>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label" for="stu-type">Hình thức học: *</label>
        <select id="stu-type" class="form-select">
          <option value="OFFLINE" ${initClassType === 'OFFLINE' ? 'selected' : ''}>Lớp Offline</option>
          <option value="ONE_ON_ONE" ${initClassType === 'ONE_ON_ONE' ? 'selected' : ''}>1 Kèm 1</option>
          <option value="ONLINE" ${initClassType === 'ONLINE' ? 'selected' : ''}>Lớp Online</option>
        </select>
      </div>
    </div>

    <!-- OFFLINE SECTION -->
    <div id="stu-offline-section" style="margin-top: 6px; padding-top: 12px; border-top: 1px solid var(--border-subtle);">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
        <span class="form-label">🏫 Chọn lớp Offline theo từng buổi học trong tuần: *</span>
        <button type="button" id="stu-new-offline-btn" class="btn btn-xs" style="background: #EEF2FF; color: #4F46E5; border-color: #C7D2FE;">
          ${iconSvg('plus', 13)} Mở lớp Offline mới
        </button>
      </div>
      <div class="form-group" style="margin-bottom: 10px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <label class="form-label" for="stu-offline-count" style="white-space: nowrap;">Số buổi học Offline / tuần:</label>
          <select id="stu-offline-count" class="form-select" style="width: 170px;">
            <option value="1" ${initOfflineCount === 1 ? 'selected' : ''}>1 buổi / tuần</option>
            <option value="2" ${initOfflineCount === 2 ? 'selected' : ''}>2 buổi / tuần</option>
            <option value="3" ${initOfflineCount === 3 ? 'selected' : ''}>3 buổi / tuần</option>
          </select>
        </div>
      </div>
      <div id="stu-offline-pickers" style="display: flex; flex-direction: column; gap: 8px;"></div>
    </div>

    <!-- 1-ON-1 / ONLINE WEEKLY SCHEDULE SECTION -->
    <div id="stu-schedule-section" style="margin-top: 6px; padding-top: 12px; border-top: 1px solid var(--border-subtle);">
      <div style="background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 8px; padding: 8px 12px; font-size: 12px; font-weight: 700; color: #047857; margin-bottom: 10px;">
        ✨ Hệ thống sẽ tự động tạo lớp học trong Danh sách lớp và xếp lịch dạy tương ứng.
      </div>
      ${
        isEdit
          ? `
            <label style="display: flex; align-items: center; gap: 8px; background: #F1F5F9; border-radius: 8px; padding: 9px 12px; margin-bottom: 10px; cursor: pointer; font-size: 13px; font-weight: 700;">
              <input id="stu-update-schedule" type="checkbox" style="width: 16px; height: 16px;" />
              <span>Cập nhật lại ca học trong tuần cho học sinh này</span>
            </label>
          `
          : ''
      }
      <div id="stu-schedule-controls">
        <div class="form-group" style="margin-bottom: 10px;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <label class="form-label" for="stu-weekly-count" style="white-space: nowrap;">🗓️ Số ca học / tuần:</label>
            <select id="stu-weekly-count" class="form-select" style="width: 170px;">
              <option value="1" ${initWeeklyCount === 1 ? 'selected' : ''}>1 buổi / tuần</option>
              <option value="2" ${initWeeklyCount === 2 ? 'selected' : ''}>2 buổi / tuần</option>
              <option value="3" ${initWeeklyCount === 3 ? 'selected' : ''}>3 buổi / tuần</option>
              <option value="4" ${initWeeklyCount === 4 ? 'selected' : ''}>4 buổi / tuần</option>
            </select>
          </div>
        </div>
        <div id="stu-slots-container" style="display: flex; flex-direction: column; gap: 8px;"></div>
      </div>
    </div>

    <div class="form-hint" style="margin-top: 10px;">
      * Hệ thống tự động trừ 1 buổi khi điểm danh Có mặt và cộng thêm khi ghi nhận học phí.
    </div>
  `;

  const footerHtml = `
    <button type="button" class="btn btn-outline" data-action="cancel">Hủy</button>
    <button type="button" class="btn btn-primary" data-action="save">Lưu học sinh</button>
  `;

  openModal({
    title: isEdit ? 'Chỉnh sửa thông tin học sinh' : 'Thêm học sinh mới',
    subtitle: 'Cập nhật số buổi học còn lại, hình thức học và xếp lịch ca học',
    size: 'lg',
    bodyHtml,
    footerHtml,
    onMount: (ctrl) => {
      const inpName = ctrl.bodyEl.querySelector('#stu-name');
      const inpPhone = ctrl.bodyEl.querySelector('#stu-phone');
      const inpLessons = ctrl.bodyEl.querySelector('#stu-lessons');
      const btnLessMinus = ctrl.bodyEl.querySelector('#stu-less-minus');
      const btnLessPlus = ctrl.bodyEl.querySelector('#stu-less-plus');
      const lblLessonsStatus = ctrl.bodyEl.querySelector('#stu-lessons-status');
      const inpFee = ctrl.bodyEl.querySelector('#stu-fee');
      const lblFeePreview = ctrl.bodyEl.querySelector('#stu-fee-preview');
      const selType = ctrl.bodyEl.querySelector('#stu-type');

      const offlineSection = ctrl.bodyEl.querySelector('#stu-offline-section');
      const selOfflineCount = ctrl.bodyEl.querySelector('#stu-offline-count');
      const offlinePickersEl = ctrl.bodyEl.querySelector('#stu-offline-pickers');
      const btnNewOffline = ctrl.bodyEl.querySelector('#stu-new-offline-btn');

      const scheduleSection = ctrl.bodyEl.querySelector('#stu-schedule-section');
      const chkUpdateSchedule = ctrl.bodyEl.querySelector('#stu-update-schedule');
      const scheduleControls = ctrl.bodyEl.querySelector('#stu-schedule-controls');
      const selWeeklyCount = ctrl.bodyEl.querySelector('#stu-weekly-count');
      const slotsContainer = ctrl.bodyEl.querySelector('#stu-slots-container');

      const btnCancel = ctrl.footerEl.querySelector('[data-action="cancel"]');
      const btnSave = ctrl.footerEl.querySelector('[data-action="save"]');

      function updateLessonsStatus() {
        const rem = parseInt(inpLessons.value, 10);
        const safe = Number.isFinite(rem) ? rem : 0;
        const meta = getLessonsStatusMeta(safe);
        lblLessonsStatus.textContent = meta.text;
        lblLessonsStatus.style.color = meta.color;
      }

      function updateFeePreview() {
        const val = parseMoneyInput(inpFee.value);
        if (val === null) {
          lblFeePreview.textContent = '⚠️ Số tiền không hợp lệ';
          lblFeePreview.style.color = 'var(--warning-text)';
        } else if (val === 0) {
          lblFeePreview.textContent = '0 ₫ (Miễn phí)';
          lblFeePreview.style.color = 'var(--text-muted)';
        } else {
          lblFeePreview.textContent = `✓ ${formatVnd(val)}`;
          lblFeePreview.style.color = 'var(--emerald-text)';
        }
      }

      function adjustLessons(delta) {
        const curr = parseInt(inpLessons.value, 10);
        inpLessons.value = String(Math.max(0, (Number.isFinite(curr) ? curr : 0) + delta));
        updateLessonsStatus();
      }

      btnLessMinus.addEventListener('click', () => adjustLessons(-1));
      btnLessPlus.addEventListener('click', () => adjustLessons(1));
      inpLessons.addEventListener('input', updateLessonsStatus);
      inpFee.addEventListener('input', updateFeePreview);
      updateLessonsStatus();
      updateFeePreview();

      // ---- OFFLINE PICKERS ----
      function formatOfflineClassOption(c) {
        const slots = Array.isArray(c.recurring_slots) ? c.recurring_slots : [];
        const slotsSummary =
          slots.length > 0
            ? ' • ' + slots.map((s) => `${s.day_name} ${s.start_time}-${s.end_time}`).join(', ')
            : ' • (Chưa có suất học)';
        return `${c.name} [${c.current_student_count}/${c.max_students} bạn]${slotsSummary}`;
      }

      function updateOfflineSessionDetail(idx) {
        const card = offlinePickersEl.querySelector(`[data-offline-idx="${idx}"]`);
        if (!card) return;
        const detailEl = card.querySelector('[data-role="offline-detail"]');
        const cid = offlineSelectionState[idx];
        if (!cid) {
          detailEl.textContent = '⚠️ Chưa chọn lớp cho buổi này.';
          detailEl.style.color = 'var(--warning-text)';
          return;
        }
        const cl = offlineClasses.find((c) => c.id === cid);
        if (!cl) return;
        const slots = Array.isArray(cl.recurring_slots) ? cl.recurring_slots : [];
        if (slots.length > 0) {
          const sStr = slots.map((s) => `${s.day_name} ${s.start_time}-${s.end_time}`).join(', ');
          detailEl.textContent = `✓ Suất học của lớp: ${sStr} • Sĩ số: ${cl.current_student_count}/${cl.max_students} bạn`;
          detailEl.style.color = 'var(--emerald-text)';
        } else {
          detailEl.textContent = `⚠️ Lớp '${cl.name}' chưa xếp lịch suất học trên thời khóa biểu. Sĩ số: ${cl.current_student_count}/${cl.max_students}`;
          detailEl.style.color = 'var(--warning-text)';
        }
      }

      function renderOfflinePickers() {
        const count = Number(selOfflineCount.value) || 2;
        offlinePickersEl.innerHTML = Array.from({ length: count }, (_, idx) => {
          const selectedCid = offlineSelectionState[idx] || '';
          return `
            <div data-offline-idx="${idx}" style="background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; padding: 10px 12px;">
              <div class="form-label" style="margin-bottom: 6px;">🗓️ Buổi ${idx + 1} trong tuần: Chọn lớp Offline mong muốn *</div>
              <select class="form-select" data-role="offline-select">
                <option value="">-- Chọn lớp offline mong muốn --</option>
                ${offlineClasses
                  .map(
                    (c) =>
                      `<option value="${escapeHtml(c.id)}" ${
                        selectedCid === c.id ? 'selected' : ''
                      }>${escapeHtml(formatOfflineClassOption(c))}</option>`
                  )
                  .join('')}
              </select>
              <div data-role="offline-detail" style="margin-top: 6px; font-size: 12px; font-weight: 700;"></div>
            </div>
          `;
        }).join('');

        offlinePickersEl.querySelectorAll('[data-offline-idx]').forEach((card) => {
          const idx = Number(card.dataset.offlineIdx);
          const sel = card.querySelector('[data-role="offline-select"]');
          sel.addEventListener('change', () => {
            offlineSelectionState[idx] = sel.value;
            updateOfflineSessionDetail(idx);
          });
          updateOfflineSessionDetail(idx);
        });
      }

      selOfflineCount.addEventListener('change', renderOfflinePickers);

      btnNewOffline.addEventListener('click', () => {
        openClassModal({
          initialType: 'OFFLINE',
          onSaved: async (createdClass) => {
            try {
              offlineClasses = await api.getClasses({ class_type: 'OFFLINE' });
              const count = Number(selOfflineCount.value) || 2;
              if (createdClass?.id && count > 0) {
                offlineSelectionState[count - 1] = createdClass.id;
              }
              renderOfflinePickers();
            } catch (err) {
              showToast(err?.message || 'Không thể tải lại danh sách lớp.', 'error');
            }
          },
        });
      });

      // ---- 1-ON-1 / ONLINE WEEKLY SLOTS ----
      function renderBusyRow(idx) {
        const card = slotsContainer.querySelector(`[data-slot-idx="${idx}"]`);
        if (!card) return;
        const busyRow = card.querySelector('[data-role="busy-row"]');
        const dayIdx = weeklySlotsState[idx].day_idx;
        const dayName = WEEKDAY_NAMES[dayIdx] || 'Thứ 2';
        const list = busyByWeekday[String(dayIdx)] || [];

        if (!list.length) {
          busyRow.innerHTML = `
            <span style="font-size: 11.5px; font-weight: 700; color: var(--danger-text);">Đã có lịch (${escapeHtml(dayName)}):</span>
            <span style="font-size: 11.5px; color: var(--emerald-text); font-weight: 600;">✓ Chưa có lịch nào (trống cả ngày)</span>
          `;
          return;
        }

        const shown = list.slice(0, 4);
        const extra = list.length > 4 ? `<span class="text-muted" style="font-size: 11.5px;">+${list.length - 4} ca khác</span>` : '';
        busyRow.innerHTML = `
          <span style="font-size: 11.5px; font-weight: 700; color: var(--danger-text);">Đã có lịch (${escapeHtml(dayName)}):</span>
          ${shown
            .map(
              (b) =>
                `<span class="badge badge-danger" style="height: 21px; font-size: 11px;">🔒 ${escapeHtml(b.start_time)}-${escapeHtml(b.end_time)}</span>`
            )
            .join('')}
          ${extra}
        `;
      }

      function checkAllSlotConflicts() {
        const count = Number(selWeeklyCount.value) || 2;
        let hasAnyConflict = false;
        const chosen = [];

        for (let i = 0; i < count; i++) {
          const card = slotsContainer.querySelector(`[data-slot-idx="${i}"]`);
          const fbEl = card?.querySelector('[data-role="feedback"]');
          if (!fbEl) continue;

          const { day_idx: dayIdx, start_time: st, end_time: et } = weeklySlotsState[i];

          if (!validateTimeFormat(st) || !validateTimeFormat(et)) {
            fbEl.textContent = '⚠️ Giờ học phải có định dạng HH:MM (ví dụ: 18:00).';
            fbEl.style.color = 'var(--warning-text)';
            hasAnyConflict = true;
            continue;
          }
          if (timeToMinutes(et) <= timeToMinutes(st)) {
            fbEl.textContent = '⚠️ Giờ kết thúc phải sau giờ bắt đầu.';
            fbEl.style.color = 'var(--warning-text)';
            hasAnyConflict = true;
            continue;
          }

          let selfOverlapIdx = -1;
          for (let p = 0; p < chosen.length; p++) {
            if (chosen[p].dayIdx === dayIdx && isTimeOverlap(st, et, chosen[p].st, chosen[p].et)) {
              selfOverlapIdx = p;
              break;
            }
          }
          if (selfOverlapIdx !== -1) {
            fbEl.textContent = `❌ Trùng giờ với Buổi ${selfOverlapIdx + 1} bạn đã chọn trong tuần!`;
            fbEl.style.color = 'var(--danger-text)';
            hasAnyConflict = true;
            continue;
          }

          const dayBusy = busyByWeekday[String(dayIdx)] || [];
          const conflicts = [];
          const seen = new Set();
          for (const b of dayBusy) {
            if (isTimeOverlap(st, et, b.start_time, b.end_time)) {
              const title = b.lesson_title || 'Ca học khác';
              const entry = `'${title}' (${b.start_time}-${b.end_time})`;
              if (!seen.has(entry)) {
                seen.add(entry);
                conflicts.push(entry);
              }
            }
          }

          if (conflicts.length > 0) {
            fbEl.textContent = `❌ Trùng giờ với: ${conflicts.join(', ')}! Vui lòng chọn giờ khác.`;
            fbEl.style.color = 'var(--danger-text)';
            hasAnyConflict = true;
          } else {
            fbEl.textContent = '✓ Khung giờ học trống, tuyệt đối không bị trùng.';
            fbEl.style.color = 'var(--emerald-text)';
          }

          chosen.push({ dayIdx, st, et });
        }

        return !hasAnyConflict;
      }

      function renderWeeklySlots() {
        const count = Number(selWeeklyCount.value) || 2;
        slotsContainer.innerHTML = Array.from({ length: count }, (_, idx) => {
          const s = weeklySlotsState[idx];
          const currPreset = `${s.start_time} - ${s.end_time}`;
          const presetVal = TIME_SLOT_PRESETS.includes(currPreset) ? currPreset : 'Tự nhập giờ...';

          return `
            <div data-slot-idx="${idx}" style="background: var(--bg-muted); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 10px 12px;">
              <div class="form-label" style="margin-bottom: 6px;">🗓️ Buổi học ${idx + 1} trong tuần:</div>
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px;">
                <span class="text-secondary fw-bold" style="font-size: 12px;">Thứ:</span>
                <select class="form-select" data-field="day" style="width: 112px; height: 34px; font-size: 12.5px;">
                  ${WEEKDAY_NAMES.map(
                    (name, wIdx) =>
                      `<option value="${wIdx}" ${s.day_idx === wIdx ? 'selected' : ''}>${name}</option>`
                  ).join('')}
                </select>
                <span class="text-secondary fw-bold" style="font-size: 12px; margin-left: 4px;">Khung giờ:</span>
                <select class="form-select" data-field="preset" style="width: 148px; height: 34px; font-size: 12.5px;">
                  ${TIME_SLOT_PRESETS.map(
                    (p) => `<option value="${escapeHtml(p)}" ${presetVal === p ? 'selected' : ''}>${escapeHtml(p)}</option>`
                  ).join('')}
                </select>
                <span class="text-muted" style="font-size: 12px;">Từ:</span>
                <input type="text" class="form-input" data-field="start" value="${escapeHtml(s.start_time)}" placeholder="HH:MM" style="width: 68px; height: 34px; text-align: center;" />
                <span class="text-muted" style="font-size: 12px;">đến</span>
                <input type="text" class="form-input" data-field="end" value="${escapeHtml(s.end_time)}" placeholder="HH:MM" style="width: 68px; height: 34px; text-align: center;" />
              </div>
              <div data-role="busy-row" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-top: 8px;"></div>
              <div data-role="feedback" style="margin-top: 6px; font-size: 12px; font-weight: 700;"></div>
            </div>
          `;
        }).join('');

        slotsContainer.querySelectorAll('[data-slot-idx]').forEach((card) => {
          const idx = Number(card.dataset.slotIdx);
          const selDay = card.querySelector('[data-field="day"]');
          const selPreset = card.querySelector('[data-field="preset"]');
          const inpSt = card.querySelector('[data-field="start"]');
          const inpEt = card.querySelector('[data-field="end"]');

          selDay.addEventListener('change', () => {
            weeklySlotsState[idx].day_idx = Number(selDay.value);
            renderBusyRow(idx);
            checkAllSlotConflicts();
          });

          selPreset.addEventListener('change', () => {
            const val = selPreset.value;
            if (val !== 'Tự nhập giờ...') {
              const parts = val.split(' - ');
              if (parts.length === 2) {
                inpSt.value = parts[0].trim();
                inpEt.value = parts[1].trim();
                weeklySlotsState[idx].start_time = inpSt.value;
                weeklySlotsState[idx].end_time = inpEt.value;
              }
            }
            checkAllSlotConflicts();
          });

          const onTimeInput = () => {
            const st = inpSt.value.trim();
            const et = inpEt.value.trim();
            weeklySlotsState[idx].start_time = st;
            weeklySlotsState[idx].end_time = et;
            const combo = `${st} - ${et}`;
            selPreset.value = TIME_SLOT_PRESETS.includes(combo) ? combo : 'Tự nhập giờ...';
            checkAllSlotConflicts();
          };

          inpSt.addEventListener('input', onTimeInput);
          inpEt.addEventListener('input', onTimeInput);

          renderBusyRow(idx);
        });

        checkAllSlotConflicts();
      }

      selWeeklyCount.addEventListener('change', renderWeeklySlots);

      function syncScheduleVisibility() {
        const classType = selType.value;
        if (classType === 'OFFLINE') {
          offlineSection.style.display = '';
          scheduleSection.style.display = 'none';
          renderOfflinePickers();
        } else {
          offlineSection.style.display = 'none';
          scheduleSection.style.display = '';
          const shouldShowControls = !isEdit || Boolean(chkUpdateSchedule?.checked);
          scheduleControls.style.display = shouldShowControls ? '' : 'none';
          if (shouldShowControls) {
            renderWeeklySlots();
          }
        }
      }

      selType.addEventListener('change', syncScheduleVisibility);
      chkUpdateSchedule?.addEventListener('change', syncScheduleVisibility);
      syncScheduleVisibility();

      btnCancel?.addEventListener('click', () => ctrl.close());
      btnSave?.addEventListener('click', async () => {
        ctrl.setError('');
        const name = inpName.value.trim();
        if (!name) {
          ctrl.setError('Họ và tên không được để trống.');
          return;
        }

        const phone = sanitizePhone(inpPhone.value);
        if (phone && !validatePhone(phone)) {
          ctrl.setError('Số điện thoại không hợp lệ (yêu cầu 10 chữ số tiêu chuẩn VN).');
          return;
        }

        const rawLessons = inpLessons.value.trim();
        const lessons = Number(rawLessons);
        if (!rawLessons || !Number.isInteger(lessons) || lessons < 0) {
          ctrl.setError('Số buổi học còn lại phải là số nguyên >= 0.');
          return;
        }

        const tuitionFee = parseMoneyInput(inpFee.value);
        if (tuitionFee === null || tuitionFee < 0) {
          ctrl.setError('Học phí phải là số nguyên (VNĐ) >= 0.');
          return;
        }

        const classType = selType.value;
        let selectedOfflineClassIds = [];
        let recurringSlots = [];
        const shouldUpdateSchedule =
          classType !== 'OFFLINE' && (!isEdit || Boolean(chkUpdateSchedule?.checked));

        if (classType === 'OFFLINE') {
          const count = Number(selOfflineCount.value) || 2;
          for (let i = 0; i < count; i++) {
            const cid = offlineSelectionState[i];
            if (!cid) {
              ctrl.setError(`Vui lòng chọn lớp Offline cho Buổi ${i + 1}.`);
              return;
            }
            selectedOfflineClassIds.push(cid);
          }
        } else if (shouldUpdateSchedule) {
          if (!checkAllSlotConflicts()) {
            ctrl.setError('Có khung giờ bị trùng lịch hoặc không hợp lệ. Vui lòng kiểm tra lại.');
            return;
          }
          const count = Number(selWeeklyCount.value) || 2;
          recurringSlots = weeklySlotsState.slice(0, count).map((s) => ({
            day_idx: s.day_idx,
            start_time: s.start_time,
            end_time: s.end_time,
          }));
        }

        btnSave.disabled = true;
        try {
          if (isEdit) {
            const switchingToPersonal =
              classType !== 'OFFLINE' && student.class_type !== classType;
            await api.updateStudent(student.id, {
              name,
              phone,
              date_of_birth: student.date_of_birth || '',
              class_type: classType,
              class_id:
                classType === 'OFFLINE'
                  ? selectedOfflineClassIds[0]
                  : switchingToPersonal
                    ? null
                    : student.class_id,
              remaining_lessons: lessons,
              tuition_fee: tuitionFee,
              is_active: student.is_active !== false,
              offline_class_ids: classType === 'OFFLINE' ? selectedOfflineClassIds : null,
              update_schedule: shouldUpdateSchedule,
              recurring_slots: shouldUpdateSchedule ? recurringSlots : null,
            });
            showToast(`Đã cập nhật thông tin "${name}"!`, 'success');
          } else {
            await api.createStudent({
              name,
              phone,
              date_of_birth: '',
              class_type: classType,
              class_id: classType === 'OFFLINE' ? selectedOfflineClassIds[0] : null,
              remaining_lessons: lessons,
              tuition_fee: tuitionFee,
              offline_class_ids: classType === 'OFFLINE' ? selectedOfflineClassIds : [],
              recurring_slots: classType === 'OFFLINE' ? [] : recurringSlots,
            });
            showToast(`Đã thêm học sinh "${name}"!`, 'success');
          }
          ctrl.close();
          if (typeof onSaved === 'function') {
            await onSaved();
          }
        } catch (err) {
          btnSave.disabled = false;
          ctrl.setError(err?.message || 'Không thể lưu thông tin học sinh.');
        }
      });
    },
  });
}

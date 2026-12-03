/**
 * Students & Tuition Management View
 * Mirrors frontend/screens/students_screen.py with added "+ Thu học phí" modal trigger.
 */

import { api } from '../api.js';
import {
  showToast,
  confirmDialog,
  escapeHtml,
  classTypeBadge,
  lessonsBadge,
  iconSvg,
} from '../components.js';
import {
  openStudentModal,
  openQuickLessonsModal,
  openPaymentModal,
} from '../modals/management_modals.js';

export async function renderStudentsView(container) {
  const filterState = {
    search: '',
    classType: '',
    paymentStatus: 'all',
  };

  let allStudents = [];

  container.innerHTML = `
    <div class="kpi-grid" id="students-kpi-grid">
      <div class="stat-card">
        <div class="stat-icon" style="background: var(--purple-light); color: var(--purple-text);">${iconSvg('students', 22)}</div>
        <div class="stat-body">
          <div class="stat-value" id="kpi-total-students">0 bạn</div>
          <div class="stat-title">TỔNG HỌC VIÊN</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon" style="background: var(--emerald-light); color: var(--emerald);">${iconSvg('check', 22)}</div>
        <div class="stat-body">
          <div class="stat-value" id="kpi-paid-students">0 bạn</div>
          <div class="stat-title">ĐÃ ĐÓNG HỌC PHÍ</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon" style="background: var(--danger-light); color: var(--danger);">${iconSvg('warning', 22)}</div>
        <div class="stat-body">
          <div class="stat-value" id="kpi-unpaid-students">0 bạn</div>
          <div class="stat-title">CHƯA ĐÓNG HỌC PHÍ</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon" style="background: var(--ocean-light); color: var(--ocean);">${iconSvg('payment', 22)}</div>
        <div class="stat-body">
          <div class="stat-value" id="kpi-monthly-revenue">0 ₫</div>
          <div class="stat-title">DOANH THU THÁNG</div>
        </div>
      </div>
    </div>

    <div class="glass-card toolbar-card">
      <div class="toolbar-filters">
        <div class="input-with-icon" style="min-width: 240px; flex: 1; max-width: 320px;">
          <span class="input-icon">${iconSvg('search', 15)}</span>
          <input
            id="students-search-input"
            type="text"
            class="form-input"
            placeholder="Tìm theo tên hoặc số điện thoại..."
          />
        </div>
        <select id="students-type-filter" class="form-select" style="width: auto; min-width: 160px;">
          <option value="">Tất cả hình thức</option>
          <option value="ONE_ON_ONE">1 Kèm 1</option>
          <option value="OFFLINE">Lớp Offline</option>
          <option value="ONLINE">Lớp Online</option>
        </select>
        <select id="students-payment-filter" class="form-select" style="width: auto; min-width: 175px;">
          <option value="all">Tất cả học phí</option>
          <option value="paid">Đã đóng học phí</option>
          <option value="unpaid">Chưa đóng học phí</option>
        </select>
      </div>
      <div class="toolbar-actions">
        <button type="button" id="btn-record-payment" class="btn btn-ocean">
          ${iconSvg('payment', 16)} + Thu học phí
        </button>
        <button type="button" id="btn-add-student" class="btn btn-primary">
          ${iconSvg('plus', 16)} Thêm học sinh
        </button>
      </div>
    </div>

    <div class="glass-card" style="overflow: hidden;">
      <div class="table-wrapper">
        <table class="data-table">
          <thead>
            <tr>
              <th class="text-center" style="width: 56px;">STT</th>
              <th>Họ và tên</th>
              <th>Số điện thoại</th>
              <th class="text-center">Hình thức</th>
              <th>Lớp học</th>
              <th class="text-center">Số buổi còn</th>
              <th class="text-center">Học phí (VNĐ)</th>
              <th class="text-center">Tình trạng học phí</th>
              <th class="text-center" style="width: 108px;">Thao tác</th>
            </tr>
          </thead>
          <tbody id="students-table-body">
            <tr>
              <td colspan="9">
                <div class="loading-state">
                  <div class="spinner"></div>
                  <span>Đang tải danh sách học sinh...</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  const elKpiTotal = container.querySelector('#kpi-total-students');
  const elKpiPaid = container.querySelector('#kpi-paid-students');
  const elKpiUnpaid = container.querySelector('#kpi-unpaid-students');
  const elKpiRev = container.querySelector('#kpi-monthly-revenue');

  const inpSearch = container.querySelector('#students-search-input');
  const selType = container.querySelector('#students-type-filter');
  const selPay = container.querySelector('#students-payment-filter');
  const btnAdd = container.querySelector('#btn-add-student');
  const btnPay = container.querySelector('#btn-record-payment');
  const tbody = container.querySelector('#students-table-body');

  function renderTableRows() {
    const query = filterState.search.trim().toLowerCase();
    const filtered = allStudents.filter((s) => {
      if (filterState.classType && s.class_type !== filterState.classType) {
        return false;
      }
      if (filterState.paymentStatus === 'paid' && !(s.remaining_lessons > 1)) {
        return false;
      }
      if (filterState.paymentStatus === 'unpaid' && !(s.remaining_lessons <= 1)) {
        return false;
      }
      if (query) {
        const nameMatch = (s.name || '').toLowerCase().includes(query);
        const phoneMatch = (s.phone || '').toLowerCase().includes(query);
        if (!nameMatch && !phoneMatch) return false;
      }
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="9">
            <div class="empty-state">
              <span>Không tìm thấy học sinh nào phù hợp bộ lọc.</span>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered
      .map((s, idx) => {
        const enrolledNames =
          Array.isArray(s.enrolled_class_names) && s.enrolled_class_names.length > 0
            ? s.enrolled_class_names.join(', ')
            : s.class_name || '';
        const classLabel = enrolledNames
          ? `<span>${escapeHtml(enrolledNames)}</span>`
          : '<span class="text-muted">Chưa gán lớp</span>';

        const isUnpaid = Number(s.remaining_lessons || 0) <= 1;
        const tuitionBtn = isUnpaid
          ? `<button type="button" class="badge badge-danger badge-clickable" data-action="toggle-tuition" data-paid="false" data-id="${escapeHtml(s.id)}" style="height: 28px; padding: 0 12px;">Chưa đóng</button>`
          : `<button type="button" class="badge badge-emerald badge-clickable" data-action="toggle-tuition" data-paid="true" data-id="${escapeHtml(s.id)}" style="height: 28px; padding: 0 12px;">Đã đóng</button>`;

        return `
          <tr data-student-id="${escapeHtml(s.id)}">
            <td class="text-center text-muted fw-bold">${idx + 1}</td>
            <td class="fw-bold">${escapeHtml(s.name)}</td>
            <td class="text-secondary">${s.phone ? escapeHtml(s.phone) : '<span class="text-muted">—</span>'}</td>
            <td class="text-center">${classTypeBadge(s.class_type)}</td>
            <td>${classLabel}</td>
            <td class="text-center">
              <div style="display: inline-flex; align-items: center; gap: 5px;">
                <span class="badge-clickable" data-action="quick-lessons" data-id="${escapeHtml(s.id)}" title="Nhấn để điều chỉnh số buổi">
                  ${lessonsBadge(s.remaining_lessons)}
                </span>
                <button
                  type="button"
                  class="btn-icon btn-icon-sm"
                  data-action="quick-lessons"
                  data-id="${escapeHtml(s.id)}"
                  title="Điều chỉnh số buổi & học phí"
                  aria-label="Điều chỉnh số buổi"
                >
                  ${iconSvg('edit', 13)}
                </button>
              </div>
            </td>
            <td class="text-center fw-bold ${s.tuition_fee > 0 ? '' : 'text-muted'}">
              ${escapeHtml(s.tuition_fee_display || '0 ₫')}
            </td>
            <td class="text-center">${tuitionBtn}</td>
            <td class="text-center">
              <div style="display: inline-flex; align-items: center; gap: 6px;">
                <button
                  type="button"
                  class="btn-icon btn-icon-sm"
                  data-action="edit"
                  data-id="${escapeHtml(s.id)}"
                  title="Chỉnh sửa học sinh"
                  aria-label="Sửa"
                >
                  ${iconSvg('edit', 14)}
                </button>
                <button
                  type="button"
                  class="btn-icon btn-icon-sm btn-icon-danger"
                  data-action="delete"
                  data-id="${escapeHtml(s.id)}"
                  title="Xóa học sinh"
                  aria-label="Xóa"
                >
                  ${iconSvg('delete', 14)}
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  async function refreshAll() {
    const [summary, students] = await Promise.all([
      api.getSummary(),
      api.getStudents({ active_only: true }),
    ]);

    elKpiTotal.textContent = `${summary.total_students ?? 0} bạn`;
    elKpiPaid.textContent = `${summary.paid_students_count ?? 0} bạn`;
    elKpiUnpaid.textContent = `${summary.unpaid_students_count ?? 0} bạn`;
    elKpiRev.textContent = summary.total_revenue_display || '0 ₫';

    allStudents = Array.isArray(students) ? students : [];
    renderTableRows();
  }

  inpSearch.addEventListener('input', () => {
    filterState.search = inpSearch.value;
    renderTableRows();
  });

  selType.addEventListener('change', () => {
    filterState.classType = selType.value;
    renderTableRows();
  });

  selPay.addEventListener('change', () => {
    filterState.paymentStatus = selPay.value;
    renderTableRows();
  });

  btnAdd.addEventListener('click', () => {
    openStudentModal({ onSaved: refreshAll });
  });

  btnPay.addEventListener('click', () => {
    openPaymentModal({ onSaved: refreshAll });
  });

  tbody.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-action]');
    if (!trigger) return;

    const action = trigger.dataset.action;
    const studentId = trigger.dataset.id;
    const student = allStudents.find((s) => s.id === studentId);
    if (!student) return;

    if (action === 'quick-lessons') {
      openQuickLessonsModal(student, refreshAll);
      return;
    }

    if (action === 'edit') {
      openStudentModal({ student, onSaved: refreshAll });
      return;
    }

    if (action === 'delete') {
      const phoneSuffix = student.phone ? ` (${student.phone})` : '';
      confirmDialog({
        title: 'Xóa học sinh',
        message: `Bạn có chắc muốn xóa học sinh '${student.name}'${phoneSuffix}? Dữ liệu điểm danh và học phí cũ vẫn được lưu trữ.`,
        confirmText: 'Xóa',
        cancelText: 'Hủy',
        isDanger: true,
        onConfirm: async () => {
          await api.deleteStudent(student.id);
          showToast('Đã xóa học sinh thành công.', 'success');
          await refreshAll();
        },
      });
      return;
    }

    if (action === 'toggle-tuition') {
      const currentlyPaid = trigger.dataset.paid === 'true';
      if (!currentlyPaid) {
        confirmDialog({
          title: 'Xác nhận đóng học phí',
          message: `Xác nhận học sinh '${student.name}' đã hoàn tất đóng học phí?`,
          confirmText: 'Xác nhận',
          cancelText: 'Hủy',
          isDanger: false,
          onConfirm: async () => {
            await api.toggleTuitionStatus(student.id, true);
            showToast(`Đã ghi nhận đóng học phí cho ${student.name} (+8 buổi).`, 'success');
            await refreshAll();
          },
        });
      } else {
        confirmDialog({
          title: 'Xác nhận chưa đóng học phí',
          message: `Xác nhận chuyển học sinh '${student.name}' sang Chưa đóng học phí (do thao tác nhầm)?`,
          confirmText: 'Xác nhận',
          cancelText: 'Hủy',
          isDanger: true,
          onConfirm: async () => {
            await api.toggleTuitionStatus(student.id, false);
            showToast(`Đã chuyển ${student.name} về Chưa đóng học phí.`, 'info');
            await refreshAll();
          },
        });
      }
    }
  });

  await refreshAll();
}

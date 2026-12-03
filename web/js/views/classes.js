/**
 * Classes Management View
 * Mirrors frontend/screens/classes_screen.py organized into 3 instructional groups.
 */

import { api } from '../api.js';
import {
  showToast,
  confirmDialog,
  escapeHtml,
  classTypeBadge,
  iconSvg,
} from '../components.js';
import { openClassModal } from '../modals/management_modals.js';

const SECTIONS = [
  { key: 'ONE_ON_ONE', title: '1 KÈM 1 (CÁ NHÂN HÓA)' },
  { key: 'OFFLINE', title: 'LỚP OFFLINE (TẠI TRUNG TÂM)' },
  { key: 'ONLINE', title: 'LỚP ONLINE (TỪ XA)' },
];

export async function renderClassesView(container) {
  let allClasses = [];

  container.innerHTML = `
    <div class="glass-card toolbar-card">
      <div class="text-secondary" style="font-size: 13px; font-weight: 500;">
        Quản lý cấu trúc đào tạo và chỉ tiêu sĩ số từng lớp
      </div>
      <div class="toolbar-actions">
        <button type="button" id="btn-add-class" class="btn btn-primary">
          ${iconSvg('plus', 16)} Thêm lớp học
        </button>
      </div>
    </div>

    <div id="classes-sections-container" style="display: flex; flex-direction: column; gap: 22px;">
      <div class="glass-card card-padded loading-state">
        <div class="spinner"></div>
        <span>Đang tải danh sách lớp học...</span>
      </div>
    </div>
  `;

  const sectionsContainer = container.querySelector('#classes-sections-container');
  const btnAddClass = container.querySelector('#btn-add-class');

  function renderSections() {
    sectionsContainer.innerHTML = SECTIONS.map((sec) => {
      const list = allClasses.filter((c) => c.class_type === sec.key);
      const cardsHtml = list.length
        ? `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px;">
            ${list.map((c) => renderClassCard(c)).join('')}
           </div>`
        : `<div class="glass-card card-padded text-muted" style="font-size: 13px;">
            Chưa có lớp học nào trong danh mục này.
           </div>`;

      return `
        <section>
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; padding: 0 2px;">
            <h3 style="margin: 0; font-size: 15px; font-weight: 700; color: var(--text-primary);">
              ${escapeHtml(sec.title)} (${list.length})
            </h3>
          </div>
          ${cardsHtml}
        </section>
      `;
    }).join('');
  }

  function renderClassCard(c) {
    const maxStu = Math.max(1, Number(c.max_students) || 1);
    const currStu = Number(c.current_student_count) || 0;
    const pct = Math.min(100, Math.round((currStu / maxStu) * 100));
    const isFull = Boolean(c.is_full);
    const barColor = isFull ? 'var(--danger)' : 'var(--emerald)';

    const slots = Array.isArray(c.recurring_slots) ? c.recurring_slots : [];
    const slotsHtml = slots.length
      ? `<div style="font-size: 12px; font-weight: 700; color: var(--ocean); line-height: 1.4;">
          🗓️ Suất học: ${escapeHtml(
            slots.map((s) => `${s.day_name} (${s.start_time}-${s.end_time})`).join(', ')
          )}
        </div>`
      : '';

    const studentNames = Array.isArray(c.student_names) ? c.student_names : [];
    let rosterText = 'Chưa có học viên nào ghi danh.';
    if (studentNames.length > 0) {
      let shown = studentNames.slice(0, 3).join(', ');
      if (studentNames.length > 3) {
        shown += ` và ${studentNames.length - 3} bạn khác...`;
      }
      rosterText = `Học viên: ${shown}`;
    }

    return `
      <article class="glass-card card-padded" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;">
          <h4 style="margin: 0; font-size: 15px; font-weight: 700; color: var(--text-primary); word-break: break-word;">
            ${escapeHtml(c.name)}
          </h4>
          ${classTypeBadge(c.class_type)}
        </div>

        <div>
          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; font-weight: 700; margin-bottom: 6px;">
            <span style="color: ${isFull ? 'var(--danger-text)' : 'var(--text-secondary)'};">
              Sĩ số: ${currStu}/${maxStu} học sinh
            </span>
            ${isFull ? '<span class="badge badge-danger" style="height: 20px; font-size: 10.5px;">ĐÃ ĐẦY</span>' : ''}
          </div>
          <div style="width: 100%; height: 8px; border-radius: 999px; background: var(--bg-muted); overflow: hidden;">
            <div style="width: ${pct}%; height: 100%; border-radius: 999px; background: ${barColor}; transition: width 0.25s ease;"></div>
          </div>
        </div>

        ${slotsHtml}

        <div class="text-muted" style="font-size: 12px; line-height: 1.4; flex: 1;">
          ${escapeHtml(rosterText)}
        </div>

        <div style="display: flex; align-items: center; gap: 8px; padding-top: 6px; border-top: 1px solid #F1F5F9;">
          <button
            type="button"
            class="btn btn-outline btn-sm"
            data-action="edit"
            data-id="${escapeHtml(c.id)}"
          >
            ${iconSvg('edit', 14)} Chỉnh sửa
          </button>
          <button
            type="button"
            class="btn-icon btn-icon-sm btn-icon-danger"
            data-action="delete"
            data-id="${escapeHtml(c.id)}"
            title="Xóa lớp học"
            aria-label="Xóa lớp học"
          >
            ${iconSvg('delete', 14)}
          </button>
        </div>
      </article>
    `;
  }

  async function refreshAll() {
    const classes = await api.getClasses();
    allClasses = Array.isArray(classes) ? classes : [];
    renderSections();
  }

  btnAddClass.addEventListener('click', () => {
    openClassModal({ onSaved: refreshAll });
  });

  sectionsContainer.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-action]');
    if (!trigger) return;
    const action = trigger.dataset.action;
    const classId = trigger.dataset.id;
    const cls = allClasses.find((c) => c.id === classId);
    if (!cls) return;

    if (action === 'edit') {
      openClassModal({ classModel: cls, onSaved: refreshAll });
      return;
    }

    if (action === 'delete') {
      confirmDialog({
        title: 'Xóa lớp học',
        message: `Bạn có chắc muốn xóa lớp '${cls.name}'? Các học sinh trong lớp sẽ được chuyển về trạng thái tự do.`,
        confirmText: 'Xóa',
        cancelText: 'Hủy',
        isDanger: true,
        onConfirm: async () => {
          await api.deleteClass(cls.id);
          showToast('Đã xóa lớp học thành công.', 'success');
          await refreshAll();
        },
      });
    }
  });

  await refreshAll();
}

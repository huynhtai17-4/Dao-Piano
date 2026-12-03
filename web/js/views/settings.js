/**
 * Studio Settings & Backup/Restore Management View
 * Mirrors frontend/screens/settings_screen.py.
 */

import { api } from '../api.js';
import { store } from '../state.js';
import { showToast, confirmDialog, escapeHtml, iconSvg } from '../components.js';

export async function renderSettingsView(container) {
  container.innerHTML = `
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; align-items: start;">
      <!-- Left Card: Studio Profile -->
      <section class="glass-card card-padded">
        <div class="card-header">
          <div>
            <h3 class="card-title">THÔNG TIN TRUNG TÂM &amp; CẤU HÌNH</h3>
            <p class="card-subtitle">Cấu hình thông tin hiển thị và mặc định cho lớp học</p>
          </div>
        </div>

        <form id="settings-profile-form">
          <div class="form-group">
            <label class="form-label" for="set-center-name">Tên Trung tâm / Studio</label>
            <input id="set-center-name" type="text" class="form-input" placeholder="Melody Piano Studio" />
          </div>

          <div class="form-group">
            <label class="form-label" for="set-teacher-name">Giáo viên phụ trách</label>
            <input id="set-teacher-name" type="text" class="form-input" placeholder="Thầy Đào" />
          </div>

          <div class="form-group">
            <label class="form-label" for="set-phone">Số điện thoại liên hệ</label>
            <input id="set-phone" type="text" class="form-input" placeholder="0912345678" />
          </div>

          <div class="form-group">
            <label class="form-label" for="set-duration">Thời lượng buổi học (phút)</label>
            <input id="set-duration" type="number" min="15" max="240" class="form-input" value="60" />
          </div>

          <button type="submit" id="btn-save-settings" class="btn btn-primary" style="margin-top: 6px;">
            ${iconSvg('check', 16)} Lưu cấu hình
          </button>
        </form>
      </section>

      <!-- Right Card: Backup & Restore -->
      <section class="glass-card card-padded">
        <div class="card-header" style="margin-bottom: 8px;">
          <div>
            <h3 class="card-title">SAO LƯU &amp; PHỤC HỒI DỮ LIỆU</h3>
          </div>
          <button type="button" id="btn-create-backup" class="btn btn-primary btn-sm">
            ${iconSvg('backup', 15)} Tạo bản sao lưu ngay
          </button>
        </div>

        <p class="card-subtitle" style="margin-bottom: 14px;">
          Dữ liệu JSON được sao lưu an toàn độc lập trước mọi thao tác ghi quan trọng.
        </p>

        <div
          id="backups-list-container"
          style="background: var(--bg-muted); border-radius: 10px; padding: 10px; max-height: 440px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;"
        >
          <div class="loading-state" style="padding: 24px;">
            <div class="spinner"></div>
            <span>Đang tải danh sách sao lưu...</span>
          </div>
        </div>
      </section>
    </div>
  `;

  const form = container.querySelector('#settings-profile-form');
  const inpCenter = container.querySelector('#set-center-name');
  const inpTeacher = container.querySelector('#set-teacher-name');
  const inpPhone = container.querySelector('#set-phone');
  const inpDuration = container.querySelector('#set-duration');
  const btnSave = container.querySelector('#btn-save-settings');
  const btnCreateBackup = container.querySelector('#btn-create-backup');
  const backupsList = container.querySelector('#backups-list-container');

  function applySettingsToForm(settings) {
    if (!settings) return;
    inpCenter.value = settings.center_name ?? '';
    inpTeacher.value = settings.teacher_name ?? '';
    inpPhone.value = settings.phone ?? '';
    inpDuration.value = String(settings.default_lesson_duration ?? 60);
  }

  function renderBackups(backups) {
    if (!Array.isArray(backups) || backups.length === 0) {
      backupsList.innerHTML = `
        <div class="empty-state" style="padding: 28px 12px;">
          <span>Chưa có bản sao lưu nào được tạo.</span>
        </div>
      `;
      return;
    }

    backupsList.innerHTML = backups
      .map(
        (b) => `
          <div
            style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 12px;"
          >
            <div style="min-width: 0;">
              <div class="fw-bold" style="font-size: 13px; color: var(--text-primary); word-break: break-all;">
                ${escapeHtml(b.folder_name)}
              </div>
              <div class="text-secondary" style="font-size: 11.5px; margin-top: 2px;">
                Lý do: ${escapeHtml(b.reason || 'manual')} • ${escapeHtml(String(b.files_count ?? 0))} files
              </div>
            </div>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              data-action="restore"
              data-folder="${escapeHtml(b.folder_name)}"
              style="flex-shrink: 0;"
            >
              ${iconSvg('restore', 14)} Khôi phục
            </button>
          </div>
        `
      )
      .join('');
  }

  async function refreshAll() {
    const [settings, backups] = await Promise.all([api.getSettings(), api.getBackups()]);
    applySettingsToForm(settings);
    store.emit('settings_updated', settings);
    renderBackups(backups);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const parsedDuration = parseInt(inpDuration.value.trim(), 10);
    const duration = Number.isFinite(parsedDuration) ? parsedDuration : 60;

    btnSave.disabled = true;
    try {
      const updated = await api.updateSettings({
        center_name: inpCenter.value.trim(),
        teacher_name: inpTeacher.value.trim(),
        phone: inpPhone.value.trim(),
        default_lesson_duration: duration,
      });
      store.emit('settings_updated', updated);
      showToast('Đã lưu thông tin cấu hình studio!', 'success');
    } catch (err) {
      showToast(err?.message || 'Lỗi lưu cấu hình.', 'error');
    } finally {
      btnSave.disabled = false;
    }
  });

  btnCreateBackup.addEventListener('click', async () => {
    btnCreateBackup.disabled = true;
    try {
      const res = await api.createBackup();
      showToast('Đã tạo bản sao lưu thành công!', 'success');
      if (Array.isArray(res?.backups)) {
        renderBackups(res.backups);
      } else {
        const backups = await api.getBackups();
        renderBackups(backups);
      }
    } catch (err) {
      showToast(err?.message || 'Lỗi tạo sao lưu.', 'error');
    } finally {
      btnCreateBackup.disabled = false;
    }
  });

  backupsList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="restore"]');
    if (!btn) return;
    const folderName = btn.dataset.folder;
    if (!folderName) return;

    confirmDialog({
      title: 'Khôi phục dữ liệu',
      message: `Bạn có chắc muốn khôi phục dữ liệu từ bản sao lưu '${folderName}'? Dữ liệu hiện tại sẽ được tự động sao lưu an toàn trước khi thay thế.`,
      confirmText: 'Xác nhận khôi phục',
      cancelText: 'Hủy',
      isDanger: true,
      onConfirm: async () => {
        await api.restoreBackup(folderName);
        showToast('Đã khôi phục dữ liệu an toàn thành công!', 'success');
        await refreshAll();
      },
    });
  });

  await refreshAll();
}

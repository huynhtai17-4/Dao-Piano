/**
 * Reusable UI Components & Formatting Helpers
 */

const WEEKDAY_VN = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật'];
const SHORT_WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

// =========================================
// Formatting & Date Helpers
// =========================================

export function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateDisplay(isoDate) {
  if (!isoDate) return '';
  if (isoDate instanceof Date) {
    const d = String(isoDate.getDate()).padStart(2, '0');
    const m = String(isoDate.getMonth() + 1).padStart(2, '0');
    const y = isoDate.getFullYear();
    return `${d}/${m}/${y}`;
  }
  const str = String(isoDate).trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) return str;
  const datePart = str.split('T')[0].split(' ')[0];
  const parts = datePart.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return str;
}

export function formatVnd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '0 ₫';
  return `${Math.round(num).toLocaleString('vi-VN')} ₫`;
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// =========================================
// Badges & SVG Icons
// =========================================

export function classTypeBadge(classType) {
  switch (classType) {
    case 'ONE_ON_ONE':
      return '<span class="badge badge-emerald">1 Kèm 1</span>';
    case 'OFFLINE':
      return '<span class="badge badge-ocean">Offline</span>';
    case 'ONLINE':
      return '<span class="badge badge-purple">Online</span>';
    default:
      return `<span class="badge badge-muted">${escapeHtml(classType || '')}</span>`;
  }
}

export function lessonsBadge(count) {
  const n = Number(count) || 0;
  if (n <= 0) {
    return `<span class="badge badge-danger">Hết buổi (${n})</span>`;
  }
  if (n <= 2) {
    return `<span class="badge badge-warning">Sắp hết (${n})</span>`;
  }
  return `<span class="badge badge-emerald">Còn ${n} buổi</span>`;
}

const ICON_PATHS = {
  calendar:
    '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>',
  students:
    '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
  user:
    '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle>',
  classes:
    '<path d="M22 10v6M2 10l10-5 10 5-10 5z"></path><path d="M6 12v5c3 3 9 3 12 0v-5"></path>',
  payment:
    '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line>',
  settings:
    '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>',
  plus:
    '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>',
  edit:
    '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>',
  delete:
    '<polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line>',
  search:
    '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
  check:
    '<polyline points="20 6 9 17 4 12"></polyline>',
  close:
    '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>',
  arrow_left:
    '<polyline points="15 18 9 12 15 6"></polyline>',
  arrow_right:
    '<polyline points="9 18 15 12 9 6"></polyline>',
  warning:
    '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line>',
  info:
    '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line>',
  piano:
    '<rect x="3" y="4" width="18" height="16" rx="2"></rect><line x1="9" y1="4" x2="9" y2="20"></line><line x1="15" y1="4" x2="15" y2="20"></line><rect x="7.5" y="4" width="3" height="9" fill="currentColor" stroke="none"></rect><rect x="13.5" y="4" width="3" height="9" fill="currentColor" stroke="none"></rect>',
  menu:
    '<line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line>',
  clock:
    '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>',
  link:
    '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>',
  map_pin:
    '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle>',
  refresh:
    '<polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>',
  backup:
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line>',
  restore:
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>',
  bell:
    '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path>',
};

export function iconSvg(name, size = 18) {
  const inner = ICON_PATHS[name] || ICON_PATHS.info;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-${escapeHtml(name)}" aria-hidden="true">${inner}</svg>`;
}

// =========================================
// Toast Notifications
// =========================================

export function showToast(message, level = 'success', duration = 3200) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const iconMap = {
    success: 'check',
    error: 'close',
    warning: 'warning',
    info: 'info',
  };
  const safeLevel = iconMap[level] ? level : 'info';

  const toast = document.createElement('div');
  toast.className = `toast toast-${safeLevel}`;
  toast.innerHTML = `
    <span class="toast-icon">${iconSvg(iconMap[safeLevel], 18)}</span>
    <span class="toast-msg">${escapeHtml(message)}</span>
    <button type="button" class="toast-close" aria-label="Đóng">${iconSvg('close', 15)}</button>
  `;

  let timerId = null;
  const dismiss = () => {
    if (timerId) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (!toast.isConnected || toast.classList.contains('is-hiding')) return;
    toast.classList.add('is-hiding');
    setTimeout(() => {
      toast.remove();
    }, 200);
  };

  toast.querySelector('.toast-close')?.addEventListener('click', dismiss);
  root.appendChild(toast);

  if (duration > 0) {
    timerId = setTimeout(dismiss, duration);
  }
}

// =========================================
// Modal System (Stack-safe)
// =========================================

const modalStack = [];

function handleGlobalKeydown(e) {
  if (e.key === 'Escape' && modalStack.length > 0) {
    const top = modalStack[modalStack.length - 1];
    top.close();
  }
}

document.addEventListener('keydown', handleGlobalKeydown);

export function openModal({
  title = '',
  subtitle = '',
  size = 'md',
  bodyHtml = '',
  footerHtml = '',
  onMount = null,
}) {
  const root = document.getElementById('modal-root');
  if (!root) {
    throw new Error('Missing #modal-root container');
  }

  const sizeClass = ['sm', 'md', 'lg', 'xl'].includes(size) ? `modal-${size}` : 'modal-md';

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.style.zIndex = String(1000 + modalStack.length * 10);

  backdrop.innerHTML = `
    <div class="modal-dialog ${sizeClass}" role="dialog" aria-modal="true">
      <div class="modal-header">
        <div>
          <h2 class="modal-title">${escapeHtml(title)}</h2>
          ${subtitle ? `<p class="modal-subtitle">${escapeHtml(subtitle)}</p>` : ''}
        </div>
        <button type="button" class="btn-icon btn-icon-sm modal-close-btn" aria-label="Đóng">
          ${iconSvg('close', 16)}
        </button>
      </div>
      <div class="modal-error-banner" role="alert"></div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : '<div class="modal-footer" style="display:none"></div>'}
    </div>
  `;

  const dialogEl = backdrop.querySelector('.modal-dialog');
  const bodyEl = backdrop.querySelector('.modal-body');
  const footerEl = backdrop.querySelector('.modal-footer');
  const errorEl = backdrop.querySelector('.modal-error-banner');
  const closeBtn = backdrop.querySelector('.modal-close-btn');

  let closed = false;
  const controller = {
    el: dialogEl,
    bodyEl,
    footerEl,
    close() {
      if (closed) return;
      closed = true;
      const idx = modalStack.indexOf(controller);
      if (idx !== -1) modalStack.splice(idx, 1);
      backdrop.remove();
    },
    setError(msg) {
      if (msg) {
        errorEl.textContent = msg;
        errorEl.classList.add('is-visible');
        errorEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else {
        errorEl.textContent = '';
        errorEl.classList.remove('is-visible');
      }
    },
  };

  closeBtn?.addEventListener('click', () => controller.close());
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) {
      controller.close();
    }
  });

  modalStack.push(controller);
  root.appendChild(backdrop);

  if (typeof onMount === 'function') {
    onMount(controller);
  }

  return controller;
}

export function closeModal() {
  if (modalStack.length > 0) {
    const top = modalStack[modalStack.length - 1];
    top.close();
  }
}

export function confirmDialog({
  title = 'Xác nhận',
  message = '',
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  isDanger = true,
  onConfirm,
}) {
  const btnClass = isDanger ? 'btn-danger' : 'btn-primary';
  const modal = openModal({
    title,
    size: 'sm',
    bodyHtml: `<p style="margin: 4px 0 8px; color: var(--text-secondary); white-space: pre-line;">${escapeHtml(message)}</p>`,
    footerHtml: `
      <button type="button" class="btn btn-outline" data-action="cancel">${escapeHtml(cancelText)}</button>
      <button type="button" class="btn ${btnClass}" data-action="confirm">${escapeHtml(confirmText)}</button>
    `,
    onMount: (ctrl) => {
      const btnCancel = ctrl.footerEl.querySelector('[data-action="cancel"]');
      const btnConfirm = ctrl.footerEl.querySelector('[data-action="confirm"]');

      btnCancel?.addEventListener('click', () => ctrl.close());
      btnConfirm?.addEventListener('click', async () => {
        if (typeof onConfirm !== 'function') {
          ctrl.close();
          return;
        }
        btnConfirm.disabled = true;
        try {
          await onConfirm();
          ctrl.close();
        } catch (err) {
          btnConfirm.disabled = false;
          ctrl.setError(err?.message || 'Có lỗi xảy ra');
        }
      });
    },
  });
  return modal;
}

// =========================================
// Interactive Vietnamese Calendar Picker
// =========================================

function parseIsoParts(iso) {
  if (!iso) return null;
  if (iso instanceof Date) {
    return { y: iso.getFullYear(), m: iso.getMonth() + 1, d: iso.getDate() };
  }
  const parts = String(iso).split('T')[0].split('-');
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d) return null;
  return { y, m, d };
}

function toIso(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function getMondayWeekday(y, m, d) {
  // 0 = Monday .. 6 = Sunday
  const jsDay = new Date(y, m - 1, d).getDay();
  return (jsDay + 6) % 7;
}

function diffDaysIso(startIso, endIso) {
  const sp = parseIsoParts(startIso);
  const ep = parseIsoParts(endIso);
  if (!sp || !ep) return 1;
  const sUtc = Date.UTC(sp.y, sp.m - 1, sp.d);
  const eUtc = Date.UTC(ep.y, ep.m - 1, ep.d);
  return Math.round((eUtc - sUtc) / 86400000) + 1;
}

export function renderCalendarPicker(
  container,
  {
    mode = 'single',
    initialDate = todayIso(),
    initialEndDate = null,
    onSelect = null,
    onRangeSelect = null,
  } = {}
) {
  if (!container) return null;

  let currentMode = mode === 'range' ? 'range' : 'single';
  const initParts = parseIsoParts(initialDate) || parseIsoParts(todayIso());
  let selectedDate = toIso(initParts.y, initParts.m, initParts.d);
  let startDate = selectedDate;

  const endParts = parseIsoParts(initialEndDate || selectedDate);
  let endDate = toIso(endParts.y, endParts.m, endParts.d);
  if (endDate < startDate) endDate = startDate;

  let viewYear = initParts.y;
  let viewMonth = initParts.m;
  let activeRangeTarget = 'start';
  const today = todayIso();

  function render() {
    const firstWeekday = getMondayWeekday(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();

    let cellsHtml = '';
    for (let i = 0; i < firstWeekday; i++) {
      cellsHtml += '<span class="cal-picker-day is-empty"></span>';
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toIso(viewYear, viewMonth, day);
      const classes = ['cal-picker-day'];
      if (iso === today) classes.push('is-today');

      if (currentMode === 'single') {
        if (iso === selectedDate) classes.push('is-selected');
      } else {
        if (iso === startDate || iso === endDate) {
          classes.push('is-selected');
        } else if (iso > startDate && iso < endDate) {
          classes.push('is-in-range');
        }
      }

      cellsHtml += `<button type="button" class="${classes.join(' ')}" data-iso="${iso}">${day}</button>`;
    }

    let summaryText = '';
    if (currentMode === 'single') {
      const sp = parseIsoParts(selectedDate);
      const wVn = WEEKDAY_VN[getMondayWeekday(sp.y, sp.m, sp.d)];
      summaryText = `📅 Ngày đã chọn: ${wVn}, ngày ${formatDateDisplay(selectedDate)} (${selectedDate})`;
    } else {
      const numDays = diffDaysIso(startDate, endDate);
      summaryText = `📅 Thời gian nghỉ: Từ ${formatDateDisplay(startDate)} đến ${formatDateDisplay(endDate)} (${numDays} ngày)`;
    }

    const rangeControlsHtml =
      currentMode === 'range'
        ? `
          <div style="display:flex; gap:6px; justify-content:center; margin-bottom:8px;">
            <button type="button" class="btn btn-xs ${activeRangeTarget === 'start' ? 'btn-primary' : 'btn-outline'}" data-range-target="start">
              Từ ngày: ${formatDateDisplay(startDate)}
            </button>
            <button type="button" class="btn btn-xs ${activeRangeTarget === 'end' ? 'btn-primary' : 'btn-outline'}" data-range-target="end">
              Đến ngày: ${formatDateDisplay(endDate)}
            </button>
          </div>
        `
        : '';

    container.innerHTML = `
      <div class="cal-picker">
        <div class="cal-picker-header">
          <button type="button" class="btn-icon btn-icon-sm" data-cal-nav="prev" aria-label="Tháng trước">
            ${iconSvg('arrow_left', 15)}
          </button>
          <span class="cal-picker-month">Tháng ${String(viewMonth).padStart(2, '0')} / ${viewYear}</span>
          <button type="button" class="btn-icon btn-icon-sm" data-cal-nav="next" aria-label="Tháng sau">
            ${iconSvg('arrow_right', 15)}
          </button>
        </div>
        ${rangeControlsHtml}
        <div class="cal-picker-weekdays">
          ${SHORT_WEEKDAYS.map(
            (w, idx) => `<span class="cal-picker-weekday ${idx === 6 ? 'is-sunday' : ''}">${w}</span>`
          ).join('')}
        </div>
        <div class="cal-picker-grid">
          ${cellsHtml}
        </div>
        <div class="cal-picker-summary">${escapeHtml(summaryText)}</div>
      </div>
    `;

    container.querySelector('[data-cal-nav="prev"]')?.addEventListener('click', () => {
      if (viewMonth === 1) {
        viewMonth = 12;
        viewYear -= 1;
      } else {
        viewMonth -= 1;
      }
      render();
    });

    container.querySelector('[data-cal-nav="next"]')?.addEventListener('click', () => {
      if (viewMonth === 12) {
        viewMonth = 1;
        viewYear += 1;
      } else {
        viewMonth += 1;
      }
      render();
    });

    container.querySelectorAll('[data-range-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeRangeTarget = btn.dataset.rangeTarget;
        render();
      });
    });

    container.querySelectorAll('.cal-picker-day[data-iso]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const iso = btn.dataset.iso;
        if (currentMode === 'single') {
          selectedDate = iso;
          render();
          if (typeof onSelect === 'function') onSelect(selectedDate);
        } else {
          if (activeRangeTarget === 'start') {
            startDate = iso;
            if (endDate < startDate) endDate = startDate;
            activeRangeTarget = 'end';
          } else {
            endDate = iso;
            if (endDate < startDate) startDate = endDate;
            activeRangeTarget = 'start';
          }
          render();
          if (typeof onRangeSelect === 'function') onRangeSelect(startDate, endDate);
        }
      });
    });
  }

  render();

  return {
    getDate: () => selectedDate,
    getRange: () => [startDate, endDate],
    setDate(iso) {
      const p = parseIsoParts(iso);
      if (!p) return;
      selectedDate = toIso(p.y, p.m, p.d);
      viewYear = p.y;
      viewMonth = p.m;
      render();
    },
    setRange(sIso, eIso) {
      const sp = parseIsoParts(sIso);
      const ep = parseIsoParts(eIso || sIso);
      if (!sp || !ep) return;
      startDate = toIso(sp.y, sp.m, sp.d);
      endDate = toIso(ep.y, ep.m, ep.d);
      if (endDate < startDate) endDate = startDate;
      viewYear = sp.y;
      viewMonth = sp.m;
      render();
    },
    setMode(newMode) {
      currentMode = newMode === 'range' ? 'range' : 'single';
      render();
    },
  };
}

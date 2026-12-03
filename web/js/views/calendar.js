/**
 * Weekly Calendar View — 100% feature parity with frontend/screens/calendar_screen.py
 * (with group offline attendance opening the class roster modal).
 */

import { api } from '../api.js';
import { store } from '../state.js';
import {
  showToast,
  confirmDialog,
  formatDateDisplay,
  todayIso,
  escapeHtml,
  iconSvg,
} from '../components.js';
import {
  openScheduleModal,
  openSingleAttendanceModal,
  openClassAttendanceModal,
  openHolidayModal,
} from '../modals/calendar_modals.js';

export const CLASS_PALETTES = [
  { bg: '#ECFDF5', border: '#10B981', hover: '#059669', tagBg: '#D1FAE5', tagText: '#047857' },
  { bg: '#EFF6FF', border: '#3B82F6', hover: '#2563EB', tagBg: '#DBEAFE', tagText: '#1D4ED8' },
  { bg: '#F5F3FF', border: '#8B5CF6', hover: '#7C3AED', tagBg: '#EDE9FE', tagText: '#6D28D9' },
  { bg: '#FFFBEB', border: '#F59E0B', hover: '#D97706', tagBg: '#FEF3C7', tagText: '#B45309' },
  { bg: '#FFF1F2', border: '#F43F5E', hover: '#E11D48', tagBg: '#FFE4E6', tagText: '#BE123C' },
  { bg: '#F0FDFA', border: '#14B8A6', hover: '#0D9488', tagBg: '#CCFBF1', tagText: '#0F766E' },
  { bg: '#EEF2FF', border: '#6366F1', hover: '#4F46E5', tagBg: '#E0E7FF', tagText: '#4338CA' },
  { bg: '#FFF7ED', border: '#EA580C', hover: '#C2410C', tagBg: '#FFEDD5', tagText: '#9A3412' },
  { bg: '#FDF4FF', border: '#D946EF', hover: '#C026D3', tagBg: '#FAE8FF', tagText: '#A21CAF' },
  { bg: '#ECFEFF', border: '#0891B2', hover: '#0E7490', tagBg: '#CFFAFE', tagText: '#155E75' },
];

export function getClassPalette(event) {
  const key = String(
    event.class_id || event.student_id || event.class_name || event.lesson_title || event.id || ''
  );
  let h = 0;
  for (let i = 0; i < key.length; i += 1) {
    h = (Math.imul(h, 31) + key.charCodeAt(i)) >>> 0;
  }
  return CLASS_PALETTES[h % CLASS_PALETTES.length];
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

function formatDayMonth(iso) {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

function getMeetLabel(rawUrl) {
  const url = (rawUrl || '').trim().toLowerCase();
  if (url.includes('meet.google')) return '🌐 Google Meet';
  if (url.includes('zoom.us')) return '🌐 Zoom Meeting';
  if (url.includes('teams')) return '🌐 MS Teams';
  return '🌐 Học Online';
}

function ensureCalendarStyles() {
  if (document.getElementById('daopiano-calendar-styles')) return;
  const style = document.createElement('style');
  style.id = 'daopiano-calendar-styles';
  style.textContent = `
    .cal-main-col {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
    }
    .cal-empty-day {
      text-align: center;
      color: var(--text-muted);
      font-size: 12px;
      padding: 26px 6px;
    }
    .cal-holiday-card {
      background: var(--danger-light);
      border: 1.5px solid var(--danger);
      border-radius: 10px;
      padding: 16px 8px;
      text-align: center;
      cursor: pointer;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
      margin-top: 4px;
    }
    .cal-holiday-card:hover {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(239, 68, 68, 0.15);
    }
    .cal-holiday-title {
      font-size: 14px;
      font-weight: 700;
      color: var(--danger-hover);
      margin-bottom: 4px;
    }
    .cal-holiday-time {
      font-size: 11px;
      font-weight: 700;
      color: var(--danger-text);
      margin-bottom: 4px;
    }
    .cal-holiday-sub {
      font-size: 11px;
      color: var(--text-secondary);
    }
    .cal-event-time-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
    }
    .cal-event-time {
      font-size: 11.5px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .cal-event-actions-mini {
      display: flex;
      align-items: center;
      gap: 2px;
    }
    .cal-mini-btn {
      background: transparent;
      border: none;
      border-radius: 4px;
      padding: 2px 4px;
      font-size: 12px;
      line-height: 1;
      cursor: pointer;
      color: var(--text-secondary);
      transition: background-color 0.12s ease, color 0.12s ease;
    }
    .cal-mini-btn:hover {
      background: rgba(15, 23, 42, 0.08);
      color: var(--text-primary);
    }
    .cal-mini-btn.danger {
      color: var(--danger);
    }
    .cal-mini-btn.danger:hover {
      background: var(--danger-light);
      color: var(--danger-hover);
    }
    .cal-event-tag {
      display: inline-flex;
      align-self: flex-start;
      padding: 2px 6px;
      border-radius: 4px;
      border-width: 1px;
      border-style: solid;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.02em;
      line-height: 1.25;
    }
    .cal-event-name {
      font-size: 13px;
      font-weight: 700;
      color: var(--text-primary);
      line-height: 1.3;
      word-break: break-word;
    }
    .cal-event-loc {
      font-size: 11.5px;
      color: var(--text-secondary);
      word-break: break-word;
    }
    .cal-event-link {
      font-size: 11.5px;
      font-weight: 700;
      text-decoration: none;
      display: inline-block;
      word-break: break-word;
    }
    .cal-event-link:hover {
      text-decoration: underline;
    }
    .cal-att-btn {
      width: 100%;
      border: 1px solid transparent;
      border-radius: 6px;
      padding: 6px 8px;
      font-size: 11.5px;
      font-weight: 700;
      color: var(--text-white);
      cursor: pointer;
      margin-top: 2px;
      transition: filter 0.12s ease;
    }
    .cal-att-btn:hover {
      filter: brightness(0.94);
    }
    .cal-att-btn.is-subtle {
      background: var(--emerald-light) !important;
      color: var(--emerald-text) !important;
      border-color: var(--emerald-border) !important;
    }
    .cal-att-btn.is-subtle-warn {
      background: var(--warning-light) !important;
      color: var(--warning-text) !important;
      border-color: var(--warning-border) !important;
    }
    .cal-sidebar-head {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .cal-reminder-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: calc(100vh - 230px);
      overflow-y: auto;
      padding-right: 2px;
    }
    .reminder-card.is-critical {
      background: var(--danger-light);
      border-color: var(--danger);
    }
    .reminder-card.is-warning {
      background: var(--warning-light);
      border-color: var(--warning);
    }
    .reminder-card.is-info {
      background: var(--info-light);
      border-color: var(--info);
    }
    .cal-rem-title {
      font-size: 13px;
      font-weight: 700;
      color: var(--text-primary);
    }
    .cal-rem-msg {
      font-size: 12px;
      color: var(--text-secondary);
      line-height: 1.35;
    }
  `;
  document.head.appendChild(style);
}

export async function renderCalendarView(container) {
  ensureCalendarStyles();

  if (!store.state.currentWeekDate) {
    store.setWeekDate(todayIso());
  }

  container.innerHTML = `
    <div class="calendar-layout" id="cal-view-root">
      <div class="cal-main-col">
        <div class="glass-card calendar-toolbar">
          <div class="calendar-nav-group">
            <button type="button" class="btn-icon" id="cal-prev-week" title="Tuần trước" aria-label="Tuần trước">
              ${iconSvg('arrow_left', 16)}
            </button>
            <button type="button" class="btn btn-outline btn-sm" id="cal-today-btn">Hôm nay</button>
            <button type="button" class="btn-icon" id="cal-next-week" title="Tuần sau" aria-label="Tuần sau">
              ${iconSvg('arrow_right', 16)}
            </button>
          </div>
          <div class="calendar-week-label" id="cal-week-range">Đang tải lịch tuần...</div>
          <div>
            <button type="button" class="btn btn-primary btn-sm" id="cal-add-schedule">
              ${iconSvg('plus', 15)} Thêm ca học
            </button>
          </div>
        </div>
        <div class="calendar-week-grid" id="cal-week-grid">
          <div class="glass-card empty-state" style="grid-column: 1 / -1;">
            <div class="spinner"></div>
            <div>Đang tải lịch học...</div>
          </div>
        </div>
      </div>

      <aside class="glass-card reminders-panel">
        <button type="button" class="btn btn-primary" id="cal-open-holiday" style="width:100%;">
          🏖️ Đặt lịch nghỉ dạy
        </button>
        <div class="cal-sidebar-head">
          <span style="color:var(--warning); display:inline-flex;">${iconSvg('warning', 20)}</span>
          <span>NHẮC NHỞ NHANH</span>
        </div>
        <div class="cal-reminder-list" id="cal-reminder-list">
          <div class="cal-empty-day">Đang tải nhắc nhở...</div>
        </div>
      </aside>
    </div>
  `;

  const rootEl = container.querySelector('#cal-view-root');
  const weekRangeEl = container.querySelector('#cal-week-range');
  const weekGridEl = container.querySelector('#cal-week-grid');
  const reminderListEl = container.querySelector('#cal-reminder-list');

  let refreshSeq = 0;

  async function refresh() {
    if (!rootEl.isConnected) return;
    const mySeq = ++refreshSeq;
    const targetDate = store.state.currentWeekDate || todayIso();

    try {
      const [weekData, reminders] = await Promise.all([
        api.getWeekSchedules(targetDate),
        api.getReminders(),
      ]);

      if (!rootEl.isConnected || mySeq !== refreshSeq) return;

      const startDisp = formatDateDisplay(weekData.week_start);
      const endDisp = formatDateDisplay(weekData.week_end);
      weekRangeEl.textContent = `Tuần: ${startDisp} - ${endDisp}`;

      renderWeekGrid(weekData.days || []);
      renderReminders(reminders || []);
    } catch (err) {
      if (!rootEl.isConnected || mySeq !== refreshSeq) return;
      showToast(err.message || 'Không thể tải lịch tuần.', 'error');
    }
  }

  function renderWeekGrid(days) {
    weekGridEl.innerHTML = '';
    const today = todayIso();

    for (const day of days) {
      const dStr = day.date;
      const isHoliday = Boolean(day.holiday);
      const isToday = day.is_today !== undefined ? Boolean(day.is_today) : dStr === today;
      const dayName = day.day_name || '';
      const dayDatePart = day.day_label || formatDayMonth(dStr);

      const col = document.createElement('div');
      col.className = 'calendar-day-col' + (isHoliday ? ' is-holiday' : isToday ? ' is-today' : '');

      const head = document.createElement('div');
      head.className = 'calendar-day-header';
      head.innerHTML = `
        <div class="calendar-day-name">${escapeHtml(dayName)}${isHoliday ? '  🏖️ NGHỈ' : ''}</div>
        <div class="calendar-day-date">${escapeHtml(dayDatePart)}</div>
      `;
      col.appendChild(head);

      const cardsBox = document.createElement('div');
      cardsBox.className = 'calendar-day-events';

      if (isHoliday) {
        const h = day.holiday;
        const timeNote = h.is_all_day !== false ? 'Cả ngày' : `Từ ${h.start_time} đến ${h.end_time}`;
        const hCard = document.createElement('div');
        hCard.className = 'cal-holiday-card';
        hCard.innerHTML = `
          <div class="cal-holiday-title">🏖️ NGHỈ HỌC</div>
          <div class="cal-holiday-time">(${escapeHtml(timeNote)})</div>
          <div class="cal-holiday-sub">Tất cả ca dạy tạm ngưng</div>
        `;
        hCard.addEventListener('click', () => {
          openHolidayModal({ initialTab: 'list', onSaved: refresh });
        });
        cardsBox.appendChild(hCard);
      } else {
        const events = [...(day.events || [])].sort((a, b) =>
          (a.start_time || '').localeCompare(b.start_time || '')
        );

        if (events.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'cal-empty-day';
          empty.textContent = 'Trống lịch';
          cardsBox.appendChild(empty);
        } else {
          for (const event of events) {
            cardsBox.appendChild(createEventCard(event));
          }
        }
      }

      col.appendChild(cardsBox);
      weekGridEl.appendChild(col);
    }
  }

  function createEventCard(event) {
    const palette = getClassPalette(event);
    let bgCard = palette.bg;
    let borderC = palette.border;
    let hoverC = palette.hover;
    let tagBg = palette.tagBg;
    let tagCol = palette.tagText;

    const isRescheduled = Boolean(event.original_schedule_id);
    const isHolidayEvent = event.status === 'HOLIDAY';

    let tagText = '';
    if (isHolidayEvent) {
      bgCard = '#FFFBEB';
      borderC = '#F59E0B';
      hoverC = '#D97706';
      tagBg = '#FEF3C7';
      tagCol = '#B45309';
      tagText = '🏖️ NGHỈ HỌC';
    } else if (event.class_type === 'ONE_ON_ONE') {
      tagText = '1 KÈM 1' + (isRescheduled ? ' • ĐỔI LỊCH' : '');
    } else if (event.class_type === 'ONLINE') {
      tagText = 'ONLINE' + (isRescheduled ? ' • ĐỔI LỊCH' : '');
    } else {
      tagText = 'OFFLINE' + (isRescheduled ? ' • ĐỔI LỊCH' : '');
    }

    const displayName = event.student_name || event.class_name || event.lesson_title || 'Ca học';
    const isOnlineOr1on1 =
      event.class_type === 'ONE_ON_ONE' ||
      event.class_type === 'ONLINE' ||
      (event.student_id != null && event.class_type !== 'OFFLINE');

    let locHtml = '';
    if (!isOnlineOr1on1) {
      if (event.online_url && event.online_url.trim()) {
        const rawUrl = event.online_url.trim();
        const label = getMeetLabel(rawUrl);
        locHtml = `<a class="cal-event-link" href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer" style="color:${tagCol};">${escapeHtml(label)}</a>`;
      } else {
        const locVal = event.location || 'Phòng học 1';
        locHtml = `<div class="cal-event-loc">📍 ${escapeHtml(locVal)}</div>`;
      }
    }

    const card = document.createElement('div');
    card.className = 'event-card';
    card.style.background = bgCard;
    card.style.borderColor = borderC;

    const attendances = event.attendances || [];
    const is1on1OrOnlineForAtt =
      event.class_type === 'ONE_ON_ONE' ||
      event.class_type === 'ONLINE' ||
      Boolean(event.student_id);

    let attBtnText = 'Mặc định có mặt • Đánh vắng';
    let attBtnBg = borderC;
    let attBtnClass = 'cal-att-btn js-att-btn';

    if (isHolidayEvent) {
      attBtnText = '🏖️ Nghỉ học';
      attBtnBg = '#F59E0B';
    } else if (is1on1OrOnlineForAtt) {
      const isAbsent = attendances.some((a) => a.status === 'ABSENT');
      const isReschedAtt = attendances.some((a) => a.status === 'RESCHEDULED');
      const isPresent = attendances.some((a) => a.status === 'PRESENT');

      if (isAbsent) {
        attBtnText = '✕ Vắng mặt';
        attBtnBg = '#F59E0B';
      } else if (isReschedAtt) {
        attBtnText = '🔄 Đổi lịch';
        attBtnBg = '#8B5CF6';
      } else if (isPresent) {
        attBtnText = '✓ Có mặt • Đánh vắng';
        attBtnBg = '#10B981';
      } else {
        attBtnText = 'Mặc định có mặt • Đánh vắng';
        attBtnClass = 'cal-att-btn js-att-btn is-subtle';
      }
    } else {
      const totalStudents = Number(event.class_student_count || 0);
      const presentCount = attendances.filter((a) => a.status === 'PRESENT').length;
      const absentCount = attendances.filter((a) => a.status === 'ABSENT').length;
      const reschedCount = attendances.filter((a) => a.status === 'RESCHEDULED').length;
      const recordedCount = attendances.length;
      const isDue = Boolean(event.is_due);

      if (totalStudents > 0 && reschedCount === totalStudents) {
        attBtnText = `🔄 Đổi lịch cả lớp (${totalStudents})`;
        attBtnBg = '#8B5CF6';
      } else if (absentCount > 0) {
        attBtnText =
          totalStudents > 0
            ? `✓ Có mặt (${presentCount}/${totalStudents}) • Vắng ${absentCount}`
            : `Vắng ${absentCount}`;
        if ((totalStudents > 0 && recordedCount >= totalStudents) || isDue) {
          attBtnBg = '#F59E0B';
        } else {
          attBtnClass = 'cal-att-btn js-att-btn is-subtle-warn';
        }
      } else if (presentCount > 0) {
        attBtnText =
          totalStudents > 0
            ? `✓ Có mặt (${presentCount}/${totalStudents}) • Đánh vắng`
            : '✓ Có mặt • Đánh vắng';
        attBtnBg = '#10B981';
      } else {
        attBtnText =
          totalStudents > 0
            ? `Mặc định có mặt • Đánh vắng (${totalStudents})`
            : 'Mặc định có mặt • Đánh vắng';
        attBtnClass = 'cal-att-btn js-att-btn is-subtle';
      }
    }

    card.innerHTML = `
      <div class="cal-event-time-row">
        <span class="cal-event-time">${escapeHtml(event.start_time)} - ${escapeHtml(event.end_time)}</span>
        <span class="cal-event-actions-mini">
          <button type="button" class="cal-mini-btn js-edit-sch" title="Chỉnh sửa ca học" aria-label="Chỉnh sửa ca học">✏️</button>
          ${
            isRescheduled
              ? '<button type="button" class="cal-mini-btn danger js-del-resched" title="Hủy ca đổi lịch & khôi phục ca cũ" aria-label="Hủy đổi lịch">🗑️</button>'
              : ''
          }
        </span>
      </div>
      <div class="cal-event-tag" style="background:${tagBg}; border-color:${borderC}; color:${tagCol};">
        ${escapeHtml(tagText)}
      </div>
      <div class="cal-event-name">${escapeHtml(displayName)}</div>
      ${locHtml}
      <button type="button" class="${attBtnClass}" style="background:${attBtnBg};">
        ${escapeHtml(attBtnText)}
      </button>
    `;

    const linkEl = card.querySelector('.cal-event-link');
    if (linkEl) {
      linkEl.addEventListener('click', (e) => e.stopPropagation());
    }

    const editBtn = card.querySelector('.js-edit-sch');
    if (editBtn) {
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openScheduleModal({ schedule: event, onSaved: refresh });
      });
    }

    const delReschedBtn = card.querySelector('.js-del-resched');
    if (delReschedBtn) {
      delReschedBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        confirmDialog({
          title: 'Hủy ca đổi lịch',
          message:
            'Bạn có chắc muốn xóa ca đổi lịch này?\nCa học cũ sẽ được tự động khôi phục lại trên bảng lịch.',
          confirmText: 'Xóa & khôi phục',
          isDanger: true,
          onConfirm: async () => {
            await api.deleteSchedule(event.id);
            showToast('Đã xóa ca đổi lịch và khôi phục ca học cũ thành công.', 'success');
            await refresh();
          },
        });
      });
    }

    const handleOpenAttendance = () => {
      if (isHolidayEvent) {
        showToast(
          `Ca học '${event.lesson_title || displayName}' tạm nghỉ do ngày nghỉ của giáo viên.`,
          'info'
        );
        return;
      }
      if (is1on1OrOnlineForAtt) {
        openSingleAttendanceModal(event, refresh);
      } else {
        openClassAttendanceModal(event, refresh);
      }
    };

    const attBtn = card.querySelector('.js-att-btn');
    attBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleOpenAttendance();
    });

    card.addEventListener('click', () => {
      if (isHolidayEvent) {
        showToast('Ca học này thuộc ngày nghỉ học.', 'info');
        return;
      }
      handleOpenAttendance();
    });

    card.addEventListener('mouseenter', () => {
      card.style.borderColor = hoverC;
    });
    card.addEventListener('mouseleave', () => {
      card.style.borderColor = borderC;
    });

    return card;
  }

  function renderReminders(reminders) {
    reminderListEl.innerHTML = '';
    if (!reminders.length) {
      reminderListEl.innerHTML = '<div class="cal-empty-day">Không có cảnh báo nào.</div>';
      return;
    }

    for (const r of reminders) {
      const sev = (r.severity || 'INFO').toLowerCase();
      const cls =
        sev === 'critical' ? 'is-critical' : sev === 'warning' ? 'is-warning' : 'is-info';
      const item = document.createElement('div');
      item.className = `reminder-card ${cls}`;
      item.innerHTML = `
        <div class="cal-rem-title">${escapeHtml(r.title)}</div>
        <div class="cal-rem-msg">${escapeHtml(r.message)}</div>
      `;
      reminderListEl.appendChild(item);
    }
  }

  container.querySelector('#cal-prev-week').addEventListener('click', () => {
    store.setWeekDate(addDaysIso(store.state.currentWeekDate || todayIso(), -7));
    refresh();
  });

  container.querySelector('#cal-next-week').addEventListener('click', () => {
    store.setWeekDate(addDaysIso(store.state.currentWeekDate || todayIso(), 7));
    refresh();
  });

  container.querySelector('#cal-today-btn').addEventListener('click', () => {
    store.setWeekDate(todayIso());
    refresh();
  });

  container.querySelector('#cal-add-schedule').addEventListener('click', () => {
    openScheduleModal({
      initialDate: store.state.currentWeekDate || todayIso(),
      onSaved: refresh,
    });
  });

  container.querySelector('#cal-open-holiday').addEventListener('click', () => {
    openHolidayModal({ initialTab: 'create', onSaved: refresh });
  });

  // Auto-refresh when store emits cross-view data events while calendar is mounted
  const onExternalChange = () => {
    if (!rootEl.isConnected) {
      unsubSchedules();
      unsubAttendance();
      unsubHolidays();
      return;
    }
    refresh();
  };
  const unsubSchedules = store.on('schedules_changed', onExternalChange);
  const unsubAttendance = store.on('attendance_changed', onExternalChange);
  const unsubHolidays = store.on('holidays_changed', onExternalChange);

  await refresh();
}

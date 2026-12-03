/**
 * DaoPiano REST API Client with automatic GitHub Pages / LocalStorage fallback
 * Routes requests to FastAPI `/api/*` when reachable, or `localEngine` on static hosting.
 */

import { localEngine } from './local_engine.js';

let modePromise = null;
let resolvedLocalMode = null;

function isStaticOrigin() {
  if (typeof window === 'undefined') return false;
  const { hostname, protocol } = window.location;
  return hostname.endsWith('.github.io') || protocol === 'file:';
}

async function detectMode() {
  if (resolvedLocalMode !== null) {
    return resolvedLocalMode;
  }
  if (modePromise) {
    return modePromise;
  }

  modePromise = (async () => {
    if (isStaticOrigin()) {
      resolvedLocalMode = true;
      return true;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1000);
    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) {
        resolvedLocalMode = true;
        return true;
      }
      const data = await res.json().catch(() => null);
      if (data && data.status === 'ok') {
        resolvedLocalMode = false;
        return false;
      }
      resolvedLocalMode = true;
      return true;
    } catch {
      resolvedLocalMode = true;
      return true;
    } finally {
      clearTimeout(timer);
    }
  })();

  return modePromise;
}

function buildQuery(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

async function request(path, options = {}) {
  const config = {
    method: options.method || 'GET',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  };

  if (options.body !== undefined) {
    config.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }

  const res = await fetch(path, config);

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!res.ok) {
    let message = 'Lỗi hệ thống';
    if (data) {
      if (Array.isArray(data.detail)) {
        message = data.detail.map((item) => item?.msg || JSON.stringify(item)).join('; ') || message;
      } else if (typeof data.detail === 'string' && data.detail) {
        message = data.detail;
      } else if (typeof data.message === 'string' && data.message) {
        message = data.message;
      }
    }
    const err = new Error(message);
    err.status = res.status;
    if (data && data.code) {
      err.code = data.code;
    }
    throw err;
  }

  return data;
}

async function callRoute(localFn, serverFn) {
  const useLocal = await detectMode();
  if (useLocal) {
    return localFn();
  }
  return serverFn();
}

export const api = {
  isLocalMode() {
    if (resolvedLocalMode !== null) return resolvedLocalMode;
    return isStaticOrigin();
  },

  async ensureMode() {
    return detectMode();
  },

  // System & Dashboard
  getHealth() {
    return callRoute(() => localEngine.getHealth(), () => request('/api/health'));
  },
  getSummary() {
    return callRoute(() => localEngine.getSummary(), () => request('/api/dashboard/summary'));
  },
  getReminders() {
    return callRoute(() => localEngine.getReminders(), () => request('/api/reminders'));
  },

  // Students
  getStudents(params = {}) {
    return callRoute(
      () => localEngine.getStudents(params),
      () => request(`/api/students${buildQuery(params)}`)
    );
  },
  getStudent(id) {
    return callRoute(
      () => localEngine.getStudent(id),
      () => request(`/api/students/${encodeURIComponent(id)}`)
    );
  },
  createStudent(data) {
    return callRoute(
      () => localEngine.createStudent(data),
      () => request('/api/students', { method: 'POST', body: data })
    );
  },
  updateStudent(id, data) {
    return callRoute(
      () => localEngine.updateStudent(id, data),
      () => request(`/api/students/${encodeURIComponent(id)}`, { method: 'PUT', body: data })
    );
  },
  deleteStudent(id) {
    return callRoute(
      () => localEngine.deleteStudent(id),
      () => request(`/api/students/${encodeURIComponent(id)}`, { method: 'DELETE' })
    );
  },
  adjustStudentLessons(id, data) {
    return callRoute(
      () => localEngine.adjustStudentLessons(id, data),
      () => request(`/api/students/${encodeURIComponent(id)}/lessons`, { method: 'PATCH', body: data })
    );
  },

  // Classes
  getClasses(params = {}) {
    return callRoute(
      () => localEngine.getClasses(params),
      () => request(`/api/classes${buildQuery(params)}`)
    );
  },
  getClass(id) {
    return callRoute(
      () => localEngine.getClass(id),
      () => request(`/api/classes/${encodeURIComponent(id)}`)
    );
  },
  getClassUpcomingSessions(id, refDate) {
    return callRoute(
      () => localEngine.getClassUpcomingSessions(id, refDate),
      () =>
        request(
          `/api/classes/${encodeURIComponent(id)}/upcoming-sessions${buildQuery({ ref_date: refDate })}`
        )
    );
  },
  createClass(data) {
    return callRoute(
      () => localEngine.createClass(data),
      () => request('/api/classes', { method: 'POST', body: data })
    );
  },
  updateClass(id, data) {
    return callRoute(
      () => localEngine.updateClass(id, data),
      () => request(`/api/classes/${encodeURIComponent(id)}`, { method: 'PUT', body: data })
    );
  },
  deleteClass(id) {
    return callRoute(
      () => localEngine.deleteClass(id),
      () => request(`/api/classes/${encodeURIComponent(id)}`, { method: 'DELETE' })
    );
  },

  // Schedules
  getWeekSchedules(targetDate) {
    return callRoute(
      () => localEngine.getWeekSchedules(targetDate),
      () => request(`/api/schedules/week${buildQuery({ target_date: targetDate })}`)
    );
  },
  getBusySlots(params = {}) {
    return callRoute(
      () => localEngine.getBusySlots(params),
      () => request(`/api/schedules/busy-slots${buildQuery(params)}`)
    );
  },
  getStudentSlots(studentId) {
    return callRoute(
      () => localEngine.getStudentSlots(studentId),
      () => request(`/api/schedules/student/${encodeURIComponent(studentId)}/slots`)
    );
  },
  createSchedule(data) {
    return callRoute(
      () => localEngine.createSchedule(data),
      () => request('/api/schedules', { method: 'POST', body: data })
    );
  },
  updateSchedule(id, data) {
    return callRoute(
      () => localEngine.updateSchedule(id, data),
      () => request(`/api/schedules/${encodeURIComponent(id)}`, { method: 'PUT', body: data })
    );
  },
  deleteSchedule(id) {
    return callRoute(
      () => localEngine.deleteSchedule(id),
      () => request(`/api/schedules/${encodeURIComponent(id)}`, { method: 'DELETE' })
    );
  },

  // Attendance
  getScheduleAttendance(scheduleId) {
    return callRoute(
      () => localEngine.getScheduleAttendance(scheduleId),
      () => request(`/api/attendances/schedule/${encodeURIComponent(scheduleId)}`)
    );
  },
  markAttendance(data) {
    return callRoute(
      () => localEngine.markAttendance(data),
      () => request('/api/attendances/mark', { method: 'POST', body: data })
    );
  },
  markBatchAttendance(data) {
    return callRoute(
      () => localEngine.markBatchAttendance(data),
      () => request('/api/attendances/mark-batch', { method: 'POST', body: data })
    );
  },

  // Payments
  getPayments(studentId) {
    return callRoute(
      () => localEngine.getPayments(studentId),
      () => request(`/api/payments${buildQuery({ student_id: studentId })}`)
    );
  },
  recordPayment(data) {
    return callRoute(
      () => localEngine.recordPayment(data),
      () => request('/api/payments', { method: 'POST', body: data })
    );
  },
  toggleTuitionStatus(studentId, markAsPaid) {
    return callRoute(
      () => localEngine.toggleTuitionStatus(studentId, markAsPaid),
      () =>
        request('/api/payments/toggle-status', {
          method: 'POST',
          body: { student_id: studentId, mark_as_paid: Boolean(markAsPaid) },
        })
    );
  },

  // Holidays
  getHolidays() {
    return callRoute(() => localEngine.getHolidays(), () => request('/api/holidays'));
  },
  createHoliday(data) {
    return callRoute(
      () => localEngine.createHoliday(data),
      () => request('/api/holidays', { method: 'POST', body: data })
    );
  },
  deleteHoliday(id) {
    return callRoute(
      () => localEngine.deleteHoliday(id),
      () => request(`/api/holidays/${encodeURIComponent(id)}`, { method: 'DELETE' })
    );
  },

  // Settings & Backups
  getSettings() {
    return callRoute(() => localEngine.getSettings(), () => request('/api/settings'));
  },
  updateSettings(data) {
    return callRoute(
      () => localEngine.updateSettings(data),
      () => request('/api/settings', { method: 'PUT', body: data })
    );
  },
  getBackups() {
    return callRoute(() => localEngine.getBackups(), () => request('/api/backups'));
  },
  createBackup() {
    return callRoute(
      () => localEngine.createBackup(),
      () => request('/api/backups', { method: 'POST' })
    );
  },
  restoreBackup(folderName) {
    return callRoute(
      () => localEngine.restoreBackup(folderName),
      () => request(`/api/backups/${encodeURIComponent(folderName)}/restore`, { method: 'POST' })
    );
  },

  // JSON Export & Import (both Server Mode and GitHub Pages / LocalStorage)
  exportData() {
    return callRoute(
      () => localEngine.exportData(),
      () => request('/api/export')
    );
  },

  importData(bundle) {
    return callRoute(
      () => localEngine.importData(bundle),
      () => request('/api/import', { method: 'POST', body: bundle })
    );
  },
};

/**
 * DaoPiano REST API Client
 * Wraps all /api/* endpoints with consistent JSON parsing & error handling.
 */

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

export const api = {
  // System & Dashboard
  getHealth() {
    return request('/api/health');
  },
  getSummary() {
    return request('/api/dashboard/summary');
  },
  getReminders() {
    return request('/api/reminders');
  },

  // Students
  getStudents(params = {}) {
    return request(`/api/students${buildQuery(params)}`);
  },
  getStudent(id) {
    return request(`/api/students/${encodeURIComponent(id)}`);
  },
  createStudent(data) {
    return request('/api/students', { method: 'POST', body: data });
  },
  updateStudent(id, data) {
    return request(`/api/students/${encodeURIComponent(id)}`, { method: 'PUT', body: data });
  },
  deleteStudent(id) {
    return request(`/api/students/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  adjustStudentLessons(id, data) {
    return request(`/api/students/${encodeURIComponent(id)}/lessons`, { method: 'PATCH', body: data });
  },

  // Classes
  getClasses(params = {}) {
    return request(`/api/classes${buildQuery(params)}`);
  },
  getClass(id) {
    return request(`/api/classes/${encodeURIComponent(id)}`);
  },
  getClassUpcomingSessions(id, refDate) {
    return request(
      `/api/classes/${encodeURIComponent(id)}/upcoming-sessions${buildQuery({ ref_date: refDate })}`
    );
  },
  createClass(data) {
    return request('/api/classes', { method: 'POST', body: data });
  },
  updateClass(id, data) {
    return request(`/api/classes/${encodeURIComponent(id)}`, { method: 'PUT', body: data });
  },
  deleteClass(id) {
    return request(`/api/classes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Schedules
  getWeekSchedules(targetDate) {
    return request(`/api/schedules/week${buildQuery({ target_date: targetDate })}`);
  },
  getBusySlots(params = {}) {
    return request(`/api/schedules/busy-slots${buildQuery(params)}`);
  },
  getStudentSlots(studentId) {
    return request(`/api/schedules/student/${encodeURIComponent(studentId)}/slots`);
  },
  createSchedule(data) {
    return request('/api/schedules', { method: 'POST', body: data });
  },
  updateSchedule(id, data) {
    return request(`/api/schedules/${encodeURIComponent(id)}`, { method: 'PUT', body: data });
  },
  deleteSchedule(id) {
    return request(`/api/schedules/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Attendance
  getScheduleAttendance(scheduleId) {
    return request(`/api/attendances/schedule/${encodeURIComponent(scheduleId)}`);
  },
  markAttendance(data) {
    return request('/api/attendances/mark', { method: 'POST', body: data });
  },
  markBatchAttendance(data) {
    return request('/api/attendances/mark-batch', { method: 'POST', body: data });
  },

  // Payments
  getPayments(studentId) {
    return request(`/api/payments${buildQuery({ student_id: studentId })}`);
  },
  recordPayment(data) {
    return request('/api/payments', { method: 'POST', body: data });
  },
  toggleTuitionStatus(studentId, markAsPaid) {
    return request('/api/payments/toggle-status', {
      method: 'POST',
      body: { student_id: studentId, mark_as_paid: Boolean(markAsPaid) },
    });
  },

  // Holidays
  getHolidays() {
    return request('/api/holidays');
  },
  createHoliday(data) {
    return request('/api/holidays', { method: 'POST', body: data });
  },
  deleteHoliday(id) {
    return request(`/api/holidays/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Settings & Backups
  getSettings() {
    return request('/api/settings');
  },
  updateSettings(data) {
    return request('/api/settings', { method: 'PUT', body: data });
  },
  getBackups() {
    return request('/api/backups');
  },
  createBackup() {
    return request('/api/backups', { method: 'POST' });
  },
  restoreBackup(folderName) {
    return request(`/api/backups/${encodeURIComponent(folderName)}/restore`, { method: 'POST' });
  },
};

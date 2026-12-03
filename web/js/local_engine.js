/**
 * DaoPiano Client-Side Engine (localStorage persistence for GitHub Pages / standalone static mode)
 * Mirrors FastAPI backend services, DTO shapes, validation rules, and Vietnamese error messages.
 */

const STORAGE_KEY = 'daopiano_db_v1';

const DEFAULT_SETTINGS = {
  center_name: 'Melody Piano Studio',
  teacher_name: 'Thầy Đào',
  phone: '0912345678',
  theme: 'light',
  first_day_of_week: 'MON',
  default_lesson_duration: 60,
  default_start_hour: 7,
  default_end_hour: 20,
  backup_enabled: true,
  backup_frequency: 'daily',
};

const WEEKDAY_VN = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ Nhật'];
const WEEKDAY_EN = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const CLASS_TYPE_DISPLAY = {
  ONE_ON_ONE: '1 Kèm 1',
  OFFLINE: 'Lớp Offline',
  ONLINE: 'Lớp Online',
};

const SCHEDULE_STATUS_DISPLAY = {
  SCHEDULED: 'Đã lên lịch',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
  RESCHEDULED: 'Đã đổi lịch',
  HOLIDAY: 'Nghỉ học',
};

const ATTENDANCE_STATUS_DISPLAY = {
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng mặt',
  RESCHEDULED: 'Đổi lịch',
};

const COLOR_MAP = {
  ONE_ON_ONE: '#10B981',
  OFFLINE: '#0284C7',
  ONLINE: '#8B5CF6',
};

const PHONE_REGEX = /^(0|\+84)[0-9]{8,10}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

// =========================================
// Date, Time, Formatting & Validation Helpers
// =========================================

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function nowDateTimeStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function todayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function nowHHMM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function parseIsoDate(str) {
  if (!str) throw new Error('Ngày không hợp lệ.');
  const raw = String(str).trim().split('T')[0].split(' ')[0];
  let y, m, d;
  if (raw.includes('/')) {
    const parts = raw.split('/');
    if (parts.length !== 3) throw new Error(`Ngày không hợp lệ: '${str}'.`);
    d = Number(parts[0]);
    m = Number(parts[1]);
    y = Number(parts[2]);
  } else {
    const parts = raw.split('-');
    if (parts.length !== 3) throw new Error(`Ngày không hợp lệ: '${str}'.`);
    y = Number(parts[0]);
    m = Number(parts[1]);
    d = Number(parts[2]);
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    !Number.isInteger(y) ||
    !Number.isInteger(m) ||
    !Number.isInteger(d) ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new Error(`Ngày không hợp lệ: '${str}'.`);
  }
  return dt;
}

function formatIsoFromUtc(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeIsoDate(str) {
  return formatIsoFromUtc(parseIsoDate(str));
}

function formatDateDisplay(isoStr) {
  const dt = parseIsoDate(isoStr);
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const y = dt.getUTCFullYear();
  return `${d}/${m}/${y}`;
}

function formatDayLabel(dt) {
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

function getWeekdayMon(dt) {
  // 0=Monday .. 6=Sunday
  return (dt.getUTCDay() + 6) % 7;
}

function addDaysUtc(dt, days) {
  return new Date(dt.getTime() + days * 86400000);
}

function getWeekBounds(targetDateStr) {
  const d = parseIsoDate(targetDateStr);
  const offset = getWeekdayMon(d);
  const start = addDaysUtc(d, -offset);
  const end = addDaysUtc(start, 6);
  return [start, end];
}

function getWeekDays(targetDateStr) {
  const [start] = getWeekBounds(targetDateStr);
  return Array.from({ length: 7 }, (_, i) => addDaysUtc(start, i));
}

function timeToMinutes(t) {
  const s = String(t || '').trim();
  if (!TIME_REGEX.test(s)) {
    throw new Error(`Giờ '${t}' không đúng định dạng HH:MM.`);
  }
  const [hh, mm] = s.split(':').map(Number);
  return hh * 60 + mm;
}

function isTimeOverlap(start1, end1, start2, end2) {
  const s1 = timeToMinutes(start1);
  const e1 = timeToMinutes(end1);
  const s2 = timeToMinutes(start2);
  const e2 = timeToMinutes(end2);
  return s1 < e2 && s2 < e1;
}

function sanitizePhone(phone) {
  let cleaned = String(phone || '').trim().replace(/[\s\-.]/g, '');
  if (cleaned.startsWith('+84')) {
    cleaned = `0${cleaned.slice(3)}`;
  }
  return cleaned;
}

function cleanOptionalPhone(phone) {
  if (phone === null || phone === undefined) return '';
  const raw = String(phone).trim();
  if (!raw) return '';
  const cleaned = sanitizePhone(raw);
  if (!PHONE_REGEX.test(cleaned)) {
    throw new Error(`Số điện thoại '${phone}' không hợp lệ (cần 10 chữ số).`);
  }
  return cleaned;
}

function cleanOptionalTuitionFee(fee) {
  if (fee === null || fee === undefined || fee === '') return 0;
  const num = Number(fee);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('Học phí không hợp lệ.');
  }
  return Math.round(num);
}

function formatCurrencyVnd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '0 ₫';
  return `${Math.round(num).toLocaleString('vi-VN')} ₫`;
}

function isScheduleDue(scheduleDate, endTime, todayIso = todayStr(), currentHHMM = nowHHMM()) {
  return scheduleDate < todayIso || (scheduleDate === todayIso && currentHHMM >= endTime);
}

// =========================================
// Persistence Layer (localStorage)
// =========================================

function createEmptyDb() {
  return {
    version: 1,
    students: [],
    classes: [],
    schedules: [],
    attendances: [],
    payments: [],
    holidays: [],
    settings: { ...DEFAULT_SETTINGS },
    backups: [],
  };
}

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createEmptyDb();
      saveDb(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      students: Array.isArray(parsed.students) ? parsed.students : [],
      classes: Array.isArray(parsed.classes) ? parsed.classes : [],
      schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
      attendances: Array.isArray(parsed.attendances) ? parsed.attendances : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      holidays: Array.isArray(parsed.holidays) ? parsed.holidays : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      backups: Array.isArray(parsed.backups) ? parsed.backups : [],
    };
  } catch {
    const fresh = createEmptyDb();
    saveDb(fresh);
    return fresh;
  }
}

function saveDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// =========================================
// Internal Domain Helpers
// =========================================

function studentToDto(student, allClasses) {
  const classMap = new Map(allClasses.map((c) => [c.id, c]));
  const primaryClass = student.class_id ? classMap.get(student.class_id) : null;
  const remaining = Number(student.remaining_lessons) || 0;
  let statusLevel = 'normal';
  if (remaining === 0) statusLevel = 'critical';
  else if (remaining <= 2) statusLevel = 'warning';

  const fee = Number(student.tuition_fee) || 0;
  const enrolledClasses = allClasses.filter((c) => (c.student_ids || []).includes(student.id));

  return {
    id: student.id,
    name: student.name,
    phone: student.phone || '',
    date_of_birth: student.date_of_birth || '',
    class_type: student.class_type,
    class_type_display: CLASS_TYPE_DISPLAY[student.class_type] || student.class_type,
    class_id: student.class_id || null,
    class_name: primaryClass ? primaryClass.name : null,
    remaining_lessons: remaining,
    tuition_fee: fee,
    tuition_fee_display: formatCurrencyVnd(fee),
    created_at: student.created_at,
    updated_at: student.updated_at,
    is_active: student.is_active !== false,
    status_level: statusLevel,
    enrolled_class_ids: enrolledClasses.map((c) => c.id),
    enrolled_class_names: enrolledClasses.map((c) => c.name),
  };
}

function getClassRecurringSlots(db, classId) {
  if (!classId) return [];
  const seen = new Set();
  const slots = [];
  for (const s of db.schedules) {
    if (s.class_id !== classId || s.status === 'CANCELLED') continue;
    try {
      const wIdx = getWeekdayMon(parseIsoDate(s.date));
      const key = `${wIdx}|${s.start_time}|${s.end_time}`;
      if (!seen.has(key)) {
        seen.add(key);
        slots.push({
          day_idx: wIdx,
          day_name: WEEKDAY_VN[wIdx],
          start_time: s.start_time,
          end_time: s.end_time,
          location: s.location || 'Phòng học 1',
        });
      }
    } catch {
      continue;
    }
  }
  slots.sort((a, b) => a.day_idx - b.day_idx || a.start_time.localeCompare(b.start_time));
  return slots;
}

function classToDto(db, cls, studentNamesMap = null) {
  const namesMap =
    studentNamesMap || new Map(db.students.map((s) => [s.id, s.name]));
  const studentIds = Array.isArray(cls.student_ids) ? [...cls.student_ids] : [];
  const count = studentIds.length;
  return {
    id: cls.id,
    name: cls.name,
    class_type: cls.class_type,
    class_type_display: CLASS_TYPE_DISPLAY[cls.class_type] || cls.class_type,
    current_student_count: count,
    max_students: cls.max_students,
    student_ids: studentIds,
    created_at: cls.created_at,
    updated_at: cls.updated_at,
    is_full: count >= cls.max_students,
    recurring_slots: getClassRecurringSlots(db, cls.id),
    student_names: studentIds.filter((sid) => namesMap.has(sid)).map((sid) => namesMap.get(sid)),
  };
}

function scheduleToDto(db, s) {
  const st = s.student_id ? db.students.find((x) => x.id === s.student_id) : null;
  const cl = s.class_id ? db.classes.find((x) => x.id === s.class_id) : null;
  const classType = cl ? cl.class_type : null;
  let color = s.color;
  if (!color && classType) color = COLOR_MAP[classType] || '#0284C7';
  else if (!color) color = '#10B981';

  const duration = timeToMinutes(s.end_time) - timeToMinutes(s.start_time);
  const dayOfWeek = WEEKDAY_VN[getWeekdayMon(parseIsoDate(s.date))];

  return {
    id: s.id,
    class_id: s.class_id || null,
    class_name: cl ? cl.name : null,
    class_type: classType,
    student_id: s.student_id || null,
    student_name: st ? st.name : null,
    date: s.date,
    day_of_week: dayOfWeek,
    start_time: s.start_time,
    end_time: s.end_time,
    duration_minutes: duration,
    location: s.location ?? null,
    online_url: s.online_url ?? null,
    color,
    lesson_title: s.lesson_title,
    status: s.status || 'SCHEDULED',
    status_display: SCHEDULE_STATUS_DISPLAY[s.status || 'SCHEDULED'] || s.status,
    original_schedule_id: s.original_schedule_id || null,
    rescheduled_to_id: s.rescheduled_to_id || null,
    created_at: s.created_at,
    updated_at: s.updated_at,
  };
}

function attendanceToDto(db, a) {
  const st = db.students.find((s) => s.id === a.student_id);
  return {
    id: a.id,
    schedule_id: a.schedule_id,
    student_id: a.student_id,
    student_name: st ? st.name : null,
    attendance_date: a.attendance_date,
    status: a.status,
    status_display: ATTENDANCE_STATUS_DISPLAY[a.status] || a.status,
    note: a.note || '',
    created_at: a.created_at,
  };
}

function paymentToDto(db, p) {
  const st = db.students.find((s) => s.id === p.student_id);
  return {
    id: p.id,
    student_id: p.student_id,
    student_name: st ? st.name : null,
    amount: p.amount,
    amount_display: formatCurrencyVnd(p.amount),
    payment_date: p.payment_date,
    payment_date_display: formatDateDisplay(p.payment_date),
    lessons_added: p.lessons_added || 0,
    note: p.note || '',
    created_at: p.created_at,
  };
}

function isDateHoliday(db, targetDate) {
  return db.holidays.find((h) => h.start_date <= targetDate && targetDate <= h.end_date) || null;
}

function isScheduleHoliday(db, scheduleDate, startTime, endTime) {
  for (const h of db.holidays) {
    if (h.start_date <= scheduleDate && scheduleDate <= h.end_date) {
      if (h.is_all_day || (h.start_time === '00:00' && h.end_time === '23:59')) {
        return h;
      }
      if (isTimeOverlap(startTime, endTime, h.start_time, h.end_time)) {
        return h;
      }
    }
  }
  return null;
}

function checkScheduleConflicts(db, { targetDate, startTime, endTime, studentId = null, classId = null, ignoreScheduleId = null }) {
  for (const existing of db.schedules) {
    if (existing.date !== targetDate) continue;
    if (ignoreScheduleId && existing.id === ignoreScheduleId) continue;
    if (existing.status === 'CANCELLED') continue;

    if (isTimeOverlap(startTime, endTime, existing.start_time, existing.end_time)) {
      if (studentId && existing.student_id === studentId) {
        const st = db.students.find((s) => s.id === studentId);
        const sName = st ? st.name : studentId;
        throw new Error(
          `Trùng lịch học: Học sinh '${sName}' đã có buổi học lúc ${existing.start_time} - ${existing.end_time}.`
        );
      }
      if (classId && existing.class_id === classId) {
        const cl = db.classes.find((c) => c.id === classId);
        const cName = cl ? cl.name : classId;
        throw new Error(
          `Trùng lịch lớp: Lớp '${cName}' đã có lịch dạy lúc ${existing.start_time} - ${existing.end_time}.`
        );
      }
    }
  }
}

function deleteScheduleInternal(db, scheduleId) {
  const idx = db.schedules.findIndex((s) => s.id === scheduleId);
  if (idx === -1) return false;
  const sch = db.schedules[idx];

  let origId = sch.original_schedule_id || null;
  if (!origId) {
    const linked = db.schedules.find((s) => s.rescheduled_to_id === scheduleId);
    if (linked) origId = linked.id;
  }

  if (origId) {
    const orig = db.schedules.find((s) => s.id === origId);
    if (orig) {
      orig.status = 'SCHEDULED';
      orig.rescheduled_to_id = null;
      orig.updated_at = nowDateTimeStr();
      db.attendances = db.attendances.filter(
        (a) => !(a.schedule_id === orig.id && a.status === 'RESCHEDULED')
      );
    }
  }

  db.schedules.splice(idx, 1);
  return true;
}

function cleanupOrphanSchedules(db) {
  const validClassIds = new Set(db.classes.map((c) => c.id));
  const validStudentIds = new Set(db.students.map((s) => s.id));
  const before = db.schedules.length;
  db.schedules = db.schedules.filter((s) => {
    if (s.class_id && !validClassIds.has(s.class_id)) return false;
    if (s.student_id && !validStudentIds.has(s.student_id)) return false;
    if (!s.class_id && !s.student_id) return false;
    return true;
  });
  return before !== db.schedules.length;
}

function ensureRecurringClassSchedules(db, horizonWeeks = 12) {
  if (!db.schedules.length) return 0;

  const existingKeys = new Set(
    db.schedules.map((s) => `${s.class_id || ''}|${s.student_id || ''}|${s.date}|${s.start_time}`)
  );

  const patterns = new Map();
  for (const s of db.schedules) {
    if (!s.class_id || s.student_id) continue;
    if (s.status === 'CANCELLED' || s.status === 'RESCHEDULED') continue;
    if (s.original_schedule_id) continue;
    if ((s.lesson_title || '').includes('[Học bù]') || (s.lesson_title || '').includes('[Đổi lịch]')) {
      continue;
    }
    try {
      const sDate = parseIsoDate(s.date);
      const weekday = getWeekdayMon(sDate);
      const key = `${s.class_id}|${s.student_id || ''}|${weekday}|${s.start_time}|${s.end_time}`;
      const existing = patterns.get(key);
      if (!existing || s.date < existing.earliestDateStr) {
        patterns.set(key, {
          earliestDateStr: s.date,
          earliestDateUtc: sDate,
          class_id: s.class_id,
          student_id: s.student_id || null,
          start_time: s.start_time,
          end_time: s.end_time,
          location: s.location,
          online_url: s.online_url,
          color: s.color,
          lesson_title: s.lesson_title,
        });
      }
    } catch {
      continue;
    }
  }

  const todayUtc = parseIsoDate(todayStr());
  const maxFutureUtc = addDaysUtc(todayUtc, horizonWeeks * 7);
  let newCount = 0;

  for (const p of patterns.values()) {
    let currUtc = addDaysUtc(p.earliestDateUtc, 7);
    while (currUtc.getTime() <= maxFutureUtc.getTime()) {
      const currDateStr = formatIsoFromUtc(currUtc);
      const slotKey = `${p.class_id || ''}|${p.student_id || ''}|${currDateStr}|${p.start_time}`;
      if (!existingKeys.has(slotKey)) {
        const ts = nowDateTimeStr();
        db.schedules.push({
          id: generateId(),
          class_id: p.class_id,
          student_id: p.student_id,
          date: currDateStr,
          start_time: p.start_time,
          end_time: p.end_time,
          location: p.location ?? null,
          online_url: p.online_url ?? null,
          color: p.color ?? null,
          lesson_title: p.lesson_title,
          status: 'SCHEDULED',
          original_schedule_id: null,
          rescheduled_to_id: null,
          created_at: ts,
          updated_at: ts,
        });
        existingKeys.add(slotKey);
        newCount += 1;
      }
      currUtc = addDaysUtc(currUtc, 7);
    }
  }

  return newCount;
}

function autoMarkDueAttendances(db) {
  if (!db.schedules.length) return 0;

  const sortedSchedules = [...db.schedules].sort(
    (a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time)
  );

  const existingKeys = new Set(db.attendances.map((a) => `${a.schedule_id}|${a.student_id}`));
  const studentsMap = new Map(db.students.map((s) => [s.id, s]));
  const classesMap = new Map(db.classes.map((c) => [c.id, c]));

  const today = todayStr();
  const hhmm = nowHHMM();
  let createdCount = 0;

  for (const s of sortedSchedules) {
    if (s.status !== 'SCHEDULED' && s.status !== 'COMPLETED') continue;
    if (!isScheduleDue(s.date, s.end_time, today, hhmm)) continue;
    if (isScheduleHoliday(db, s.date, s.start_time, s.end_time)) continue;

    let targetStudentIds = [];
    if (s.student_id) {
      targetStudentIds = [s.student_id];
    } else if (s.class_id && classesMap.has(s.class_id)) {
      targetStudentIds = [...(classesMap.get(s.class_id).student_ids || [])];
    }

    for (const sid of targetStudentIds) {
      const student = studentsMap.get(sid);
      if (!student || student.is_active === false) continue;
      if (student.created_at && s.date < student.created_at.slice(0, 10)) continue;
      const key = `${s.id}|${sid}`;
      if (existingKeys.has(key)) continue;
      if ((Number(student.remaining_lessons) || 0) <= 0) continue;

      student.remaining_lessons = Number(student.remaining_lessons) - 1;
      student.updated_at = nowDateTimeStr();

      db.attendances.push({
        id: generateId(),
        schedule_id: s.id,
        student_id: sid,
        attendance_date: s.date,
        status: 'PRESENT',
        note: 'Tự động điểm danh có mặt',
        created_at: nowDateTimeStr(),
      });
      existingKeys.add(key);
      createdCount += 1;
    }
  }

  return createdCount;
}

function validateRecurringSlotInput(slot) {
  const dayIdx = Number(slot.day_idx);
  if (!Number.isInteger(dayIdx) || dayIdx < 0 || dayIdx > 6) {
    throw new Error('Thứ trong tuần không hợp lệ.');
  }
  const startTime = String(slot.start_time || '').trim();
  const endTime = String(slot.end_time || '').trim();
  if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
  }
  return {
    day_idx: dayIdx,
    start_time: startTime,
    end_time: endTime,
    location: slot.location || null,
  };
}

function validateStudentRecurringSlots(db, slots, excludeStudentId = null) {
  const normalized = slots.map(validateRecurringSlotInput);
  const chosen = [];
  normalized.forEach((slot, idx) => {
    chosen.forEach(([pDay, pSt, pEt], prevIdx) => {
      if (pDay === slot.day_idx && isTimeOverlap(slot.start_time, slot.end_time, pSt, pEt)) {
        throw new Error(
          `Trùng giờ giữa Buổi ${prevIdx + 1} và Buổi ${idx + 1} trong tuần (${slot.start_time}-${slot.end_time}).`
        );
      }
    });
    chosen.push([slot.day_idx, slot.start_time, slot.end_time]);
  });

  for (const slot of normalized) {
    for (const s of db.schedules) {
      if (s.status === 'CANCELLED') continue;
      if (excludeStudentId && s.student_id === excludeStudentId) continue;
      try {
        if (
          getWeekdayMon(parseIsoDate(s.date)) === slot.day_idx &&
          isTimeOverlap(slot.start_time, slot.end_time, s.start_time, s.end_time)
        ) {
          const title = s.lesson_title || 'Ca học khác';
          throw new Error(`Trùng giờ với '${title}' (${s.start_time}-${s.end_time}).`);
        }
      } catch (err) {
        if (err.message.startsWith('Trùng giờ')) throw err;
      }
    }
  }
  return normalized;
}

function getOrCreatePersonalClass(db, studentName, classType) {
  const autoName =
    classType === 'ONE_ON_ONE' ? `1 Kèm 1 - ${studentName}` : `Online - ${studentName}`;
  const reusable = db.classes.find(
    (c) => c.class_type === classType && c.name === autoName && (c.student_ids || []).length === 0
  );
  if (reusable) return reusable.id;

  const ts = nowDateTimeStr();
  const newCls = {
    id: generateId(),
    name: autoName,
    class_type: classType,
    max_students: 1,
    student_ids: [],
    created_at: ts,
    updated_at: ts,
  };
  db.classes.push(newCls);
  return newCls.id;
}

function syncStudentClassRosters(db, studentId, targetOfflineIds = null, removeFromAll = false) {
  for (const cl of db.classes) {
    if (!Array.isArray(cl.student_ids)) cl.student_ids = [];
    if (removeFromAll) {
      if (cl.student_ids.includes(studentId)) {
        cl.student_ids = cl.student_ids.filter((id) => id !== studentId);
        cl.updated_at = nowDateTimeStr();
      }
      continue;
    }
    if (cl.class_type !== 'OFFLINE') continue;
    const targetSet = targetOfflineIds || new Set();
    if (targetSet.has(cl.id) && !cl.student_ids.includes(studentId)) {
      cl.student_ids.push(studentId);
      cl.updated_at = nowDateTimeStr();
    } else if (!targetSet.has(cl.id) && cl.student_ids.includes(studentId)) {
      cl.student_ids = cl.student_ids.filter((id) => id !== studentId);
      cl.updated_at = nowDateTimeStr();
    }
  }
}

function createClassRecurringSchedules(db, classId, slots, numWeeks = 8) {
  const cl = db.classes.find((c) => c.id === classId);
  if (!cl) return 0;
  const today = todayStr();
  const todayUtc = parseIsoDate(today);
  let count = 0;

  for (let w = 0; w < numWeeks; w++) {
    const weekDays = getWeekDays(formatIsoFromUtc(addDaysUtc(todayUtc, w * 7)));
    for (const rawSlot of slots) {
      const slot = validateRecurringSlotInput(rawSlot);
      const slotDateStr = formatIsoFromUtc(weekDays[slot.day_idx]);
      if (slotDateStr >= today) {
        try {
          checkScheduleConflicts(db, {
            targetDate: slotDateStr,
            startTime: slot.start_time,
            endTime: slot.end_time,
            classId,
          });
          const ts = nowDateTimeStr();
          db.schedules.push({
            id: generateId(),
            class_id: classId,
            student_id: null,
            date: slotDateStr,
            start_time: slot.start_time,
            end_time: slot.end_time,
            location: slot.location || 'Phòng học 1',
            online_url: null,
            color: COLOR_MAP[cl.class_type] || '#0284C7',
            lesson_title: cl.name,
            status: 'SCHEDULED',
            original_schedule_id: null,
            rescheduled_to_id: null,
            created_at: ts,
            updated_at: ts,
          });
          count += 1;
        } catch {
          // Match backend ScheduleService: skip conflicting recurring slot
        }
      }
    }
  }
  return count;
}

function createStudentRecurringSchedules(db, studentId, slots, classType, numWeeks = 8, classId = null) {
  const st = db.students.find((s) => s.id === studentId);
  if (!st) return 0;
  const todayUtc = parseIsoDate(todayStr());
  let count = 0;

  for (let w = 0; w < numWeeks; w++) {
    const weekDays = getWeekDays(formatIsoFromUtc(addDaysUtc(todayUtc, w * 7)));
    for (const rawSlot of slots) {
      const slot = validateRecurringSlotInput(rawSlot);
      const slotDateStr = formatIsoFromUtc(weekDays[slot.day_idx]);
      const loc =
        slot.location || (classType === 'ONE_ON_ONE' ? 'Phòng Grand Piano 1' : 'Phòng học 1');
      try {
        checkScheduleConflicts(db, {
          targetDate: slotDateStr,
          startTime: slot.start_time,
          endTime: slot.end_time,
          studentId,
          classId,
        });
        const ts = nowDateTimeStr();
        db.schedules.push({
          id: generateId(),
          class_id: classId,
          student_id: studentId,
          date: slotDateStr,
          start_time: slot.start_time,
          end_time: slot.end_time,
          location: loc,
          online_url: classType === 'ONLINE' ? 'https://meet.google.com/dao-piano' : null,
          color: COLOR_MAP[classType] || '#10B981',
          lesson_title: `${CLASS_TYPE_DISPLAY[classType] || classType} - ${st.name}`,
          status: 'SCHEDULED',
          original_schedule_id: null,
          rescheduled_to_id: null,
          created_at: ts,
          updated_at: ts,
        });
        count += 1;
      } catch {
        // Match backend ScheduleService
      }
    }
  }
  return count;
}

function markSingleAttendanceCore(db, { scheduleId, studentId, attendanceDate, status, note = '' }) {
  const student = db.students.find((s) => s.id === studentId);
  if (!student) {
    throw new Error(`Không tìm thấy học sinh ID '${studentId}'.`);
  }

  const existing = db.attendances.find(
    (a) => a.schedule_id === scheduleId && a.student_id === studentId
  );
  const oldStatus = existing ? existing.status : null;
  const newStatus = status;

  let delta = 0;
  if (oldStatus !== 'PRESENT' && newStatus === 'PRESENT') delta = -1;
  else if (oldStatus === 'PRESENT' && newStatus !== 'PRESENT') delta = 1;

  const currentRemaining = Number(student.remaining_lessons) || 0;
  if (delta < 0 && currentRemaining + delta < 0) {
    throw new Error(
      `Học sinh '${student.name}' không còn buổi học khả dụng (số buổi hiện tại: ${currentRemaining}). Vui lòng nạp thêm học phí.`
    );
  }

  if (delta !== 0) {
    student.remaining_lessons = currentRemaining + delta;
    student.updated_at = nowDateTimeStr();
  }

  let persisted;
  if (existing) {
    existing.status = newStatus;
    existing.note = note;
    persisted = existing;
  } else {
    persisted = {
      id: generateId(),
      schedule_id: scheduleId,
      student_id: studentId,
      attendance_date: attendanceDate,
      status: newStatus,
      note,
      created_at: nowDateTimeStr(),
    };
    db.attendances.push(persisted);
  }
  return persisted;
}

function createBackupSnapshot(db, reason = 'manual') {
  const now = new Date();
  const ts = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes()
  ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
  const safeReason = String(reason || 'manual').trim() || 'manual';
  const folderName = `${ts}_${safeReason}`;
  const snapshot = {
    students: clone(db.students),
    classes: clone(db.classes),
    schedules: clone(db.schedules),
    attendances: clone(db.attendances),
    payments: clone(db.payments),
    holidays: clone(db.holidays),
    settings: clone(db.settings),
  };

  db.backups.unshift({
    folder_name: folderName,
    path: `localStorage://${folderName}`,
    created_at: now.toISOString(),
    reason: safeReason,
    files_count: 7,
    snapshot,
  });

  if (db.backups.length > 15) {
    db.backups = db.backups.slice(0, 15);
  }
  return folderName;
}

function listBackupSummaries(db) {
  return (db.backups || []).map((b) => ({
    folder_name: b.folder_name,
    path: b.path || 'localStorage',
    created_at: b.created_at,
    reason: b.reason || 'manual',
    files_count: b.files_count || 7,
  }));
}

// =========================================
// Public Local Engine API
// =========================================

export const localEngine = {
  async getHealth() {
    return { status: 'ok', mode: 'local' };
  },

  async getSummary() {
    const db = loadDb();
    if (autoMarkDueAttendances(db) > 0) saveDb(db);

    const today = todayStr();
    const activeStudents = db.students.filter((s) => s.is_active !== false);
    const totalStudents = activeStudents.length;
    const totalClasses = db.classes.length;
    const todayLessonsCount = db.schedules.filter((s) => s.date === today).length;

    const lowLessonsCount = activeStudents.filter(
      (s) => s.remaining_lessons > 0 && s.remaining_lessons <= 2
    ).length;
    const zeroLessonsCount = activeStudents.filter((s) => s.remaining_lessons === 0).length;
    const paidStudentsCount = activeStudents.filter((s) => s.remaining_lessons > 1).length;
    const unpaidStudentsCount = activeStudents.filter((s) => s.remaining_lessons <= 1).length;

    const currentMonth = today.slice(0, 7);
    const totalRevenue = db.payments
      .filter((p) => String(p.payment_date || '').startsWith(currentMonth))
      .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

    return {
      total_students: totalStudents,
      total_classes: totalClasses,
      today_lessons_count: todayLessonsCount,
      low_lessons_count: lowLessonsCount,
      zero_lessons_count: zeroLessonsCount,
      attention_needed_count: lowLessonsCount + zeroLessonsCount,
      paid_students_count: paidStudentsCount,
      unpaid_students_count: unpaidStudentsCount,
      total_revenue: totalRevenue,
      total_revenue_display: formatCurrencyVnd(totalRevenue),
      current_month_display: `Tháng ${today.slice(5, 7)}/${today.slice(0, 4)}`,
    };
  },

  async getReminders() {
    const db = loadDb();
    if (autoMarkDueAttendances(db) > 0) saveDb(db);

    const reminders = [];
    const today = todayStr();
    const activeStudents = db.students.filter((s) => s.is_active !== false);

    for (const s of activeStudents) {
      if (s.remaining_lessons === 0) {
        const phoneInfo = s.phone ? ` (${s.phone})` : '';
        reminders.push({
          id: `rem-zero-${s.id}`,
          type: 'NO_LESSONS',
          title: `${s.name} đã hết buổi`,
          message: `Học sinh ${s.name}${phoneInfo} còn 0 buổi học. Cần nhắc đóng học phí.`,
          severity: 'CRITICAL',
          reference_id: s.id,
        });
      } else if (s.remaining_lessons <= 2) {
        reminders.push({
          id: `rem-low-${s.id}`,
          type: 'LOW_LESSONS',
          title: `${s.name} còn ${s.remaining_lessons} buổi`,
          message: `Học sinh ${s.name} sắp hết số buổi học (${s.remaining_lessons} buổi còn lại).`,
          severity: 'WARNING',
          reference_id: s.id,
        });
      }
    }

    const scheduledToday = db.schedules.filter(
      (sch) => sch.date === today && sch.status === 'SCHEDULED'
    ).length;
    if (scheduledToday > 0) {
      reminders.push({
        id: 'rem-today',
        type: 'TODAY_SCHEDULE',
        title: `Lịch hôm nay: ${scheduledToday} ca học`,
        message: `Hôm nay (${formatDateDisplay(today)}) có ${scheduledToday} ca học cần giảng dạy.`,
        severity: 'INFO',
        reference_id: null,
      });
    }

    const order = { CRITICAL: 0, WARNING: 1, INFO: 2 };
    reminders.sort((a, b) => (order[a.severity] ?? 99) - (order[b.severity] ?? 99));
    return reminders;
  },

  // =========================================
  // Students
  // =========================================

  async getStudents(params = {}) {
    const db = loadDb();
    if (autoMarkDueAttendances(db) > 0) saveDb(db);

    const activeOnly = params.active_only === undefined ? true : Boolean(params.active_only);
    let list = activeOnly ? db.students.filter((s) => s.is_active !== false) : [...db.students];

    if (params.class_type) {
      list = list.filter((s) => s.class_type === params.class_type);
    }
    if (params.class_id) {
      list = list.filter((s) => s.class_id === params.class_id);
    }
    if (params.search_query) {
      const q = String(params.search_query).trim().toLowerCase();
      list = list.filter(
        (s) => s.name.toLowerCase().includes(q) || (s.phone || '').toLowerCase().includes(q)
      );
    }

    return list.map((s) => studentToDto(s, db.classes));
  },

  async getStudent(id) {
    const db = loadDb();
    if (autoMarkDueAttendances(db) > 0) saveDb(db);

    const st = db.students.find((s) => s.id === id);
    if (!st) throw new Error(`Không tìm thấy học sinh với ID '${id}'.`);
    return studentToDto(st, db.classes);
  },

  async createStudent(data) {
    const db = loadDb();
    const name = String(data?.name || '').trim();
    if (!name) throw new Error('Tên học sinh không được để trống.');

    const phone = cleanOptionalPhone(data?.phone);
    const tuitionFee = cleanOptionalTuitionFee(data?.tuition_fee);
    const remainingLessons = Math.max(0, Math.round(Number(data?.remaining_lessons) || 0));
    const classType = data?.class_type || 'ONE_ON_ONE';
    const offlineIds = [...new Set((data?.offline_class_ids || []).filter(Boolean))];
    const recurringSlots = Array.isArray(data?.recurring_slots) ? data.recurring_slots : [];

    if ((classType === 'ONE_ON_ONE' || classType === 'ONLINE') && recurringSlots.length > 0) {
      validateStudentRecurringSlots(db, recurringSlots);
    }

    if (classType === 'OFFLINE' && offlineIds.length > 0) {
      for (const cid of offlineIds) {
        const cl = db.classes.find((c) => c.id === cid);
        if (!cl) throw new Error(`Lớp học ID '${cid}' không tồn tại.`);
        if ((cl.student_ids || []).length >= cl.max_students) {
          throw new Error(`Lớp '${cl.name}' đã đầy sĩ số (${cl.max_students}/${cl.max_students}).`);
        }
      }
    }

    let classId = data?.class_id || null;
    if (classType === 'OFFLINE' && offlineIds.length > 0) {
      classId = offlineIds[0];
    } else if ((classType === 'ONE_ON_ONE' || classType === 'ONLINE') && !classId) {
      classId = getOrCreatePersonalClass(db, name, classType);
    }

    if (classId) {
      const targetClass = db.classes.find((c) => c.id === classId);
      if (!targetClass) throw new Error(`Lớp học ID '${classId}' không tồn tại.`);
      if ((targetClass.student_ids || []).length >= targetClass.max_students) {
        throw new Error(
          `Lớp '${targetClass.name}' đã đầy sĩ số (${targetClass.max_students}/${targetClass.max_students}).`
        );
      }
    }

    const ts = nowDateTimeStr();
    const newStudent = {
      id: generateId(),
      name,
      phone,
      date_of_birth: data?.date_of_birth || '',
      class_type: classType,
      class_id: classId,
      remaining_lessons: remainingLessons,
      tuition_fee: tuitionFee,
      is_active: true,
      created_at: ts,
      updated_at: ts,
    };
    db.students.push(newStudent);

    if (classId) {
      const targetClass = db.classes.find((c) => c.id === classId);
      if (targetClass && !targetClass.student_ids.includes(newStudent.id)) {
        targetClass.student_ids.push(newStudent.id);
        targetClass.updated_at = ts;
      }
    }

    if (classType === 'OFFLINE' && offlineIds.length > 0) {
      for (const cid of offlineIds) {
        const cl = db.classes.find((c) => c.id === cid);
        if (cl && !cl.student_ids.includes(newStudent.id)) {
          cl.student_ids.push(newStudent.id);
          cl.updated_at = ts;
        }
      }
    }

    if ((classType === 'ONE_ON_ONE' || classType === 'ONLINE') && recurringSlots.length > 0) {
      createStudentRecurringSchedules(db, newStudent.id, recurringSlots, classType, 8, classId);
    }

    saveDb(db);
    return studentToDto(newStudent, db.classes);
  },

  async updateStudent(id, data) {
    const db = loadDb();
    const existing = db.students.find((s) => s.id === id);
    if (!existing) throw new Error(`Không tìm thấy học sinh ID '${id}'.`);

    const name = String(data?.name || '').trim();
    if (!name) throw new Error('Tên học sinh không được để trống.');

    const phone = cleanOptionalPhone(data?.phone);
    const tuitionFee = cleanOptionalTuitionFee(data?.tuition_fee);
    const remainingLessons = Math.max(0, Math.round(Number(data?.remaining_lessons) || 0));
    const classType = data?.class_type || existing.class_type;
    const offlineIds =
      Array.isArray(data?.offline_class_ids)
        ? [...new Set(data.offline_class_ids.filter(Boolean))]
        : null;
    const updateSchedule = Boolean(data?.update_schedule);
    const recurringSlots = Array.isArray(data?.recurring_slots) ? data.recurring_slots : null;

    if (updateSchedule && (classType === 'ONE_ON_ONE' || classType === 'ONLINE') && recurringSlots?.length) {
      validateStudentRecurringSlots(db, recurringSlots, id);
    }

    if (classType === 'OFFLINE' && offlineIds !== null) {
      for (const cid of offlineIds) {
        const cl = db.classes.find((c) => c.id === cid);
        if (!cl) throw new Error(`Lớp học ID '${cid}' không tồn tại.`);
        if (!cl.student_ids.includes(id) && cl.student_ids.length >= cl.max_students) {
          throw new Error(`Lớp '${cl.name}' đã đầy sĩ số (${cl.max_students}/${cl.max_students}).`);
        }
      }
    }

    let finalClassId;
    if (classType === 'OFFLINE' && offlineIds !== null) {
      finalClassId = offlineIds.length > 0 ? offlineIds[0] : data?.class_id || null;
    } else if (
      (classType === 'ONE_ON_ONE' || classType === 'ONLINE') &&
      existing.class_type !== classType
    ) {
      const providedCls = data?.class_id ? db.classes.find((c) => c.id === data.class_id) : null;
      finalClassId =
        providedCls && providedCls.class_type === classType
          ? providedCls.id
          : getOrCreatePersonalClass(db, name, classType);
    } else if (data?.class_id !== undefined) {
      finalClassId = data.class_id;
    } else {
      finalClassId = existing.class_id;
    }

    const oldClassId = existing.class_id;
    if (oldClassId !== finalClassId) {
      if (finalClassId) {
        const newCls = db.classes.find((c) => c.id === finalClassId);
        if (!newCls) throw new Error(`Lớp học ID '${finalClassId}' không tồn tại.`);
        if (!newCls.student_ids.includes(id) && newCls.student_ids.length >= newCls.max_students) {
          throw new Error(
            `Lớp '${newCls.name}' đã đầy sĩ số (${newCls.max_students}/${newCls.max_students}).`
          );
        }
        if (!newCls.student_ids.includes(id)) {
          newCls.student_ids.push(id);
          newCls.updated_at = nowDateTimeStr();
        }
      }
      if (oldClassId) {
        const oldCls = db.classes.find((c) => c.id === oldClassId);
        if (oldCls) {
          oldCls.student_ids = oldCls.student_ids.filter((sid) => sid !== id);
          oldCls.updated_at = nowDateTimeStr();
        }
      }
    }

    existing.name = name;
    existing.phone = phone;
    existing.date_of_birth =
      data?.date_of_birth !== undefined && data?.date_of_birth !== null
        ? data.date_of_birth
        : existing.date_of_birth || '';
    existing.class_type = classType;
    existing.class_id = finalClassId;
    existing.remaining_lessons = remainingLessons;
    existing.tuition_fee = tuitionFee;
    existing.is_active = data?.is_active === undefined ? existing.is_active !== false : Boolean(data.is_active);
    existing.updated_at = nowDateTimeStr();

    if (classType === 'OFFLINE' && offlineIds !== null) {
      syncStudentClassRosters(db, id, new Set(offlineIds), false);
    } else if (classType !== 'OFFLINE') {
      syncStudentClassRosters(db, id, new Set(), false);
    }

    if (updateSchedule && (classType === 'ONE_ON_ONE' || classType === 'ONLINE') && recurringSlots !== null) {
      const today = todayStr();
      const toDeleteIds = db.schedules
        .filter((s) => s.student_id === id && s.date >= today && s.status === 'SCHEDULED')
        .map((s) => s.id);
      for (const sid of toDeleteIds) {
        deleteScheduleInternal(db, sid);
      }
      if (recurringSlots.length > 0) {
        createStudentRecurringSchedules(db, id, recurringSlots, classType, 8, existing.class_id);
      }
    }

    saveDb(db);
    return studentToDto(existing, db.classes);
  },

  async deleteStudent(id) {
    const db = loadDb();
    const idx = db.students.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error(`Không tìm thấy học sinh ID '${id}'.`);

    syncStudentClassRosters(db, id, null, true);
    const studentSchIds = db.schedules.filter((s) => s.student_id === id).map((s) => s.id);
    for (const sid of studentSchIds) {
      deleteScheduleInternal(db, sid);
    }
    db.students.splice(idx, 1);

    saveDb(db);
    return { status: 'ok', deleted_id: id };
  },

  async adjustStudentLessons(id, data) {
    const db = loadDb();
    const st = db.students.find((s) => s.id === id);
    if (!st) throw new Error(`Không tìm thấy học sinh ID '${id}'.`);

    const val = Math.round(Number(data?.value) || 0);
    const isDelta = Boolean(data?.is_delta);
    const current = Number(st.remaining_lessons) || 0;
    st.remaining_lessons = isDelta ? Math.max(0, current + val) : Math.max(0, val);

    if (data?.tuition_fee !== undefined && data?.tuition_fee !== null) {
      st.tuition_fee = Math.max(0, Math.round(Number(data.tuition_fee) || 0));
    }
    st.updated_at = nowDateTimeStr();

    saveDb(db);
    return studentToDto(st, db.classes);
  },

  // =========================================
  // Classes
  // =========================================

  async getClasses(params = {}) {
    const db = loadDb();
    let list = [...db.classes];
    if (params.class_type) {
      list = list.filter((c) => c.class_type === params.class_type);
    }
    const namesMap = new Map(db.students.map((s) => [s.id, s.name]));
    return list.map((c) => classToDto(db, c, namesMap));
  },

  async getClass(id) {
    const db = loadDb();
    const cl = db.classes.find((c) => c.id === id);
    if (!cl) throw new Error(`Không tìm thấy lớp học ID '${id}'.`);
    return classToDto(db, cl);
  },

  async getClassUpcomingSessions(id, refDate = null) {
    const db = loadDb();
    const cl = db.classes.find((c) => c.id === id);
    if (!cl) throw new Error(`Không tìm thấy lớp học ID '${id}'.`);

    const refDateStr = refDate ? normalizeIsoDate(refDate) : todayStr();
    const refUtc = parseIsoDate(refDateStr);
    const allSchs = db.schedules.filter((s) => s.class_id === id && s.status !== 'CANCELLED');

    const sessions = allSchs.map((s) => ({
      date: s.date,
      start_time: s.start_time,
      end_time: s.end_time,
      location: s.location || 'Phòng học 1',
      is_persisted: true,
    }));

    const patternMap = new Map();
    for (const s of allSchs) {
      const wDay = getWeekdayMon(parseIsoDate(s.date));
      const loc = s.location || 'Phòng học 1';
      const pKey = `${wDay}|${s.start_time}|${s.end_time}|${loc}`;
      if (!patternMap.has(pKey)) {
        patternMap.set(pKey, { wDay, st: s.start_time, et: s.end_time, loc });
      }
    }
    if (patternMap.size === 0) {
      patternMap.set('default', { wDay: 3, st: '18:00', et: '19:30', loc: 'Phòng học 1' });
    }

    const refWDay = getWeekdayMon(refUtc);
    for (const { wDay, st, et, loc } of patternMap.values()) {
      for (let weekIdx = 0; weekIdx < 9; weekIdx++) {
        const diff = ((wDay - refWDay + 7) % 7) + weekIdx * 7;
        const projUtc = addDaysUtc(refUtc, diff);
        sessions.push({
          date: formatIsoFromUtc(projUtc),
          start_time: st,
          end_time: et,
          location: loc,
          is_persisted: false,
        });
      }
    }

    sessions.sort((a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time));
    const seen = new Set();
    const deduped = [];
    for (const s of sessions) {
      const k = `${s.date}|${s.start_time}`;
      if (!seen.has(k)) {
        seen.add(k);
        const sd = parseIsoDate(s.date);
        deduped.push({
          ...s,
          day_name: WEEKDAY_VN[getWeekdayMon(sd)],
          date_display: formatDateDisplay(s.date),
        });
      }
    }

    const today = todayStr();
    const upcoming = deduped.filter((s) => s.date >= refDateStr || s.date >= today);
    return upcoming.length > 0 ? upcoming : deduped;
  },

  async createClass(data) {
    const db = loadDb();
    const name = String(data?.name || '').trim();
    if (!name) throw new Error('Tên lớp không được để trống.');

    const classType = data?.class_type || 'OFFLINE';
    const maxStudents =
      classType === 'ONE_ON_ONE' ? 1 : Math.max(1, Math.round(Number(data?.max_students) || 1));

    const ts = nowDateTimeStr();
    const newCls = {
      id: generateId(),
      name,
      class_type: classType,
      max_students: maxStudents,
      student_ids: [],
      created_at: ts,
      updated_at: ts,
    };
    db.classes.push(newCls);

    if (Array.isArray(data?.recurring_slots) && data.recurring_slots.length > 0) {
      createClassRecurringSchedules(db, newCls.id, data.recurring_slots, 8);
    }

    saveDb(db);
    return classToDto(db, newCls);
  },

  async updateClass(id, data) {
    const db = loadDb();
    const existing = db.classes.find((c) => c.id === id);
    if (!existing) throw new Error(`Không tìm thấy lớp học ID '${id}'.`);

    const name =
      data?.name !== undefined && data?.name !== null ? String(data.name).trim() : existing.name;
    if (!name) throw new Error('Tên lớp không được để trống.');

    const classType = data?.class_type || existing.class_type;
    if (existing.class_type === 'OFFLINE') {
      if (name !== existing.name) {
        throw new Error('Lớp Offline chỉ cho phép sửa sĩ số tối đa, không thể đổi tên lớp.');
      }
      if (classType !== existing.class_type) {
        throw new Error('Không thể thay đổi loại lớp của lớp Offline.');
      }
    }

    const newMax =
      existing.class_type === 'ONE_ON_ONE'
        ? 1
        : Math.max(1, Math.round(Number(data?.max_students) || 1));

    const enrolledCount = (existing.student_ids || []).length;
    if (newMax < enrolledCount) {
      throw new Error(
        `Sĩ số tối đa (${newMax}) không được nhỏ hơn số học sinh hiện có (${enrolledCount}).`
      );
    }

    existing.name = name;
    existing.max_students = newMax;
    existing.updated_at = nowDateTimeStr();

    if (data?.recurring_slots !== undefined && data?.recurring_slots !== null) {
      const today = todayStr();
      const toDeleteIds = db.schedules
        .filter((s) => s.class_id === id && s.date >= today && s.status === 'SCHEDULED')
        .map((s) => s.id);
      for (const sid of toDeleteIds) {
        deleteScheduleInternal(db, sid);
      }
      if (data.recurring_slots.length > 0) {
        createClassRecurringSchedules(db, id, data.recurring_slots, 8);
      }
    }

    saveDb(db);
    return classToDto(db, existing);
  },

  async deleteClass(id) {
    const db = loadDb();
    const idx = db.classes.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error(`Không tìm thấy lớp học ID '${id}'.`);

    for (const s of db.students) {
      if (s.class_id === id) {
        s.class_id = null;
        s.updated_at = nowDateTimeStr();
      }
    }
    const clsSchIds = db.schedules.filter((s) => s.class_id === id).map((s) => s.id);
    for (const sid of clsSchIds) {
      deleteScheduleInternal(db, sid);
    }
    db.classes.splice(idx, 1);

    saveDb(db);
    return { status: 'ok', deleted_id: id };
  },

  // =========================================
  // Schedules
  // =========================================

  async getWeekSchedules(targetDate = null) {
    const db = loadDb();
    const dateStr = targetDate ? normalizeIsoDate(targetDate) : todayStr();
    const [startUtc, endUtc] = getWeekBounds(dateStr);
    const weekDays = getWeekDays(dateStr);

    let mutated = cleanupOrphanSchedules(db);
    const todayUtc = parseIsoDate(todayStr());
    const diffWeeks = Math.floor((endUtc.getTime() - todayUtc.getTime()) / (7 * 86400000));
    const weeksAhead = Math.max(12, diffWeeks + 2);
    if (ensureRecurringClassSchedules(db, weeksAhead) > 0) mutated = true;
    if (autoMarkDueAttendances(db) > 0) mutated = true;
    if (mutated) saveDb(db);

    const startIso = formatIsoFromUtc(startUtc);
    const endIso = formatIsoFromUtc(endUtc);
    const today = todayStr();
    const hhmm = nowHHMM();

    const validClassIds = new Set(db.classes.map((c) => c.id));
    const validStudentIds = new Set(db.students.filter((s) => s.is_active !== false).map((s) => s.id));
    const classMap = new Map(db.classes.map((c) => [c.id, c]));

    const attBySch = new Map();
    for (const a of db.attendances) {
      const dto = attendanceToDto(db, a);
      if (!attBySch.has(a.schedule_id)) attBySch.set(a.schedule_id, []);
      attBySch.get(a.schedule_id).push(dto);
    }

    const schedulesByDate = new Map();
    for (const s of db.schedules) {
      if (s.date < startIso || s.date > endIso) continue;
      if (s.class_id && !validClassIds.has(s.class_id)) continue;
      if (s.student_id && !validStudentIds.has(s.student_id)) continue;
      if (!s.class_id && !s.student_id) continue;
      if (s.status === 'CANCELLED' || s.status === 'RESCHEDULED') continue;
      if (!schedulesByDate.has(s.date)) schedulesByDate.set(s.date, []);
      schedulesByDate.get(s.date).push(s);
    }

    const daysPayload = weekDays.map((dayUtc) => {
      const dIso = formatIsoFromUtc(dayUtc);
      const wIdx = getWeekdayMon(dayUtc);
      const holiday = isDateHoliday(db, dIso);
      const dayEvents = (schedulesByDate.get(dIso) || []).sort((a, b) =>
        a.start_time.localeCompare(b.start_time)
      );

      const enrichedEvents = dayEvents.map((ev) => {
        const evDto = scheduleToDto(db, ev);
        evDto.attendances = attBySch.get(ev.id) || [];
        if (ev.class_id && classMap.has(ev.class_id)) {
          evDto.class_student_count = (classMap.get(ev.class_id).student_ids || []).length;
        } else if (ev.student_id) {
          evDto.class_student_count = 1;
        } else {
          evDto.class_student_count = 0;
        }
        evDto.is_due = isScheduleDue(ev.date, ev.end_time, today, hhmm);
        return evDto;
      });

      return {
        date: dIso,
        day_name: WEEKDAY_EN[wIdx],
        day_label: formatDayLabel(dayUtc),
        weekday_vn: WEEKDAY_VN[wIdx],
        is_today: dIso === today,
        holiday: holiday ? clone(holiday) : null,
        events: enrichedEvents,
      };
    });

    return {
      week_start: startIso,
      week_end: endIso,
      week_range_display: `${formatDateDisplay(startIso)} - ${formatDateDisplay(endIso)}`,
      days: daysPayload,
    };
  },

  async getBusySlots(params = {}) {
    const db = loadDb();
    const byWeekday = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
    const seenPerDay = { 0: new Set(), 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set(), 5: new Set(), 6: new Set() };

    for (const s of db.schedules) {
      if (s.status === 'CANCELLED') continue;
      if (params.exclude_student_id && s.student_id === params.exclude_student_id) continue;
      if (params.exclude_schedule_id && s.id === params.exclude_schedule_id) continue;
      try {
        const wKey = String(getWeekdayMon(parseIsoDate(s.date)));
        const slotKey = `${s.start_time}|${s.end_time}`;
        if (!seenPerDay[wKey].has(slotKey)) {
          seenPerDay[wKey].add(slotKey);
          byWeekday[wKey].push({
            start_time: s.start_time,
            end_time: s.end_time,
            lesson_title: s.lesson_title,
          });
        }
      } catch {
        continue;
      }
    }

    for (const wKey of Object.keys(byWeekday)) {
      byWeekday[wKey].sort((a, b) => a.start_time.localeCompare(b.start_time));
    }
    return { by_weekday: byWeekday };
  },

  async getStudentSlots(studentId) {
    const db = loadDb();
    const st = db.students.find((s) => s.id === studentId);
    if (!st) throw new Error(`Không tìm thấy học sinh với ID '${studentId}'.`);

    const seen = new Set();
    const slots = [];
    for (const s of db.schedules) {
      if (s.student_id !== studentId || s.status === 'CANCELLED') continue;
      try {
        const wIdx = getWeekdayMon(parseIsoDate(s.date));
        const key = `${wIdx}|${s.start_time}|${s.end_time}`;
        if (!seen.has(key)) {
          seen.add(key);
          slots.push({
            day_idx: wIdx,
            day_name: WEEKDAY_VN[wIdx],
            start_time: s.start_time,
            end_time: s.end_time,
            location: s.location || 'Phòng học 1',
          });
        }
      } catch {
        continue;
      }
    }
    slots.sort((a, b) => a.day_idx - b.day_idx || a.start_time.localeCompare(b.start_time));
    return { student_id: studentId, slots };
  },

  async createSchedule(data) {
    const db = loadDb();
    const lessonTitle = String(data?.lesson_title ?? 'Học đàn Piano').trim();
    if (!lessonTitle) throw new Error('Tiêu đề buổi học không được để trống.');

    const dateStr = normalizeIsoDate(data?.date);
    const startTime = String(data?.start_time || '').trim();
    const endTime = String(data?.end_time || '').trim();
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
    }

    const classId = data?.class_id || null;
    const studentId = data?.student_id || null;
    if (!classId && !studentId) {
      throw new Error('Vui lòng chọn ít nhất một Lớp học hoặc Học sinh.');
    }

    checkScheduleConflicts(db, {
      targetDate: dateStr,
      startTime,
      endTime,
      studentId,
      classId,
    });

    const ts = nowDateTimeStr();
    const newSch = {
      id: generateId(),
      class_id: classId,
      student_id: studentId,
      date: dateStr,
      start_time: startTime,
      end_time: endTime,
      location: data?.location !== undefined ? data.location : 'Phòng học 1',
      online_url: data?.online_url || null,
      lesson_title: lessonTitle,
      color: data?.color || null,
      status: 'SCHEDULED',
      original_schedule_id: null,
      rescheduled_to_id: null,
      created_at: ts,
      updated_at: ts,
    };
    db.schedules.push(newSch);
    saveDb(db);
    return scheduleToDto(db, newSch);
  },

  async updateSchedule(id, data) {
    const db = loadDb();
    const existing = db.schedules.find((s) => s.id === id);
    if (!existing) throw new Error(`Không tìm thấy buổi lịch ID '${id}'.`);

    const lessonTitle = String(data?.lesson_title ?? 'Học đàn Piano').trim();
    if (!lessonTitle) throw new Error('Tiêu đề buổi học không được để trống.');

    const dateStr = normalizeIsoDate(data?.date);
    const startTime = String(data?.start_time || '').trim();
    const endTime = String(data?.end_time || '').trim();
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
    }

    const classId = data?.class_id || null;
    const studentId = data?.student_id || null;
    if (!classId && !studentId) {
      throw new Error('Vui lòng chọn ít nhất một Lớp học hoặc Học sinh.');
    }

    checkScheduleConflicts(db, {
      targetDate: dateStr,
      startTime,
      endTime,
      studentId,
      classId,
      ignoreScheduleId: id,
    });

    existing.class_id = classId;
    existing.student_id = studentId;
    existing.date = dateStr;
    existing.start_time = startTime;
    existing.end_time = endTime;
    existing.location = data?.location ?? null;
    existing.online_url = data?.online_url || null;
    existing.lesson_title = lessonTitle;
    existing.status = data?.status || existing.status || 'SCHEDULED';
    existing.color = data?.color || null;
    existing.updated_at = nowDateTimeStr();

    saveDb(db);
    return scheduleToDto(db, existing);
  },

  async deleteSchedule(id) {
    const db = loadDb();
    const deleted = deleteScheduleInternal(db, id);
    if (!deleted) throw new Error(`Không tìm thấy buổi lịch ID '${id}'.`);
    saveDb(db);
    return { status: 'ok', deleted_id: id };
  },

  // =========================================
  // Attendance
  // =========================================

  async getScheduleAttendance(scheduleId) {
    const db = loadDb();
    if (autoMarkDueAttendances(db) > 0) saveDb(db);

    const sch = db.schedules.find((s) => s.id === scheduleId);
    if (!sch) throw new Error(`Không tìm thấy buổi lịch ID '${scheduleId}'.`);

    const schData = scheduleToDto(db, sch);
    schData.is_due = isScheduleDue(sch.date, sch.end_time);

    const students = [];
    if (sch.class_id) {
      const cls = db.classes.find((c) => c.id === sch.class_id);
      if (cls) {
        for (const sid of cls.student_ids || []) {
          const st = db.students.find((s) => s.id === sid);
          if (st) students.push(studentToDto(st, db.classes));
        }
      }
    }
    if (students.length === 0 && sch.student_id) {
      const st = db.students.find((s) => s.id === sch.student_id);
      if (st) students.push(studentToDto(st, db.classes));
    }

    const records = db.attendances
      .filter((a) => a.schedule_id === scheduleId)
      .map((a) => attendanceToDto(db, a));
    const recordsByStudent = new Map(records.map((r) => [r.student_id, r]));

    return {
      schedule: schData,
      students: students.map((st) => ({
        student: st,
        attendance: recordsByStudent.get(st.id) || null,
      })),
      records,
    };
  },

  async markAttendance(data) {
    const db = loadDb();
    const origSch = db.schedules.find((s) => s.id === data?.schedule_id);
    if (!origSch) throw new Error(`Không tìm thấy buổi lịch ID '${data?.schedule_id}'.`);

    const attDate = data?.attendance_date ? normalizeIsoDate(data.attendance_date) : origSch.date;
    let note = String(data?.note || '').trim();
    let newSchDto = null;
    const status = data?.status || 'PRESENT';

    if (status === 'RESCHEDULED') {
      const r = data?.reschedule;
      if (!r) throw new Error('Vui lòng chọn ngày và khung giờ mới khi đổi lịch.');
      const newDate = normalizeIsoDate(r.date);
      const newSt = String(r.start_time || '').trim();
      const newEt = String(r.end_time || '').trim();
      if (timeToMinutes(newEt) <= timeToMinutes(newSt)) {
        throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
      }

      const conflicts = db.schedules.filter(
        (s) =>
          s.date === newDate &&
          s.status !== 'CANCELLED' &&
          s.id !== origSch.id &&
          isTimeOverlap(newSt, newEt, s.start_time, s.end_time)
      );
      if (conflicts.length > 0) {
        const cDesc = conflicts
          .slice(0, 2)
          .map((c) => `'${c.lesson_title}' (${c.start_time}-${c.end_time})`)
          .join(', ');
        throw new Error(`Trùng giờ với: ${cDesc}! Vui lòng chọn giờ khác.`);
      }

      const ts = nowDateTimeStr();
      const newSch = {
        id: generateId(),
        class_id: origSch.class_id,
        student_id: data.student_id,
        date: newDate,
        start_time: newSt,
        end_time: newEt,
        location: origSch.location,
        online_url: origSch.online_url,
        lesson_title: origSch.lesson_title,
        color: origSch.color,
        status: 'SCHEDULED',
        original_schedule_id: origSch.id,
        rescheduled_to_id: null,
        created_at: ts,
        updated_at: ts,
      };
      db.schedules.push(newSch);
      newSchDto = scheduleToDto(db, newSch);

      const reschedNote = `Đổi sang ngày ${formatDateDisplay(newDate)} (${newSt} - ${newEt})`;
      note = note ? `${reschedNote}: ${note}` : reschedNote;
    }

    const attRecord = markSingleAttendanceCore(db, {
      scheduleId: origSch.id,
      studentId: data.student_id,
      attendanceDate: attDate,
      status,
      note,
    });

    if (status === 'RESCHEDULED' && newSchDto) {
      origSch.status = 'RESCHEDULED';
      origSch.rescheduled_to_id = newSchDto.id;
      origSch.updated_at = nowDateTimeStr();
    }

    saveDb(db);
    return {
      attendance: attendanceToDto(db, attRecord),
      rescheduled_schedule: newSchDto,
      original_schedule_status: origSch.status,
    };
  },

  async markBatchAttendance(data) {
    const db = loadDb();
    const origSch = db.schedules.find((s) => s.id === data?.schedule_id);
    if (!origSch) throw new Error(`Không tìm thấy buổi lịch ID '${data?.schedule_id}'.`);

    const attDate = data?.attendance_date ? normalizeIsoDate(data.attendance_date) : origSch.date;
    const origClass = origSch.class_id
      ? db.classes.find((c) => c.id === origSch.class_id)
      : null;
    const items = Array.isArray(data?.items) ? data.items : [];

    // Phase 1: Validate all items & reschedule targets before mutating
    for (const item of items) {
      const st = db.students.find((s) => s.id === item.student_id);
      if (!st) throw new Error(`Không tìm thấy học sinh ID '${item.student_id}'.`);

      if (item.status !== 'RESCHEDULED' || !item.reschedule) continue;
      const r = item.reschedule;
      const rDate = normalizeIsoDate(r.date);
      const rSt = String(r.start_time || '').trim();
      const rEt = String(r.end_time || '').trim();
      if (timeToMinutes(rEt) <= timeToMinutes(rSt)) {
        throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
      }

      if (r.mode === 'new') {
        if (!r.new_class_name || !String(r.new_class_name).trim()) {
          throw new Error('Vui lòng nhập tên cho lớp học mới.');
        }
        for (const existing of db.schedules) {
          if (
            existing.date === rDate &&
            existing.status !== 'CANCELLED' &&
            isTimeOverlap(rSt, rEt, existing.start_time, existing.end_time)
          ) {
            const cTitle = existing.lesson_title || 'lớp khác';
            throw new Error(
              `Trùng lịch: Khung giờ ${rSt}-${rEt} ngày ${rDate} đã có '${cTitle}' (${existing.start_time}-${existing.end_time})!`
            );
          }
        }
      } else {
        if (!r.target_class_id) {
          throw new Error('Vui lòng chọn lớp offline đích khi đổi lịch.');
        }
        const targetCls = db.classes.find((c) => c.id === r.target_class_id);
        if (!targetCls) throw new Error(`Không tìm thấy lớp học ID '${r.target_class_id}'.`);
        const count = (targetCls.student_ids || []).length;
        if (targetCls.id !== origSch.class_id && count >= targetCls.max_students) {
          throw new Error(
            `Lớp '${targetCls.name}' đã đầy sĩ số (${count}/${targetCls.max_students}).`
          );
        }
        checkScheduleConflicts(db, {
          targetDate: rDate,
          startTime: rSt,
          endTime: rEt,
          studentId: item.student_id,
          classId: null,
          ignoreScheduleId: origSch.id,
        });
      }
    }

    // Phase 2: Execute reschedules & attendance marks
    const createdNewClasses = new Map();
    const createdSchedules = new Set();
    const createdNewSchIds = [];
    const markedRecords = [];
    const rescheduledItemsCount = items.filter(
      (it) => it.status === 'RESCHEDULED' && it.reschedule
    ).length;

    for (const item of items) {
      const st = db.students.find((s) => s.id === item.student_id);
      let note = String(item.note || '').trim();

      if (item.status === 'RESCHEDULED' && item.reschedule) {
        const r = item.reschedule;
        const rDate = normalizeIsoDate(r.date);
        const rSt = String(r.start_time || '').trim();
        const rEt = String(r.end_time || '').trim();
        const loc = r.location || 'Phòng học 1';
        let targetClassId;
        let targetClassName;

        if (r.mode === 'new') {
          const newName = String(r.new_class_name || '').trim();
          const clsKey = `${newName}|${rDate}|${rSt}|${rEt}`;
          if (!createdNewClasses.has(clsKey)) {
            const ts = nowDateTimeStr();
            const newCls = {
              id: generateId(),
              name: newName,
              class_type: 'OFFLINE',
              max_students: Math.max(6, rescheduledItemsCount),
              student_ids: [],
              created_at: ts,
              updated_at: ts,
            };
            db.classes.push(newCls);
            createdNewClasses.set(clsKey, { id: newCls.id, name: newCls.name });
          }
          const info = createdNewClasses.get(clsKey);
          targetClassId = info.id;
          targetClassName = info.name;

          const clsModel = db.classes.find((c) => c.id === targetClassId);
          if (clsModel && !clsModel.student_ids.includes(item.student_id)) {
            clsModel.student_ids.push(item.student_id);
            clsModel.updated_at = nowDateTimeStr();
          }
        } else {
          const targetCls = db.classes.find((c) => c.id === r.target_class_id);
          targetClassId = targetCls.id;
          targetClassName = targetCls.name;
        }

        const reschedNote = `Đổi sang lớp ${targetClassName}, ngày ${rDate} (${rSt} - ${rEt})`;
        note = note ? `${reschedNote}: ${note}` : reschedNote;

        const schKey = `${targetClassId}|${rDate}|${rSt}|${rEt}`;
        const exactSession = db.schedules.some(
          (s) =>
            s.date === rDate &&
            s.class_id === targetClassId &&
            s.start_time === rSt &&
            s.end_time === rEt &&
            s.status !== 'CANCELLED'
        );

        if (!exactSession && !createdSchedules.has(schKey)) {
          const isSingleMakeup =
            rescheduledItemsCount === 1 &&
            (!origClass || (origClass.student_ids || []).length > 1 || r.mode === 'existing');
          const lessonTitle = isSingleMakeup
            ? `[Học bù] ${st.name} - ${targetClassName}`
            : `[Đổi lịch] ${targetClassName}`;

          checkScheduleConflicts(db, {
            targetDate: rDate,
            startTime: rSt,
            endTime: rEt,
            classId: targetClassId,
          });

          const ts = nowDateTimeStr();
          const newSch = {
            id: generateId(),
            class_id: targetClassId,
            student_id: null,
            date: rDate,
            start_time: rSt,
            end_time: rEt,
            location: loc,
            online_url: null,
            color: COLOR_MAP.OFFLINE,
            lesson_title: lessonTitle,
            status: 'SCHEDULED',
            original_schedule_id: origSch.id,
            rescheduled_to_id: null,
            created_at: ts,
            updated_at: ts,
          };
          db.schedules.push(newSch);
          createdSchedules.add(schKey);
          createdNewSchIds.push(newSch.id);
        }
      }

      const attRecord = markSingleAttendanceCore(db, {
        scheduleId: origSch.id,
        studentId: item.student_id,
        attendanceDate: attDate,
        status: item.status || 'PRESENT',
        note,
      });
      markedRecords.push(attendanceToDto(db, attRecord));
    }

    // Phase 3: Mark original schedule RESCHEDULED if all (or single) students rescheduled
    const totalStudents = origClass ? (origClass.student_ids || []).length : items.length;
    const reschedCount = db.attendances.filter(
      (a) => a.schedule_id === origSch.id && a.status === 'RESCHEDULED'
    ).length;

    if (reschedCount > 0 && (reschedCount >= totalStudents || totalStudents <= 1)) {
      origSch.status = 'RESCHEDULED';
      if (createdNewSchIds.length > 0) {
        origSch.rescheduled_to_id = createdNewSchIds[0];
      }
      origSch.updated_at = nowDateTimeStr();
    }

    saveDb(db);
    return {
      marked: markedRecords,
      created_schedule_ids: createdNewSchIds,
      original_schedule_status: origSch.status,
    };
  },

  // =========================================
  // Payments
  // =========================================

  async getPayments(studentId = null) {
    const db = loadDb();
    let list = studentId
      ? db.payments.filter((p) => p.student_id === studentId)
      : [...db.payments];
    list.sort((a, b) => String(b.payment_date || '').localeCompare(String(a.payment_date || '')));
    return list.map((p) => paymentToDto(db, p));
  },

  async recordPayment(data) {
    const db = loadDb();
    const amount = Math.round(Number(data?.amount) || 0);
    if (amount <= 0) throw new Error('Số tiền nộp học phí phải lớn hơn 0.');

    const student = db.students.find((s) => s.id === data?.student_id);
    if (!student) throw new Error(`Không tìm thấy học sinh ID '${data?.student_id}'.`);

    const lessonsAdded = Math.max(0, Math.round(Number(data?.lessons_added) || 0));
    const paymentDate = data?.payment_date ? normalizeIsoDate(data.payment_date) : todayStr();

    const persisted = {
      id: generateId(),
      student_id: student.id,
      amount,
      payment_date: paymentDate,
      lessons_added: lessonsAdded,
      note: String(data?.note || '').trim(),
      created_at: nowDateTimeStr(),
    };
    db.payments.push(persisted);

    if (lessonsAdded > 0) {
      student.remaining_lessons = (Number(student.remaining_lessons) || 0) + lessonsAdded;
      student.updated_at = nowDateTimeStr();
    }

    saveDb(db);
    return paymentToDto(db, persisted);
  },

  async toggleTuitionStatus(studentId, markAsPaid) {
    const db = loadDb();
    const student = db.students.find((s) => s.id === studentId);
    if (!student) throw new Error(`Không tìm thấy học sinh ID '${studentId}'.`);

    if (markAsPaid) {
      const lessonsToAdd = 8;
      const fee = Number(student.tuition_fee) > 0 ? Number(student.tuition_fee) : 1600000;
      db.payments.push({
        id: generateId(),
        student_id: student.id,
        amount: fee,
        payment_date: todayStr(),
        lessons_added: lessonsToAdd,
        note: `Đóng học phí (Chu kỳ ${lessonsToAdd} buổi)`,
        created_at: nowDateTimeStr(),
      });
      student.remaining_lessons = (Number(student.remaining_lessons) || 0) + lessonsToAdd;
      student.updated_at = nowDateTimeStr();
    } else {
      const studentPayments = db.payments.filter((p) => p.student_id === student.id);
      if (studentPayments.length > 0) {
        studentPayments.sort((a, b) =>
          String(b.created_at || '').localeCompare(String(a.created_at || ''))
        );
        const latestId = studentPayments[0].id;
        db.payments = db.payments.filter((p) => p.id !== latestId);
      }
      student.remaining_lessons = 0;
      student.updated_at = nowDateTimeStr();
    }

    saveDb(db);
    return {
      status: 'ok',
      student: studentToDto(student, db.classes),
    };
  },

  // =========================================
  // Holidays
  // =========================================

  async getHolidays() {
    const db = loadDb();
    return [...db.holidays]
      .sort((a, b) => a.start_date.localeCompare(b.start_date))
      .map((h) => clone(h));
  },

  async createHoliday(data) {
    const db = loadDb();
    const startDate = normalizeIsoDate(data?.start_date);
    const endDate = normalizeIsoDate(data?.end_date);
    if (endDate < startDate) {
      throw new Error(
        `Ngày kết thúc (${endDate}) phải sau hoặc cùng ngày với ngày bắt đầu (${startDate}).`
      );
    }

    const isAllDay = data?.is_all_day === undefined ? true : Boolean(data.is_all_day);
    const st = isAllDay ? '00:00' : String(data?.start_time || '00:00').trim();
    const et = isAllDay ? '23:59' : String(data?.end_time || '23:59').trim();

    if (!isAllDay && startDate === endDate && timeToMinutes(et) <= timeToMinutes(st)) {
      throw new Error('Giờ kết thúc phải sau giờ bắt đầu.');
    }

    const holiday = {
      id: generateId(),
      title: String(data?.title || '').trim() || 'Nghỉ dạy',
      start_date: startDate,
      end_date: endDate,
      start_time: st,
      end_time: et,
      is_all_day: isAllDay,
      created_at: nowDateTimeStr(),
    };
    db.holidays.push(holiday);

    for (const s of db.schedules) {
      if (s.date >= startDate && s.date <= endDate) {
        if (s.status === 'SCHEDULED' || s.status === 'RESCHEDULED') {
          if (isAllDay || isTimeOverlap(s.start_time, s.end_time, st, et)) {
            s.status = 'HOLIDAY';
            s.updated_at = nowDateTimeStr();
          }
        }
      }
    }

    saveDb(db);
    return clone(holiday);
  },

  async deleteHoliday(id) {
    const db = loadDb();
    const idx = db.holidays.findIndex((h) => h.id === id);
    if (idx === -1) throw new Error(`Không tìm thấy lịch nghỉ ID '${id}'.`);

    const holiday = db.holidays[idx];
    for (const s of db.schedules) {
      if (s.date >= holiday.start_date && s.date <= holiday.end_date && s.status === 'HOLIDAY') {
        if (
          holiday.is_all_day ||
          isTimeOverlap(s.start_time, s.end_time, holiday.start_time, holiday.end_time)
        ) {
          s.status = 'SCHEDULED';
          s.updated_at = nowDateTimeStr();
        }
      }
    }

    db.holidays.splice(idx, 1);
    saveDb(db);
    return { status: 'ok', deleted_id: id };
  },

  // =========================================
  // Settings, Backups & JSON Export/Import
  // =========================================

  async getSettings() {
    const db = loadDb();
    return { ...DEFAULT_SETTINGS, ...db.settings };
  },

  async updateSettings(data) {
    const db = loadDb();
    const updates = {};
    for (const [k, v] of Object.entries(data || {})) {
      if (v !== undefined && v !== null) {
        updates[k] = v;
      }
    }
    db.settings = { ...DEFAULT_SETTINGS, ...db.settings, ...updates };
    saveDb(db);
    return clone(db.settings);
  },

  async getBackups() {
    const db = loadDb();
    return listBackupSummaries(db);
  },

  async createBackup(reason = 'manual') {
    const db = loadDb();
    const folderName = createBackupSnapshot(db, reason);
    saveDb(db);
    return {
      folder_name: folderName,
      path: `localStorage://${folderName}`,
      backups: listBackupSummaries(db),
    };
  },

  async restoreBackup(folderName) {
    const db = loadDb();
    const entry = (db.backups || []).find((b) => b.folder_name === folderName);
    if (!entry || !entry.snapshot) {
      throw new Error(`Bản sao lưu '${folderName}' không tồn tại.`);
    }

    createBackupSnapshot(db, 'pre_restore_safety');

    const snap = entry.snapshot;
    db.students = clone(snap.students || []);
    db.classes = clone(snap.classes || []);
    db.schedules = clone(snap.schedules || []);
    db.attendances = clone(snap.attendances || []);
    db.payments = clone(snap.payments || []);
    db.holidays = clone(snap.holidays || []);
    db.settings = { ...DEFAULT_SETTINGS, ...(snap.settings || {}) };

    saveDb(db);
    return { status: 'ok', restored_from: folderName };
  },

  async exportData() {
    const db = loadDb();
    return {
      app: 'DaoPiano',
      version: 1,
      exported_at: new Date().toISOString(),
      data: {
        students: clone(db.students),
        classes: clone(db.classes),
        schedules: clone(db.schedules),
        attendances: clone(db.attendances),
        payments: clone(db.payments),
        holidays: clone(db.holidays),
        settings: clone(db.settings),
      },
    };
  },

  async importData(bundle) {
    if (!bundle || typeof bundle !== 'object') {
      throw new Error('File JSON không hợp lệ.');
    }
    const payload = bundle.data && typeof bundle.data === 'object' ? bundle.data : bundle;
    const arrayKeys = ['students', 'classes', 'schedules', 'attendances', 'payments', 'holidays'];
    for (const key of arrayKeys) {
      if (payload[key] !== undefined && !Array.isArray(payload[key])) {
        throw new Error(`Dữ liệu '${key}' trong file JSON không đúng định dạng mảng.`);
      }
    }
    if (payload.settings !== undefined && (typeof payload.settings !== 'object' || Array.isArray(payload.settings))) {
      throw new Error("Dữ liệu 'settings' trong file JSON không hợp lệ.");
    }

    const db = loadDb();
    if (db.students.length > 0 || db.classes.length > 0 || db.schedules.length > 0) {
      createBackupSnapshot(db, 'pre_import_safety');
    }

    db.students = clone(payload.students || []);
    db.classes = clone(payload.classes || []);
    db.schedules = clone(payload.schedules || []);
    db.attendances = clone(payload.attendances || []);
    db.payments = clone(payload.payments || []);
    db.holidays = clone(payload.holidays || []);
    db.settings = { ...DEFAULT_SETTINGS, ...(payload.settings || {}) };

    saveDb(db);
    return {
      status: 'ok',
      settings: clone(db.settings),
      counts: {
        students: db.students.length,
        classes: db.classes.length,
        schedules: db.schedules.length,
        attendances: db.attendances.length,
        payments: db.payments.length,
        holidays: db.holidays.length,
      },
    };
  },
};

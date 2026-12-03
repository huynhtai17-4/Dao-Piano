/**
 * DaoPiano Web Application Entry Point & Router
 */

import { api } from './api.js';
import { store } from './state.js';
import { formatDateDisplay, todayIso, iconSvg, showToast, escapeHtml } from './components.js';
import { renderCalendarView } from './views/calendar.js';
import { renderStudentsView } from './views/students.js';
import { renderClassesView } from './views/classes.js';
import { renderSettingsView } from './views/settings.js';

const ROUTE_TITLES = {
  calendar: 'Lịch trình dạy',
  students: 'Học sinh & Học phí',
  classes: 'Danh sách lớp học',
  settings: 'Cài đặt & Sao lưu hệ thống',
};

const ROUTE_VIEWS = {
  calendar: renderCalendarView,
  students: renderStudentsView,
  classes: renderClassesView,
  settings: renderSettingsView,
};

function initShellIcons() {
  const brandIcon = document.getElementById('brand-piano-icon');
  if (brandIcon) brandIcon.innerHTML = iconSvg('piano', 22);

  const mobileMenuIcon = document.getElementById('mobile-menu-icon');
  if (mobileMenuIcon) mobileMenuIcon.innerHTML = iconSvg('menu', 18);

  document.querySelectorAll('.nav-icon[data-icon]').forEach((el) => {
    const iconName = el.getAttribute('data-icon');
    el.innerHTML = iconSvg(iconName, 19);
  });
}

function setupMobileDrawer() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const openBtn = document.getElementById('btn-mobile-menu');
  const closeBtn = document.getElementById('btn-sidebar-close');

  const closeDrawer = () => {
    sidebar?.classList.remove('is-open');
    backdrop?.classList.remove('is-visible');
  };

  const openDrawer = () => {
    sidebar?.classList.add('is-open');
    backdrop?.classList.add('is-visible');
  };

  openBtn?.addEventListener('click', openDrawer);
  closeBtn?.addEventListener('click', closeDrawer);
  backdrop?.addEventListener('click', closeDrawer);

  return { closeDrawer };
}

function updateTopbarMeta() {
  const dateEl = document.getElementById('topbar-date');
  if (dateEl) {
    dateEl.textContent = `Hôm nay: ${formatDateDisplay(todayIso())}`;
  }
}

function updateCenterName(settings) {
  const centerEl = document.getElementById('topbar-center-name');
  if (centerEl && settings?.center_name) {
    centerEl.textContent = settings.center_name;
  }
}

async function renderActiveRoute(route) {
  const container = document.getElementById('view-container');
  const titleEl = document.getElementById('topbar-title');
  if (!container) return;

  const title = ROUTE_TITLES[route] || 'DaoPiano Studio';
  if (titleEl) titleEl.textContent = title;
  document.title = `${title} • DaoPiano`;

  document.querySelectorAll('.nav-item[data-route]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });

  const renderFn = ROUTE_VIEWS[route] || renderCalendarView;
  try {
    await renderFn(container);
  } catch (err) {
    console.error(`Error rendering route "${route}":`, err);
    container.innerHTML = `
      <div class="glass-card card-padded empty-state">
        <div style="color: var(--danger);">${iconSvg('warning', 32)}</div>
        <div class="fw-bold">Không thể tải màn hình "${escapeHtml(title)}"</div>
        <div class="text-secondary">${escapeHtml(err?.message || 'Lỗi kết nối máy chủ')}</div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-retry-route">
          ${iconSvg('refresh', 15)} Thử lại
        </button>
      </div>
    `;
    document.getElementById('btn-retry-route')?.addEventListener('click', () => {
      renderActiveRoute(route);
    });
    showToast(err?.message || 'Lỗi tải dữ liệu', 'error');
  }
}

async function loadInitialSettings() {
  try {
    const settings = await api.getSettings();
    store.state.settings = settings;
    updateCenterName(settings);
  } catch (err) {
    console.warn('Could not load initial settings:', err);
  }
}

function bootstrap() {
  initShellIcons();
  updateTopbarMeta();
  const { closeDrawer } = setupMobileDrawer();

  document.querySelectorAll('.nav-item[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const route = btn.dataset.route;
      closeDrawer();
      store.navigate(route);
    });
  });

  store.on('route_changed', (route) => {
    renderActiveRoute(route);
  });

  store.on('settings_updated', (updated) => {
    if (updated) {
      store.state.settings = updated;
      updateCenterName(updated);
    }
  });

  window.addEventListener('hashchange', () => {
    const hashRoute = window.location.hash.replace(/^#/, '');
    if (hashRoute && ROUTE_VIEWS[hashRoute] && hashRoute !== store.state.route) {
      store.navigate(hashRoute);
    }
  });

  const initialHash = window.location.hash.replace(/^#/, '');
  const startRoute = ROUTE_VIEWS[initialHash] ? initialHash : 'calendar';

  loadInitialSettings();
  store.navigate(startRoute);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}

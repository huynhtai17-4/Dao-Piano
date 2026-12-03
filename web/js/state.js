/**
 * Reactive Store & Client-Side State Manager
 */

function localTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const VALID_ROUTES = new Set(['calendar', 'students', 'classes', 'settings']);
const listeners = new Map();

export const store = {
  state: {
    route: 'calendar',
    currentWeekDate: localTodayIso(),
    settings: null,
  },

  on(event, handler) {
    if (!listeners.has(event)) {
      listeners.set(event, new Set());
    }
    listeners.get(event).add(handler);
    return () => this.off(event, handler);
  },

  off(event, handler) {
    const set = listeners.get(event);
    if (set) {
      set.delete(handler);
    }
  },

  emit(event, payload) {
    const set = listeners.get(event);
    if (!set) return;
    for (const handler of [...set]) {
      try {
        handler(payload);
      } catch (err) {
        console.error(`Store handler error for "${event}":`, err);
      }
    }
  },

  navigate(route) {
    const normalized = route === 'payments' ? 'students' : route;
    const target = VALID_ROUTES.has(normalized) ? normalized : 'calendar';
    this.state.route = target;
    if (window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }
    this.emit('route_changed', target);
  },

  setWeekDate(iso) {
    if (!iso) return;
    this.state.currentWeekDate = iso;
    this.emit('week_changed', iso);
  },
};

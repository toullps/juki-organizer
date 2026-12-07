// Preferências e pequenos estados ficam no localStorage.
import type { Settings } from '@/types';

const KEY = 'organizador:settings';

export const defaultSettings: Settings = {
  theme: 'claro',
  accent: 'rosa',
  fontScale: 1,
  reduceMotion: false,
  weekStartsOn: 0,
  calendarView: 'semana',
  essentialMode: false,
  sidebarCollapsed: false,
  notifications: {
    systemEnabled: false,
    defaultOffsets: [15],
    repeatMinutes: 10,
    quietStart: '22:00',
    quietEnd: '07:00',
    quietEnabled: true,
    medsIgnoreQuiet: true,
  },
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const prefersReduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      return { ...defaultSettings, reduceMotion: prefersReduced };
    }
    const parsed = JSON.parse(raw);
    return { ...defaultSettings, ...parsed, notifications: { ...defaultSettings.notifications, ...parsed.notifications } };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

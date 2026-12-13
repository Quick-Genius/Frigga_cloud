import { useSyncExternalStore } from 'react';

/**
 * Light/dark theme store.
 * - The first paint is handled by an inline script in index.html (no flash).
 * - Until the user picks a theme, we follow the operating system setting.
 * - An explicit choice is persisted and wins over the system setting.
 */
export const THEME_STORAGE_KEY = 'expirywatch_theme';

const listeners = new Set();

function readStored() {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function systemTheme() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apply(theme) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
}

let current = readStored() ?? systemTheme();
apply(current);

function emit() {
  listeners.forEach((listener) => listener());
}

export function getTheme() {
  return current;
}

export function setTheme(theme) {
  current = theme === 'dark' ? 'dark' : 'light';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, current);
  } catch {
    // Storage can be unavailable (private mode); the choice still applies for this session.
  }
  apply(current);
  emit();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (readStored()) return;
    current = systemTheme();
    apply(current);
    emit();
  });
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, getTheme);
  return {
    theme,
    setTheme,
    toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
  };
}

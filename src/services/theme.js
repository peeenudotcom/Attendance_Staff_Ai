import { Appearance, AppState, Platform } from 'react-native';
import { restartApp } from './brand';

// Dark mode choice (You → Appearance): 'light', 'dark' or 'system' (same as the phone). Saved on the phone and applied
// before any screen loads (App.js → applyTheme in src/ui/tokens.js); changing it restarts the app once.
const KEY = 'haazri_theme';
const store = {
  get: async () => (Platform.OS === 'web' ? localStorage.getItem(KEY) : require('expo-secure-store').getItemAsync(KEY)),
  set: async (v) => (Platform.OS === 'web' ? localStorage.setItem(KEY, v) : require('expo-secure-store').setItemAsync(KEY, v)),
};

let choice = 'light';
let appliedDark = false;

const resolve = (c) => (c === 'dark' || (c === 'system' && Appearance.getColorScheme() === 'dark'));

/** Reads the saved choice at start-up; returns whether to start dark. */
export async function loadTheme() {
  try { const v = await store.get(); if (['light', 'dark', 'system'].includes(v)) choice = v; } catch { /* default light */ }
  appliedDark = resolve(choice);
  return appliedDark;
}

export const themeChoice = () => choice;

/** Saves a new choice; restarts the app if the look changes. */
export async function setThemeChoice(next) {
  choice = next;
  try { await store.set(next); } catch { return; }
  if (resolve(next) !== appliedDark) restartApp();
}

/**
 * "Same as phone": when the phone switches between light and dark while Haazri is in the background, the app
 * restarts into the new look the next time it is opened (never in the middle of using it).
 */
export function followPhone() {
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active' && choice === 'system' && resolve('system') !== appliedDark) restartApp();
  });
  return () => sub.remove();
}

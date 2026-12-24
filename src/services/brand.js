import { Platform, DevSettings } from 'react-native';

// The company's brand saved on the phone, so the app opens in their colours straight away (see applyBrand in
// src/ui/tokens.js). When the brand from the server differs, it is saved and the app restarts once to use it.
const KEY = 'haazri_brand';
const RESTART_KEY = 'haazri_brand_restart';

const store = {
  get: async () => (Platform.OS === 'web' ? localStorage.getItem(KEY) : require('expo-secure-store').getItemAsync(KEY)),
  set: async (v) => (Platform.OS === 'web' ? localStorage.setItem(KEY, v) : require('expo-secure-store').setItemAsync(KEY, v)),
  remove: async () => (Platform.OS === 'web' ? localStorage.removeItem(KEY) : require('expo-secure-store').deleteItemAsync(KEY)),
};

let applied = null; // the brand (as saved text) this run of the app started with

/** The saved brand ({ color, onColor, logoUrl, name } or null), read once at start-up. */
export async function loadSavedBrand() {
  try {
    applied = (await store.get()) || null;
    return applied ? JSON.parse(applied) : null;
  } catch { applied = null; return null; }
}

/** Restarts the app (used when the brand or dark mode changes: colours are set before screens load). */
export async function restartApp() {
  if (Platform.OS === 'web') { window.location.reload(); return; }
  try {
    const Updates = require('expo-updates');
    if (!__DEV__) { await Updates.reloadAsync(); return; }
  } catch { /* fall through */ }
  DevSettings.reload();
}

/** Called with the brand the server sends (sign-in, profile). Saves it, and restarts the app once if it changed. */
export async function syncBrand(brand) {
  const next = brand && (brand.color || brand.logoUrl) ? JSON.stringify({ color: brand.color ?? null, onColor: brand.onColor ?? null, logoUrl: brand.logoUrl ?? null, name: brand.name ?? null }) : null;
  if (next === applied) return;
  try {
    if (next) await store.set(next); else await store.remove();
    const saved = (await store.get()) || null;
    if (saved !== next) return; // couldn't save: never restart in a loop
    // Safety stop: never restart twice within a minute for the same brand.
    const last = (Platform.OS === 'web' ? localStorage.getItem(RESTART_KEY) : await require('expo-secure-store').getItemAsync(RESTART_KEY)) || '';
    const [lastBrand, lastAt] = [last.slice(0, last.lastIndexOf('|')), Number(last.slice(last.lastIndexOf('|') + 1))];
    if (lastBrand === String(next) && Date.now() - lastAt < 60_000) return;
    const mark = `${next}|${Date.now()}`;
    if (Platform.OS === 'web') localStorage.setItem(RESTART_KEY, mark); else await require('expo-secure-store').setItemAsync(RESTART_KEY, mark);
  } catch { return; }
  applied = next;
  restartApp();
}

/** On sign-out: forget the brand (the next person may be from another company); it takes effect next start. */
export async function clearBrand() {
  try { await store.remove(); } catch { /* ignore */ }
}

import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Living sky and its moments: how much the app animates.
// - The company chooses in the dashboard (Settings → Look & feel): 'off', 'simple' or 'live' (company.sky).
// - Each person chooses on their phone (You → Appearance → Animations): 'full', 'simple' or 'off'.
// The result is 'full', 'simple' or 'off'. Phones with "Reduce motion" turned on get 'simple' at most.
const KEY = 'haazri_motion';
const SKY_KEY = 'haazri_sky';
const store = {
  get: async (k) => (Platform.OS === 'web' ? localStorage.getItem(k) : require('expo-secure-store').getItemAsync(k)),
  set: async (k, v) => (Platform.OS === 'web' ? localStorage.setItem(k, v) : require('expo-secure-store').setItemAsync(k, v)),
};

let mine = 'full';      // this person's choice
let company = 'simple'; // the company's choice, as last sent by the server
let reduce = false;     // the phone's "Reduce motion"
const listeners = new Set();
const notify = () => listeners.forEach((f) => f());

/** Reads the saved choices (called once at start-up; screens work with the defaults until then). */
export async function loadMotion() {
  try {
    const [m, c] = await Promise.all([store.get(KEY), store.get(SKY_KEY)]);
    if (['full', 'simple', 'off'].includes(m)) mine = m;
    if (['off', 'simple', 'live'].includes(c)) company = c;
  } catch { /* defaults */ }
  try { reduce = await AccessibilityInfo.isReduceMotionEnabled(); } catch { reduce = false; }
  try { AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduce = !!v; notify(); }); } catch { /* ignore */ }
  notify();
}

export const motionChoice = () => mine;
export const companySky = () => company;

/** Saves this person's choice. */
export async function setMotionChoice(v) {
  mine = v;
  notify();
  try { await store.set(KEY, v); } catch { /* kept for this run */ }
}

/** The company's choice from the server (company.sky); remembered so the next start uses it straight away. */
export function setCompanySky(v) {
  if (!['off', 'simple', 'live'].includes(v) || v === company) return;
  company = v;
  notify();
  store.set(SKY_KEY, v).catch(() => {});
}

/** 'full', 'simple' or 'off'. */
export function motionLevel() {
  if (company === 'off' || mine === 'off') return 'off';
  if (mine === 'simple' || reduce) return 'simple';
  return 'full';
}

/** The motion level, updating when a choice changes. */
export function useMotion() {
  const [level, setLevel] = useState(motionLevel());
  useEffect(() => {
    const f = () => setLevel(motionLevel());
    listeners.add(f);
    f();
    return () => listeners.delete(f);
  }, []);
  return level;
}

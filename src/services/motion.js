import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// Phones with "Reduce motion" turned on get the same screens without the moving parts (no petals, plane or pulse).
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { if (alive) setReduce(!!v); }).catch(() => {});
    let sub;
    try { sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setReduce(!!v)); } catch { /* ignore */ }
    return () => { alive = false; sub?.remove?.(); };
  }, []);
  return reduce;
}

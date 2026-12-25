import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

// Living sky: the sky at the top of Home. It follows the real time of day (IST) and the sun's path is the
// person's shift: it rises when they check in, crosses while they work and sets when they check out.
// Built from plain views and gradients (no extra native code), so it reaches phones as an instant update.
// level 'full' moves (clouds drift, stars twinkle, lanterns bob); 'simple' is the same picture, still.

// ---- colours by hour: sky top, sky middle, horizon, far mountains, near land, sunlight ----
const KEYS = [
  [4.5, '#0b1026', '#151c3a', '#27304f', '#1d2440', '#10172a', '#8090c0'],
  [6.0, '#2b3a67', '#7a6f93', '#f0a27a', '#6b6a8a', '#3a3550', '#ffb08a'],
  [7.0, '#5b86b8', '#c9b6b0', '#ffcf9a', '#a6a6b4', '#5e6650', '#ffd2a0'],
  [9.5, '#3f7fc4', '#8fbde3', '#e6eef0', '#9db3c6', '#4f6b45', '#fff4e0'],
  [13, '#2f6fbf', '#78b1e6', '#dbe9f2', '#a3b8c9', '#4a6a3f', '#ffffff'],
  [16.8, '#4b7cb8', '#a9bcd0', '#f7d9a8', '#b0a9a8', '#55603d', '#ffe0b0'],
  [18.3, '#3a4f86', '#c7798a', '#ffb067', '#8c6f84', '#3d3446', '#ff9a5c'],
  [19.4, '#1f2a55', '#5d4f7d', '#c98a86', '#4a4466', '#232238', '#c08090'],
  [21, '#0c1230', '#18204a', '#2c3460', '#1f2647', '#0f1428', '#8090c0'],
  [28.5, '#0b1026', '#151c3a', '#27304f', '#1d2440', '#10172a', '#8090c0'],
];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => {
  const k = Math.max(0, Math.min(1, t)); const A = rgb(a); const B = rgb(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};
const lum = (h) => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

/** Night amount 0..1 at an hour (0-24). */
export const nightAt = (h) => (h < 5.5 ? 1 : h < 7 ? 1 - (h - 5.5) / 1.5 : h < 18.6 ? 0 : h < 20.5 ? (h - 18.6) / 1.9 : 1);

/** All the scene's colours at an hour. */
export function skyColors(hour) {
  let h = hour < 4.5 ? hour + 24 : hour;
  let i = KEYS.findIndex((k) => k[0] > h);
  if (i <= 0) i = 1;
  const a = KEYS[i - 1]; const b = KEYS[i]; const t = (h - a[0]) / (b[0] - a[0]);
  const [top, mid, hor, far, near, light] = a.slice(1).map((c, j) => mix(c, b[j + 1], t));
  const nt = nightAt(((hour % 24) + 24) % 24);
  const night = '#0a0d1c';
  return {
    top, mid, hor, far: mix(far, hor, 0.25), near, light, nt,
    hill: mix(mix(near, '#6f8a3a', (1 - nt) * 0.45), far, 0.25),
    snow: mix(mix('#ffffff', light, 0.45), far, 0.25 + nt * 0.5),
    lakeTop: mix(mix(hor, mid, 0.45), night, 0.12 + nt * 0.3),
    lakeBottom: mix(mix(mid, near, 0.55), night, 0.2 + nt * 0.4),
    field: mix(mix('#E5BF35', light, 0.15), night, nt * 0.7),
    fieldLow: mix(mix('#8E8A2A', near, 0.3), night, nt * 0.7),
    cloud: mix(mix('#ffffff', light, 0.35), '#2a3150', nt * 0.85),
    lightText: lum(top) < 0.5,
  };
}

/** 'HH:MM' -> minutes (null if empty). */
export const toMin = (s) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
/** IST minutes since midnight now. */
export const istNowMin = () => { const d = new Date(Date.now() + 330 * 60_000); return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60; };

/** The working window { start, end } in minutes for the arc: the shift, else company hours (late time, 9 h day). */
export function workWindow(company) {
  const s = company?.myShift;
  let start = s ? toMin(s.start) : null;
  let end = s ? toMin(s.end) : null;
  if (start == null) { start = Math.max(0, Math.floor(((company?.lateAfterMinutes ?? 555) - 15) / 30) * 30); end = start + 9 * 60; }
  if (end <= start) end += 24 * 60; // overnight shift
  return { start, end, night: start >= 18 * 60 || end > 24 * 60 };
}

// Quadratic path of the sun across the sky (fractions of width / height).
const P0 = [0.07, 0.64]; const C = [0.62, 0.14]; const P2 = [0.93, 0.64];
const onArc = (p) => {
  const q = Math.max(0, Math.min(1, p)); const u = 1 - q;
  let x = u * u * P0[0] + 2 * u * q * C[0] + q * q * P2[0];
  let y = u * u * P0[1] + 2 * u * q * C[1] + q * q * P2[1];
  if (p < 0) y += -p * 1.2;
  if (p > 1) { x += (p - 1) * 0.12; y += (p - 1) * 1.1; }
  return [x, y];
};
const SAMPLES = Array.from({ length: 35 }, (_, i) => -0.3 + i * 0.05); // -0.3 .. 1.4

/** Where the sun is on the arc (progress), from the day's state. */
export function sunProgress({ now, state, inAt, win }) {
  if (state === 'idle') return -0.14;
  if (state === 'done') return 1.32;
  const t = now < win.start - 120 ? now + 24 * 60 : now; // after midnight on a night shift
  return Math.max(0.08, Math.min(1.12, (t - win.start) / (win.end - win.start)));
}

// Seeded positions so the picture is the same on every render.
const seeded = (n, seed) => { let s = seed; return Array.from({ length: n }, () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }); };
const STARS = (() => { const r = seeded(84, 7); return Array.from({ length: 28 }, (_, i) => ({ x: r[i * 3], y: r[i * 3 + 1] * 0.5, s: 1 + r[i * 3 + 2] * 1.6, g: i % 3 })); })();
// [x, height] as fractions of the card: a far snowy range and a lower, nearer one
const FAR_PEAKS = [[0.12, 0.10], [0.27, 0.14], [0.40, 0.11], [0.55, 0.17], [0.68, 0.13], [0.82, 0.16], [0.96, 0.12]];
const NEAR_PEAKS = [[0.05, 0.08], [0.34, 0.10], [0.62, 0.09], [0.90, 0.11]];
const DOTS = (() => { const r = seeded(120, 3); return Array.from({ length: 40 }, (_, i) => ({ x: r[i * 3], y: r[i * 3 + 1], s: 1.5 + r[i * 3 + 2] * 2.5 })); })();

function Loop({ on, duration, children, from = 0, to = 1, style, render }) {
  const v = useRef(new Animated.Value(from)).current;
  useEffect(() => {
    if (!on) { v.setValue(from); return undefined; }
    const a = Animated.loop(Animated.timing(v, { toValue: to, duration, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [on, duration, from, to, v]);
  return render(v);
}

export function SkyScene({
  height = 190, hour, win, state = 'idle', progress, rise = false, level = 'full', lanterns, overtime = 0, style, children, rounded = 20,
}) {
  const [w, setW] = useState(0);
  const H = height;
  const c = useMemo(() => skyColors(hour), [Math.round(hour * 12)]); // eslint-disable-line react-hooks/exhaustive-deps
  const moving = level === 'full';
  const night = !!win?.night;
  const body = (night && state !== 'done') || (state === 'in' && c.nt > 0.6) ? 'moon' : 'sun';

  // The sun (or moon on a night shift) eases to its place on the arc; on check-in it rises from behind the hills.
  const prog = useRef(new Animated.Value(rise ? -0.2 : progress)).current;
  useEffect(() => {
    Animated.timing(prog, { toValue: progress, duration: rise ? 1600 : 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [progress, rise, prog]);

  const xs = SAMPLES.map((p) => onArc(p)[0] * w);
  const ys = SAMPLES.map((p) => onArc(p)[1] * H);
  const tx = prog.interpolate({ inputRange: SAMPLES, outputRange: xs.length && w ? xs : SAMPLES.map(() => 0) });
  const ty = prog.interpolate({ inputRange: SAMPLES, outputRange: ys });
  const [sx, sy] = onArc(progress);
  const alt = Math.max(0, Math.min(1, (0.64 - sy) / 0.4));
  const sunCol = mix('#ff8a3d', '#fff1cf', alt);
  const working = state === 'in';
  const ink = c.lightText ? '#FFFDF8' : '#2A2620';
  const sunUp = progress > -0.05 && progress < 1.2;
  const moonFree = c.nt > 0.3 && body === 'sun' && state !== 'in'; // a moon in the corner at night when not working

  const lakeY = H * 0.70; const fieldY = H * 0.84;

  return (
    <View style={[{ height: H, overflow: 'hidden', borderTopLeftRadius: rounded, borderTopRightRadius: rounded }, style]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <LinearGradient colors={[c.top, c.mid, c.hor]} locations={[0, 0.5, 0.7]} style={StyleSheet.absoluteFill} />

      {/* stars */}
      {c.nt > 0.02 && w ? [0, 1, 2].map((g) => (
        <Loop key={g} on={moving} duration={2400 + g * 900} from={0.35} to={1} render={(v) => (
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: moving ? Animated.multiply(v, c.nt) : c.nt * 0.8 }]}>
            {STARS.filter((s) => s.g === g).map((s, i) => (
              <View key={i} style={{ position: 'absolute', left: s.x * w, top: s.y * H, width: s.s, height: s.s, borderRadius: 2, backgroundColor: '#fff' }} />
            ))}
          </Animated.View>
        )} />
      )) : null}

      {/* dawn glow on the left before check-in */}
      {state === 'idle' && hour >= 5.3 && hour < 9.5 && w ? (
        <View style={{ position: 'absolute', left: P0[0] * w - 70, top: P0[1] * H - 60, width: 140, height: 100, borderRadius: 70, backgroundColor: c.light, opacity: 0.28 * (1 - c.nt) }} />
      ) : null}

      {/* sun or moon on the arc */}
      {w ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, transform: [{ translateX: tx }, { translateY: ty }], opacity: sunUp ? 1 : 0 }}>
          {body === 'sun' ? (
            <>
              <View style={[st.glow, { width: 110, height: 110, left: -55, top: -55, backgroundColor: sunCol, opacity: 0.18 }]} />
              <View style={[st.glow, { width: 54, height: 54, left: -27, top: -27, backgroundColor: sunCol, opacity: 0.35 }]} />
              <View style={[st.glow, { width: 24, height: 24, left: -12, top: -12, backgroundColor: mix(sunCol, '#ffffff', 0.55) }]} />
            </>
          ) : (
            <>
              <View style={[st.glow, { width: 60, height: 60, left: -30, top: -30, backgroundColor: '#e6e6ff', opacity: 0.16 }]} />
              <View style={[st.glow, { width: 20, height: 20, left: -10, top: -10, backgroundColor: '#f5efdc' }]} />
            </>
          )}
        </Animated.View>
      ) : null}
      {moonFree && w ? (
        <View style={{ position: 'absolute', left: w * 0.8, top: H * 0.16, opacity: Math.min(1, c.nt) }}>
          <View style={[st.glow, { width: 50, height: 50, left: -25, top: -25, backgroundColor: '#e6e6ff', opacity: 0.14 }]} />
          <View style={[st.glow, { width: 18, height: 18, left: -9, top: -9, backgroundColor: '#f5efdc' }]} />
          <View style={[st.glow, { width: 16, height: 16, left: -4, top: -12, backgroundColor: c.top }]} />
        </View>
      ) : null}

      {/* clouds */}
      {w ? [[0.12, 46, 0], [0.30, 34, 1]].map(([y, size, k]) => (
        <Loop key={k} on={moving} duration={k ? 95000 : 70000} render={(v) => (
          <Animated.View pointerEvents="none" style={{
            position: 'absolute', top: y * H + 20, left: 0, opacity: 0.8 * (1 - c.nt * 0.5),
            // drifts left to right and comes round again; the second cloud starts half-way across
            transform: [{ translateX: moving ? v.interpolate(k
              ? { inputRange: [0, 0.5, 0.5001, 1], outputRange: [w / 2 - size * 1.2, w + size * 2.4, -size * 2.4, w / 2 - size * 1.2] }
              : { inputRange: [0, 1], outputRange: [-size * 2.4, w + size * 2.4] }) : (k ? w * 0.62 : w * 0.18) }],
          }}>
            <Cloud size={size} color={c.cloud} />
          </Animated.View>
        )} />
      )) : null}

      {/* snow-capped mountains far away */}
      {w ? FAR_PEAKS.map(([x, hgt], i) => <Peak key={i} x={x * w} top={H * (0.64 - hgt)} base={H * 0.7} color={mix(c.far, c.hor, 0.3)} snow={hgt > 0.13 ? c.snow : null} k={1.9} />) : null}
      {w ? NEAR_PEAKS.map(([x, hgt], i) => <Peak key={`n${i}`} x={x * w} top={H * (0.66 - hgt)} base={H * 0.72} color={mix(c.far, c.near, 0.35)} k={2.4} />) : null}
      {/* rolling hills */}
      {w ? [[0.15, 0.62, 1.7], [0.62, 0.6, 1.9], [1.0, 0.64, 1.5]].map(([x, y, k], i) => (
        <View key={i} style={{ position: 'absolute', left: x * w - 90, top: y * H, width: 180, height: 180, borderRadius: 90, backgroundColor: c.hill, transform: [{ scaleX: k }] }} />
      )) : null}

      {/* the arc of the shift with its start and end times */}
      {working && w ? (
        <>
          {Array.from({ length: 15 }, (_, i) => { const [x, y] = onArc(i / 14); return <View key={i} style={{ position: 'absolute', left: x * w - 1.5, top: y * H - 1.5, width: 3, height: 3, borderRadius: 2, backgroundColor: ink, opacity: 0.35 }} />; })}
          <Text style={[st.tick, { color: ink, left: P0[0] * w - 4, top: P0[1] * H - 18 }]}>{hhmm(win.start)}</Text>
          <Text style={[st.tick, { color: ink, left: P2[0] * w - 26, top: P2[1] * H - 18 }]}>{hhmm(win.end)}</Text>
        </>
      ) : null}

      {/* lake */}
      <LinearGradient colors={[c.lakeTop, c.lakeBottom]} style={{ position: 'absolute', left: 0, right: 0, top: lakeY, height: fieldY - lakeY + 2 }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: lakeY, height: 1, backgroundColor: mix(c.hor, '#ffffff', 0.3), opacity: 0.5 }} />
      {sunUp && body === 'sun' && w && sx > 0.03 && sx < 0.97 ? (
        <LinearGradient colors={[sunCol, 'transparent']} style={{ position: 'absolute', left: sx * w - 6, top: lakeY + 1, width: 12, height: fieldY - lakeY - 2, opacity: 0.55 * (1 - alt * 0.5) }} />
      ) : null}

      {/* lanterns on the lake (team view): one per person, lit when they've checked in */}
      {lanterns && w ? (
        <Loop on={moving} duration={3200} from={0} to={1} render={(v) => (
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: moving ? v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -1.5, 0] }) : 0 }] }]}>
            {lanterns.map((lit, i) => {
              const n = lanterns.length; const x = ((i + 0.5) / n) * w; const y = lakeY + (fieldY - lakeY) * (0.35 + 0.3 * ((i * 37) % 10) / 10);
              return (
                <View key={i} style={{ position: 'absolute', left: x, top: y }}>
                  {lit ? <LinearGradient colors={['rgba(255,170,80,0.7)', 'rgba(255,170,80,0)']} style={{ position: 'absolute', left: -1.5, top: 3, width: 3, height: 12 }} /> : null}
                  {lit ? <View style={[st.glow, { width: 22, height: 22, left: -11, top: -11, backgroundColor: '#FFB04D', opacity: 0.35 }]} /> : null}
                  <View style={[st.glow, { width: 7, height: 8, left: -3.5, top: -4, backgroundColor: lit ? '#FFD48A' : 'rgba(30,26,24,0.75)' }]} />
                </View>
              );
            })}
          </Animated.View>
        )} />
      ) : null}

      {/* mustard field on the near shore */}
      <LinearGradient colors={[c.field, c.fieldLow]} style={{ position: 'absolute', left: 0, right: 0, top: fieldY, bottom: 0 }} />
      {w ? DOTS.map((d, i) => (
        <View key={i} style={{ position: 'absolute', left: d.x * w, top: fieldY + 3 + d.y * (H - fieldY - 4), width: d.s, height: d.s, borderRadius: 3, backgroundColor: mix(i % 3 ? '#F7D64A' : '#B9A12A', '#0a0d1c', c.nt * 0.7), opacity: 0.85 }} />
      )) : null}

      {/* staying late: golden hour */}
      {overtime > 0 ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FF9A3D', opacity: Math.min(0.22, overtime * 0.22) * (1 - c.nt) }]} /> : null}

      {/* a soft shade behind the words so they read at any hour */}
      <LinearGradient pointerEvents="none" colors={c.lightText ? ['rgba(10,8,20,0.38)', 'rgba(10,8,20,0)'] : ['rgba(255,253,248,0.5)', 'rgba(255,253,248,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: H * 0.55 }} />
      {typeof children === 'function' ? children(ink, c) : children}
    </View>
  );
}

const hhmm = (m) => { const v = ((Math.round(m) % 1440) + 1440) % 1440; return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };

function Cloud({ size, color }) {
  return (
    <View style={{ width: size * 2.4, height: size }}>
      <View style={{ position: 'absolute', left: 0, top: size * 0.45, width: size * 2.4, height: size * 0.5, borderRadius: size, backgroundColor: color }} />
      <View style={{ position: 'absolute', left: size * 0.35, top: size * 0.15, width: size * 0.8, height: size * 0.8, borderRadius: size, backgroundColor: color }} />
      <View style={{ position: 'absolute', left: size * 0.95, top: 0, width: size, height: size, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}

/** A mountain peak: a turned square, stretched sideways for gentle slopes; its lower half hides behind the hills. */
function Peak({ x, top, base, color, snow, k = 2 }) {
  const d = Math.max(20, (base - top) * 2); const s = d / Math.SQRT2;
  const tf = [{ scaleX: k }, { rotate: '45deg' }];
  const capW = d * 0.36 * k; const capH = d * 0.18;
  return (
    <>
      <View style={{ position: 'absolute', left: x - s / 2, top: top + d / 2 - s / 2, width: s, height: s, backgroundColor: color, transform: tf }} />
      {snow ? (
        <View style={{ position: 'absolute', left: x - capW / 2, top, width: capW, height: capH, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', left: capW / 2 - s / 2, top: d / 2 - s / 2, width: s, height: s, backgroundColor: snow, transform: tf }} />
        </View>
      ) : null}
    </>
  );
}

const st = StyleSheet.create({
  glow: { position: 'absolute', borderRadius: 999 },
  tick: { position: 'absolute', fontSize: 10, fontWeight: '700', opacity: 0.75 },
});

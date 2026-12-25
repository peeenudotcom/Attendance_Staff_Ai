import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Icon, T } from './index';
import { SkyScene, istNowMin, sunProgress } from './sky';

/**
 * A short celebration card over the screen after something important: check in ('in', 'late'), check out ('out'),
 * a leave request sent ('sent') or approved ('approved'). The sky at the top plays the moment (sunrise, sunset,
 * a paper plane, marigold petals). level 'simple' shows the same card without the moving parts.
 */
export function Moment({ visible, kind, title, lead, value, meta, countMinutes, win, dayState = 'idle', inAt, level = 'full', doneLabel, onDone }) {
  const { height: screenH } = useWindowDimensions();
  const full = level === 'full';
  const slide = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const words = useRef(new Animated.Value(0)).current;
  const dusk = useRef(new Animated.Value(0)).current;
  const [sunState, setSunState] = useState('in');
  const [count, setCount] = useState(null);

  const color = kind === 'late' ? T.amber : kind === 'sent' || kind === 'approved' ? T.blueInk : T.green;
  const icon = kind === 'sent' ? 'send' : 'check';
  const now = istNowMin();

  useEffect(() => {
    if (!visible) return undefined;
    slide.setValue(1); pop.setValue(0); halo.setValue(0); words.setValue(0); dusk.setValue(0);
    setSunState(kind === 'out' ? 'in' : dayState === 'done' ? 'done' : kind === 'in' || kind === 'late' ? 'in' : dayState);
    Animated.timing(slide, { toValue: 0, duration: 480, easing: Easing.bezier(0.32, 0.72, 0, 1), useNativeDriver: true }).start();
    const delay = full && (kind === 'in' || kind === 'late') ? 700 : 250; // let the sunrise show first
    const timers = [];
    timers.push(setTimeout(() => {
      Animated.spring(pop, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }).start();
      if (full) Animated.timing(halo, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      Animated.timing(words, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }, delay));
    if (kind === 'out') {
      timers.push(setTimeout(() => {
        setSunState('done'); // the sun sets…
        Animated.timing(dusk, { toValue: 1, duration: full ? 1800 : 1, useNativeDriver: true }).start(); // …and night comes
      }, full ? 500 : 0));
    }
    let listener;
    if (countMinutes != null) {
      const v = new Animated.Value(0);
      listener = v.addListener(({ value: m }) => setCount(Math.round(m)));
      Animated.timing(v, { toValue: countMinutes, duration: full ? 1100 : 1, delay: delay + 150, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
      timers.push(() => v.removeListener(listener));
    } else setCount(null);
    return () => timers.forEach((x) => (typeof x === 'function' ? x() : clearTimeout(x)));
  }, [visible, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const progress = useMemo(() => sunProgress({ now, state: sunState, inAt, win: win || { start: 540, end: 1080 } }), [sunState, now, inAt, win]);
  const shown = countMinutes != null && count != null ? `${Math.floor(count / 60)}h ${String(count % 60).padStart(2, '0')}m` : value;
  const rise = (y) => ({ opacity: words, transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [y, 0] }) }] });

  return (
    <Modal visible={!!visible} transparent animationType="fade" onRequestClose={onDone}>
      <View style={st.scrim}>
        <Animated.View style={[st.card, { transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [0, screenH] }) }] }]}>
          <View style={{ height: 150 }}>
            <SkyScene height={150} hour={now / 60} win={win || { start: 540, end: 1080, night: false }} state={sunState} progress={progress}
              rise={full && (kind === 'in' || kind === 'late')} level={level} rounded={26} />
            {kind === 'out' ? (
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: dusk.interpolate({ inputRange: [0, 1], outputRange: [0, 0.75] }) }]}>
                <LinearGradient colors={['#0c1230', '#2c2350', 'rgba(60,40,70,0.4)']} style={[StyleSheet.absoluteFill, { borderTopLeftRadius: 26, borderTopRightRadius: 26 }]} />
              </Animated.View>
            ) : null}
            {kind === 'sent' && full ? <PaperPlane /> : null}
          </View>

          <View style={st.badgeWrap}>
            {full ? <Animated.View style={[st.halo, { borderColor: color, opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.8] }) }] }]} /> : null}
            <Animated.View style={[st.badge, { borderColor: color, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: pop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }) }]}>
              <Icon name={icon} size={30} color={color} />
            </Animated.View>
          </View>

          <View style={{ paddingHorizontal: 22, paddingBottom: 22 }}>
            <Animated.Text style={[st.title, rise(10)]}>{title}</Animated.Text>
            {lead ? <Animated.Text style={[st.lead, rise(12)]}>{lead}</Animated.Text> : null}
            {shown || meta ? (
              <Animated.View style={[st.stat, rise(14)]}>
                {shown ? <Text style={st.value}>{shown}</Text> : null}
                {meta ? <Text style={st.meta}>{meta}</Text> : null}
              </Animated.View>
            ) : null}
            <Button title={doneLabel} onPress={onDone} style={{ marginTop: 6 }} />
          </View>
        </Animated.View>
        {kind === 'approved' && full && visible ? <Petals height={screenH} /> : null}
      </View>
    </Modal>
  );
}

/** A paper plane flying across the sky to the manager. */
function PaperPlane() {
  const v = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(); }, [v]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? (
        <Animated.View style={{
          position: 'absolute', left: 0, top: 0,
          opacity: v.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [10, w * 0.5, w + 30] }) },
            { translateY: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [115, 70, 10] }) },
            { rotate: '-18deg' },
          ],
        }}>
          <Icon name="send" size={26} color="#FFFFFF" />
        </Animated.View>
      ) : null}
    </View>
  );
}

const PETAL_COLORS = ['#F5A623', '#F7C548', '#E8892E', '#FFD36B', '#F28C28'];
/** Marigold petals falling over the screen (leave approved). */
function Petals({ height }) {
  const { width } = useWindowDimensions();
  const petals = useMemo(() => Array.from({ length: 26 }, (_, i) => ({
    x: Math.random() * width, dx: Math.random() * 120 - 60, r: Math.random() * 540 - 270,
    delay: 250 + Math.random() * 700, dur: 1800 + Math.random() * 1400, c: PETAL_COLORS[i % 5], v: new Animated.Value(0),
  })), [width]);
  useEffect(() => {
    petals.forEach((p) => Animated.timing(p.v, { toValue: 1, duration: p.dur, delay: p.delay, easing: Easing.bezier(0.25, 0.6, 0.4, 1), useNativeDriver: true }).start());
  }, [petals]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {petals.map((p, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', left: p.x, top: -20, width: 11, height: 15, backgroundColor: p.c,
          borderTopLeftRadius: 11, borderTopRightRadius: 11, borderBottomRightRadius: 11,
          opacity: p.v.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, height + 40] }) },
            { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
            { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.r}deg`] }) },
          ],
        }} />
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(20,16,10,0.35)', justifyContent: 'flex-end', padding: 10 },
  card: { backgroundColor: T.bg, borderRadius: 26, overflow: 'hidden', ...T.shadow },
  badgeWrap: { alignItems: 'center', marginTop: -36, height: 76, justifyContent: 'center' },
  badge: { width: 72, height: 72, borderRadius: 36, borderWidth: 3, backgroundColor: T.bg, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 72, height: 72, borderRadius: 36, borderWidth: 2 },
  title: { fontSize: 23, fontWeight: '800', color: T.text, textAlign: 'center', marginTop: 6, letterSpacing: -0.3 },
  lead: { fontSize: 15, color: T.textMuted, textAlign: 'center', marginTop: 4 },
  stat: { backgroundColor: T.surface, borderRadius: 18, padding: 12, marginTop: 14, marginBottom: 12, alignItems: 'center' },
  value: { fontSize: 28, fontWeight: '800', color: T.text, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  meta: { fontSize: 13, color: T.textMuted, marginTop: 2, textAlign: 'center' },
});

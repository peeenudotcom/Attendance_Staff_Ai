import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button, Icon, T } from './index';
import { useReduceMotion } from '../services/motion';

/**
 * A short card that slides up after something important: check in ('in', 'late'), check out ('out'), leave sent
 * ('sent') or leave approved ('approved'). The tick pops in, hours count up, a paper plane flies off (sent) or
 * marigold petals fall (approved). Phones with "Reduce motion" get the card without the moving parts.
 */
export function Moment({ visible, kind, title, lead, value, meta, countMinutes, doneLabel, onDone }) {
  const { height: screenH } = useWindowDimensions();
  const reduce = useReduceMotion();
  const slide = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const words = useRef(new Animated.Value(0)).current;
  const [count, setCount] = useState(null);

  const tone = kind === 'late' ? [T.amber, T.amberSoft] : kind === 'sent' || kind === 'approved' ? [T.blueInk, T.blueSoft] : [T.green, T.greenSoft];
  const icon = kind === 'sent' ? 'send' : 'check';

  useEffect(() => {
    if (!visible) return undefined;
    slide.setValue(1); pop.setValue(0); halo.setValue(0); words.setValue(0);
    Animated.timing(slide, { toValue: 0, duration: reduce ? 1 : 420, easing: Easing.bezier(0.32, 0.72, 0, 1), useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.spring(pop, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }).start();
      if (!reduce) Animated.timing(halo, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      Animated.timing(words, { toValue: 1, duration: reduce ? 1 : 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }, reduce ? 0 : 220);
    let v; let id;
    if (countMinutes != null) {
      v = new Animated.Value(0);
      id = v.addListener(({ value: m }) => setCount(Math.round(m)));
      Animated.timing(v, { toValue: countMinutes, duration: reduce ? 1 : 1000, delay: reduce ? 0 : 350, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    } else setCount(null);
    return () => { clearTimeout(timer); if (v) v.removeListener(id); };
  }, [visible, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = countMinutes != null && count != null ? `${Math.floor(count / 60)}h ${String(count % 60).padStart(2, '0')}m` : value;
  const rise = (y) => ({ opacity: words, transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [y, 0] }) }] });

  return (
    <Modal visible={!!visible} transparent animationType="fade" onRequestClose={onDone}>
      <View style={st.scrim}>
        <Animated.View style={[st.card, { transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [0, screenH] }) }] }]}>
          <View style={[st.top, { backgroundColor: tone[1] }]}>
            {!reduce ? <Animated.View style={[st.halo, { borderColor: tone[0], opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }] }]} /> : null}
            <Animated.View style={[st.badge, { borderColor: tone[0], transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }], opacity: pop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }) }]}>
              <Icon name={icon} size={30} color={tone[0]} />
            </Animated.View>
            {kind === 'sent' && !reduce && visible ? <PaperPlane color={tone[0]} /> : null}
          </View>
          <View style={{ padding: 22, paddingTop: 16 }}>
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
        {kind === 'approved' && !reduce && visible ? <Petals height={screenH} /> : null}
      </View>
    </Modal>
  );
}

/** A paper plane flying off to the manager. */
function PaperPlane({ color }) {
  const v = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 1400, delay: 250, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(); }, [v]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? (
        <Animated.View style={{
          position: 'absolute', left: 0, top: 0,
          opacity: v.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [w * 0.5 - 12, w * 0.72, w + 30] }) },
            { translateY: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [56, 30, -20] }) },
            { rotate: '-15deg' },
          ],
        }}>
          <Icon name="send" size={24} color={color} />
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

/** A soft ring that breathes out from the Check In / Check Out button, so it's clear what to tap. */
export function Pulse({ active = true, color = T.green, radius = 14, children, style }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  const on = active && !reduce;
  useEffect(() => {
    if (!on) { v.setValue(0); return undefined; }
    const a = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.delay(900),
    ]));
    a.start();
    return () => a.stop();
  }, [on, v]);
  return (
    <View style={style}>
      {on ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, {
          borderRadius: radius, borderWidth: 2, borderColor: color,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
          transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }, { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
        }]} />
      ) : null}
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(20,16,10,0.35)', justifyContent: 'flex-end', padding: 10 },
  card: { backgroundColor: T.bg, borderRadius: 26, overflow: 'hidden', ...T.shadow },
  top: { height: 120, alignItems: 'center', justifyContent: 'center' },
  badge: { width: 72, height: 72, borderRadius: 36, borderWidth: 3, backgroundColor: T.bg, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 72, height: 72, borderRadius: 36, borderWidth: 2 },
  title: { fontSize: 23, fontWeight: '800', color: T.text, textAlign: 'center', letterSpacing: -0.3 },
  lead: { fontSize: 15, color: T.textMuted, textAlign: 'center', marginTop: 4 },
  stat: { backgroundColor: T.surface, borderRadius: 18, padding: 12, marginTop: 14, marginBottom: 12, alignItems: 'center' },
  value: { fontSize: 28, fontWeight: '800', color: T.text, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  meta: { fontSize: 13, color: T.textMuted, marginTop: 2, textAlign: 'center' },
});

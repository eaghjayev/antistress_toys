// Click board: a fidget-cube board of switches, rockers, a big button, keys, a dial, a joystick and a slider.
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTouches, type Touch } from '../components/Stage';
import { Screen, TopBar, styles as ui } from '../components/ui';
import { haptic, tick } from '../lib/haptics';
import { play, preload } from '../lib/sound';
import { get, set } from '../lib/store';
import { font, screens, shadow } from '../theme';

const T = screens.board;
const COLORS = ['#F06A97', '#FFC145', '#4FA8F0', '#4FC3A1', '#8C7CF8'];

function Cell({ span, label, children }: { span: 2 | 3 | 6; label?: string; children: ReactNode }) {
  return (
    <View style={[s.cell, shadow, { width: span === 6 ? '100%' : span === 3 ? '48.5%' : '31.3%' }]}>
      {children}
      {label ? <Text style={s.small}>{label}</Text> : null}
    </View>
  );
}

function Toggle({ color, onFlip, n }: { color: string; onFlip: () => void; n: number }) {
  const [on, setOn] = useState(false);
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(x, { toValue: on ? 30 : 0, useNativeDriver: true, speed: 30, bounciness: 12 }).start(); }, [on, x]);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={'Switch ' + n} accessibilityState={{ checked: on }}
      onPress={() => { setOn(v => !v); play('click'); haptic(); onFlip(); }} style={{ alignItems: 'center', gap: 8 }}>
      <View style={[s.lamp, on && { backgroundColor: color, shadowColor: color, shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } }]} />
      <View style={[s.track, on && { backgroundColor: color }]}>
        <Animated.View style={[s.knob, { transform: [{ translateX: x }] }]} />
      </View>
    </Pressable>
  );
}

function Rocker({ color, onFlip, n }: { color: string; onFlip: () => void; n: number }) {
  const [on, setOn] = useState(false);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={'Rocker switch ' + n} accessibilityState={{ checked: on }}
      onPress={() => { setOn(v => !v); play('rocker'); haptic(true); onFlip(); }}
      style={[s.rocker, on && { borderColor: color }]}>
      <LinearGradient colors={on ? ['#3A3F4E', '#5A6072'] : ['#5A6072', '#3A3F4E']} style={[s.rockerIn, { transform: [{ perspective: 200 }, { rotateX: on ? '-14deg' : '14deg' }] }]}>
        <Text style={s.rockT}>I</Text><Text style={s.rockT}>O</Text>
      </LinearGradient>
    </Pressable>
  );
}

function Arcade({ onHit }: { onHit: () => void }) {
  const [down, setDown] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Big button"
      onPressIn={() => { setDown(true); play('bigbtn'); haptic(true); onHit(); }} onPressOut={() => { setDown(false); play('keyup'); }}
      style={{ width: 86, height: 94 }}>
      <View style={[s.arcadeBase]} />
      <View style={{ position: 'absolute', top: down ? 6 : 0 }}>
        <Svg width={86} height={86}>
          <Defs><RadialGradient id="ab" cx="40%" cy="35%" r="65%"><Stop offset="0" stopColor="#FF8A80" /><Stop offset="0.6" stopColor="#E8403A" /><Stop offset="1" stopColor="#B0241F" /></RadialGradient></Defs>
          <Circle cx={43} cy={43} r={43} fill="url(#ab)" />
        </Svg>
      </View>
    </Pressable>
  );
}

function Key({ label, flex, onHit }: { label: string; flex?: boolean; onHit: () => void }) {
  const [down, setDown] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      onPressIn={() => { setDown(true); play('keydown'); haptic(); onHit(); }} onPressOut={() => { setDown(false); play('keyup', 0.7); }}
      style={[{ height: 60 }, flex ? { flex: 1 } : { minWidth: 58 }]}>
      <View style={[s.keyBase, flex ? { left: 0, right: 0 } : { width: '100%' }]} />
      <LinearGradient colors={['#FFFFFF', '#E9E4DC']} style={[s.key, { top: down ? 4 : 0 }]}>
        <Text style={s.keyT}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

function Dial({ onDetent, lock }: { onDetent: () => void; lock: (b: boolean) => void }) {
  const [rot, setRot] = useState(0);
  const g = useRef({ last: null as null | number, rot: 0, det: 0 }).current;
  const ang = (t: Touch) => Math.atan2(t.y - 46, t.x - 46) * 180 / Math.PI;
  const gesture = useTouches({
    onDown: ts => { g.last = ang(ts[0]); lock(true); },
    onMove: all => {
      if (g.last === null || !all[0]) return;
      const a = ang(all[0]); let x = a - g.last; if (x > 180) x -= 360; if (x < -180) x += 360; g.last = a; g.rot += x; setRot(g.rot);
      const nd = Math.round(g.rot / 20); if (nd !== g.det) { g.det = nd; play('tick'); tick(); onDetent(); }
    },
    onUp: (_, all) => { if (!all.length) { g.last = null; lock(false); } }
  });
  return (
    <GestureDetector gesture={gesture}>
      <View style={{ width: 92, height: 92 }} accessibilityRole="adjustable" accessibilityLabel="Dial">
        <View style={[s.dial, { transform: [{ rotate: rot + 'deg' }] }]}>
          <Svg width={92} height={92} style={StyleSheet.absoluteFill}>
            <Defs><RadialGradient id="dg" cx="40%" cy="35%" r="70%"><Stop offset="0" stopColor="#FFFFFF" /><Stop offset="1" stopColor="#E6E1D8" /></RadialGradient></Defs>
            <Circle cx={46} cy={46} r={46} fill="url(#dg)" />
            <Rect x={43} y={8} width={6} height={20} rx={3} fill="#E08A2E" />
          </Svg>
        </View>
      </View>
    </GestureDetector>
  );
}

function Joystick({ onDir, lock }: { onDir: () => void; lock: (b: boolean) => void }) {
  const pos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const g = useRef({ on: false, dir: -1 }).current;
  const move = (t: Touch) => {
    let dx = t.x - 55, dy = t.y - 55; const n = Math.hypot(dx, dy), m = 34;
    if (n > m) { dx *= m / n; dy *= m / n; }
    pos.setValue({ x: dx, y: dy });
    const nd = n > 20 ? Math.round(Math.atan2(dy, dx) / (Math.PI / 4) + 8) % 8 : -1;
    if (nd !== g.dir) { g.dir = nd; if (nd >= 0) { play('tick'); tick(); onDir(); } }
  };
  const gesture = useTouches({
    onDown: ts => { g.on = true; lock(true); pos.stopAnimation(); move(ts[0]); },
    onMove: all => { if (g.on && all[0]) move(all[0]); },
    onUp: (_, all) => {
      if (all.length || !g.on) return;
      g.on = false; g.dir = -1; lock(false);
      Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: true, speed: 30, bounciness: 8 }).start();
      play('thunk'); haptic();
    }
  });
  return (
    <GestureDetector gesture={gesture}>
      <View style={s.joy} accessibilityLabel="Joystick">
        <Animated.View style={[s.joyKnob, { transform: pos.getTranslateTransform() }]}>
          <Svg width={48} height={48}>
            <Defs><RadialGradient id="jk" cx="40%" cy="35%" r="70%"><Stop offset="0" stopColor="#FF9E5E" /><Stop offset="1" stopColor="#E0603A" /></RadialGradient></Defs>
            <Circle cx={24} cy={24} r={24} fill="url(#jk)" />
          </Svg>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function Slider({ onNotch, lock }: { onNotch: () => void; lock: (b: boolean) => void }) {
  const [w, setW] = useState(0);
  const [x, setX] = useState(14);
  const g = useRef({ notch: 0 }).current;
  const setPos = (t: Touch) => {
    if (!w) return;
    const nx = Math.max(14, Math.min(w - 14, t.x)); setX(nx);
    const n = Math.round((nx - 14) / (w - 28) * 10);
    if (n !== g.notch) { g.notch = n; play('tick'); tick(); onNotch(); }
  };
  const gesture = useTouches({
    onDown: ts => { lock(true); setPos(ts[0]); },
    onMove: all => { if (all[0]) setPos(all[0]); },
    onUp: (_, all) => { if (!all.length) lock(false); }
  });
  return (
    <GestureDetector gesture={gesture}>
      <View style={{ width: '100%', height: 44 }} onLayout={e => setW(e.nativeEvent.layout.width)} accessibilityRole="adjustable" accessibilityLabel="Slider">
        <View style={s.sTrack}>
          {Array.from({ length: 11 }, (_, i) => <View key={i} style={[s.notch, { left: (i / 10) * (w - 28) - 1 }]} />)}
        </View>
        <View style={[s.thumb, { left: x - 18 }]} />
      </View>
    </GestureDetector>
  );
}

export default function Board() {
  const [clicks, setClicks] = useState<number>(get('board-clicks', 0));
  const [scroll, setScroll] = useState(true);
  const ref = useRef(clicks);
  useEffect(() => {
    preload(['click', 'rocker', 'keydown', 'keyup', 'bigbtn', 'tick', 'thunk']);
    const counter = ref;
    return () => set('board-clicks', counter.current);
  }, []);
  const count = () => { ref.current++; setClicks(ref.current); if (ref.current % 10 === 0) set('board-clicks', ref.current); };
  const lock = (b: boolean) => setScroll(!b);

  return (
    <Screen bg={T.bg}>
      <TopBar title="Click board" />
      <View style={{ alignItems: 'center', paddingTop: 8 }}>
        <Text style={[ui.big, { fontSize: 38, lineHeight: 44 }]}>{clicks}</Text>
        <Text style={[ui.sub, { color: T.note }]}>clicks</Text>
      </View>
      <ScrollView scrollEnabled={scroll} contentContainerStyle={s.grid}>
        {[0, 1, 2].map(i => <Cell key={'t' + i} span={2}><Toggle n={i + 1} color={COLORS[i]} onFlip={count} /></Cell>)}
        {[0, 1].map(i => <Cell key={'r' + i} span={2}><Rocker n={i + 1} color={COLORS[3 + i]} onFlip={count} /></Cell>)}
        <Cell span={2}><Arcade onHit={count} /></Cell>
        <Cell span={6} label="Clicky keys">
          <View style={{ flexDirection: 'row', gap: 8, width: '100%' }}>
            {['Esc', 'Ctrl', 'Space', 'Enter'].map(k => <Key key={k} label={k} flex={k === 'Space'} onHit={count} />)}
          </View>
        </Cell>
        <Cell span={3} label="Dial"><Dial onDetent={count} lock={lock} /></Cell>
        <Cell span={3} label="Joystick"><Joystick onDir={count} lock={lock} /></Cell>
        <Cell span={6} label="Slider"><Slider onNotch={count} lock={lock} /></Cell>
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 16, paddingBottom: 24, justifyContent: 'space-between' },
  cell: { backgroundColor: '#fff', borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 6, minHeight: 104 },
  small: { fontFamily: font.heavy, fontSize: 11, color: '#9A7A55' },
  lamp: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#E6E1D8' },
  track: { width: 72, height: 42, borderRadius: 21, padding: 4, backgroundColor: '#E6E1D8' },
  knob: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 2 } },
  rocker: { width: 64, height: 84, borderRadius: 12, backgroundColor: '#3A3F4E', padding: 5, borderWidth: 3, borderColor: 'transparent' },
  rockerIn: { flex: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'space-around' },
  rockT: { color: '#fff', fontFamily: font.black, fontSize: 16 },
  arcadeBase: { position: 'absolute', top: 8, width: 86, height: 86, borderRadius: 43, backgroundColor: '#8E1B17' },
  keyBase: { position: 'absolute', top: 5, height: 54, borderRadius: 10, backgroundColor: '#CFC6B8' },
  key: { position: 'absolute', left: 0, right: 0, height: 54, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  keyT: { fontFamily: font.heavy, fontSize: 13, color: '#5A4A35' },
  dial: { width: 92, height: 92, borderRadius: 46, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 5, shadowOffset: { width: 0, height: 4 } },
  joy: { width: 110, height: 110, borderRadius: 55, backgroundColor: '#3A3F50', alignItems: 'center', justifyContent: 'center' },
  joyKnob: { width: 48, height: 48, borderRadius: 24, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 4, shadowOffset: { width: 0, height: 4 } },
  sTrack: { position: 'absolute', left: 14, right: 14, top: 19, height: 6, borderRadius: 3, backgroundColor: '#E6E1D8' },
  notch: { position: 'absolute', top: 0, width: 2, height: 6, backgroundColor: '#CDBFAA' },
  thumb: { position: 'absolute', top: 4, width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', borderWidth: 3, borderColor: '#E08A2E', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 3, shadowOffset: { width: 0, height: 2 } }
});

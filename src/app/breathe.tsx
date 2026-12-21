// Breathe: calm, box and 4-7-8 patterns; 1, 3 or 5 minute sessions; rain or ocean sound; streaks.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Stage } from '../components/Stage';
import { Chip, Chips, Cta, Note, Screen, Seg, TopBar, styles as ui } from '../components/ui';
import { blurred, fill, path, radial, shaded, stroke, type SkCanvas } from '../lib/draw';
import { haptic, success } from '../lib/haptics';
import { loop, play, preload, type Loop, type SoundName } from '../lib/sound';
import { get, set } from '../lib/store';
import { font, screens } from '../theme';
import { Skia } from '@shopify/react-native-skia';

const T = screens.breathe;
type Phase = [string, number, number, number];
const PATTERNS: { id: string; name: string; ph: Phase[] }[] = [
  { id: 'calm', name: 'Calm 4·4·6', ph: [['Breathe in', 4, 0.55, 1], ['Hold', 4, 1, 1], ['Breathe out', 6, 1, 0.55]] },
  { id: 'box', name: 'Box 4·4·4·4', ph: [['Breathe in', 4, 0.55, 1], ['Hold', 4, 1, 1], ['Breathe out', 4, 1, 0.55], ['Hold', 4, 0.55, 0.55]] },
  { id: '478', name: 'Relax 4·7·8', ph: [['Breathe in', 4, 0.55, 1], ['Hold', 7, 1, 1], ['Breathe out', 8, 1, 0.55]] }
];
const LENS = [1, 3, 5];
const BELLS: SoundName[] = ['bell_g4', 'bell_c5', 'bell_e4', 'bell_a4'];
type Snd = 'off' | 'rain' | 'ocean';
type St = { pat: string; len: number; sound: Snd; sessions: number; streak: number; last: string };
const ease = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2;
const dayKey = (d: Date) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();

export default function Breathe() {
  const st = useRef(get<St>('breathe', { pat: 'calm', len: 3, sound: 'off', sessions: 0, streak: 0, last: '' })).current;
  const [, force] = useState(0);
  const save = () => { set('breathe', st); force(n => n + 1); };
  const g = useRef({ running: false, t: 0, phase: -1, scale: 0.55, prog: 0 }).current;
  const [label, setLabel] = useState({ a: 'Ready', b: 'Tap start' });
  const [running, setRunning] = useState(false);
  const amb = useRef<Loop | null>(null);
  const pat = PATTERNS.find(p => p.id === st.pat) ?? PATTERNS[0];

  useEffect(() => { preload([...BELLS, 'arp']); return () => amb.current?.stop(); }, []);

  function startAmb() {
    amb.current?.stop(); amb.current = null;
    if (st.sound === 'off') return;
    amb.current = loop(st.sound);
    amb.current.set(st.sound === 'rain' ? 0.55 : 0.7);
  }
  function stop(done: boolean) {
    g.running = false; g.t = 0; g.phase = -1; g.scale = 0.55; g.prog = 0; setRunning(false);
    amb.current?.fade(1200);
    if (done) {
      const today = new Date(), k = dayKey(today), y = new Date(today); y.setDate(y.getDate() - 1);
      if (st.last !== k) { st.streak = st.last === dayKey(y) ? st.streak + 1 : 1; st.last = k; }
      st.sessions++; save();
      setLabel({ a: 'Well done', b: st.streak + '-day streak' });
      play('arp'); success();
    } else setLabel({ a: 'Ready', b: 'Tap start' });
  }

  function draw(c: SkCanvas, w: number, h: number, dt: number) {
    if (g.running) {
      const P = pat.ph, cyc = P.reduce((a, x) => a + x[1], 0), total = st.len * 60;
      g.t += dt;
      if (g.t >= total) stop(true);
      else {
        g.prog = g.t / total;
        let cc = g.t % cyc, i = 0; while (cc >= P[i][1]) { cc -= P[i][1]; i++; }
        const [lab, dur, s0, s1] = P[i];
        g.scale = s0 + (s1 - s0) * ease(cc / dur);
        if (i !== g.phase) { g.phase = i; play(BELLS[i] ?? 'bell_g4', 0.8); haptic(); }
        const L = String(Math.ceil(dur - cc));
        setLabel(v => (v.a === lab && v.b === L ? v : { a: lab, b: L }));
      }
    }
    const R = Math.min(160, w * 0.4, h * 0.45), cx = w / 2, cy = h / 2;
    c.drawCircle(cx, cy, R * 0.94, stroke('#DCD2FF', R * 0.05));
    if (g.prog > 0) {
      const p = path(); p.addArc(Skia.XYWHRect(cx - R * 0.94, cy - R * 0.94, R * 1.88, R * 1.88), -90, 360 * g.prog);
      c.drawPath(p.build(), stroke(T.accent, R * 0.05));
    }
    const r = R * 0.84 * g.scale;
    c.drawCircle(cx, cy + r * 0.25, r * 0.95, blurred(fill('#6B4FD8', 0.3), r * 0.25));
    c.drawCircle(cx, cy, r, shaded(radial(cx - r * 0.24, cy - r * 0.36, r * 1.3, ['#8A72EC', '#6248D6', '#4329A8'], [0, 0.5, 1])));
  }

  return (
    <Screen bg={T.bg}>
      <TopBar title="Breathe" />
      <Chips>{PATTERNS.map(p => <Chip key={p.id} label={p.name} on={p.id === st.pat} onPress={() => { if (!running) { st.pat = p.id; save(); } }} />)}</Chips>
      <Chips style={{ marginTop: -4 }}>{LENS.map(n => <Chip key={n} label={n + ' min'} on={n === st.len} onPress={() => { if (!running) { st.len = n; save(); } }} />)}</Chips>
      <Stage draw={draw}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={s.a} accessibilityLiveRegion="polite">{label.a}</Text>
          <Text style={s.b}>{label.b}</Text>
        </View>
      </Stage>
      <View style={ui.foot}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[ui.sub, { color: '#4B3A9E' }]}>Sound</Text>
          <Seg<Snd> items={[['off', 'Off'], ['rain', 'Rain'], ['ocean', 'Ocean']]} value={st.sound}
            onChange={v => { st.sound = v; save(); if (g.running) startAmb(); }} />
        </View>
        <Cta label={running ? 'Stop' : 'Start'} color={T.accent} onPress={() => {
          if (g.running) stop(false);
          else { g.running = true; g.t = 0; g.phase = -1; setRunning(true); startAmb(); }
        }} />
        <Note color={T.note}>{st.sessions} sessions done · {st.streak}-day streak</Note>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  a: { fontFamily: font.black, fontSize: 28, color: '#fff', textShadowColor: 'rgba(40,20,120,.35)', textShadowRadius: 8 },
  b: { fontFamily: font.heavy, fontSize: 20, color: '#fff', textShadowColor: 'rgba(40,20,120,.35)', textShadowRadius: 8 }
});

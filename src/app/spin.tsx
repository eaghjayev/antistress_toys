// Spinner: drag around it and let go. Skins unlock with total spins; top five spins are kept.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Stage, type Touch } from '../components/Stage';
import { Chip, Chips, Cta, Note, Screen, Sheet, TopBar, styles as ui } from '../components/ui';
import { blurred, clamp, fill, linear, rotate, stroke, type SkCanvas } from '../lib/draw';
import { haptic, success } from '../lib/haptics';
import { loop, play, preload, type Loop } from '../lib/sound';
import { get, set } from '../lib/store';
import { font, ink, screens, shadow } from '../theme';

const SKINS = [
  { id: 'classic', name: 'Classic', need: 0, glide: 0.72, hum: 1 },
  { id: 'metal', name: 'Metal', need: 50, glide: 0.8, hum: 1.5 },
  { id: 'glow', name: 'Glow', need: 250, glide: 0.82, hum: 0.8 },
  { id: 'rainbow', name: 'Rainbow', need: 1000, glide: 0.86, hum: 1.2 }
] as const;
type SkinId = (typeof SKINS)[number]['id'];
type Rec = { rpm: number; when: string; skin: string };
type St = { total: number; skin: SkinId; top: Rec[] };

const ARMS: [number, number][] = [[0, -88], [76.2, 44], [-76.2, 44]];

function hsl(h: number, s: number, l: number) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hx = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return '#' + hx(f(0)) + hx(f(8)) + hx(f(4));
}

function drawSpinner(c: SkCanvas, skin: SkinId, angle: number, hue: number) {
  const P = {
    classic: { ao: '#3F6FE0', ai: '#5B86EE', rg: '#E8EEFF', rgs: '#2C55B8', bb: '#B9C9F2', cp: '#FFC145', cr: '#FFFFFF', crs: '#2C55B8' },
    metal: { ao: '#8C96A6', ai: '#C9D0DA', rg: '#F4F6F8', rgs: '#5E6672', bb: '#9AA3AF', cp: '#D7DCE2', cr: '#EEF1F4', crs: '#5E6672' },
    glow: { ao: '#0B1A33', ai: '#13294F', rg: '#0B1A33', rgs: '#4FF0FF', bb: '#4FF0FF', cp: '#FF4FD8', cr: '#0B1A33', crs: '#4FF0FF' },
    rainbow: { ao: '#F06A97', ai: '#B8F0DA', rg: '#FFFFFF', rgs: '#7A3FD0', bb: '#FFD23F', cp: '#FFFFFF', cr: '#FFFFFF', crs: '#7A3FD0' }
  }[skin];
  c.save(); rotate(c, angle * Math.PI / 180);
  const arms = (pick: () => ReturnType<typeof stroke>) => { for (const [x, y] of ARMS) c.drawLine(0, 0, x, y, pick()); };
  if (skin === 'glow') arms(() => blurred(stroke('#4FF0FF', 104, 0.55), 12));
  // outer arms
  if (skin === 'metal' || skin === 'rainbow') {
    const cs = skin === 'metal' ? ['#E9EDF2', '#8C96A6', '#B8C0CC', '#5E6672'] : [0, 72, 144, 216, 288].map(k => hsl(k + hue, 80, 66));
    const pos = skin === 'metal' ? [0, 0.45, 0.55, 1] : null;
    arms(() => { const p = stroke('#000', 96); p.setShader(linear(-120, -120, 120, 120, cs, pos)); return p; });
    const cs2 = skin === 'metal' ? ['#F6F8FA', '#9AA3AF'] : [0, 120, 240].map(k => hsl(k + hue + 40, 80, 85));
    arms(() => { const p = stroke('#000', 72); p.setShader(linear(120, -120, -120, 120, cs2)); return p; });
  } else {
    arms(() => stroke(P.ao, 96));
    arms(() => stroke(P.ai, 72));
  }
  for (const [x, y] of ARMS) { c.drawCircle(x, y, 28, fill(P.rg)); c.drawCircle(x, y, 28, stroke(P.rgs, 5)); c.drawCircle(x, y, 12, fill(P.bb)); }
  c.drawCircle(0, 0, 38, fill(P.cr)); c.drawCircle(0, 0, 38, stroke(P.crs, 5));
  c.drawCircle(0, 0, 22, fill(P.cp));
  c.drawCircle(-7, -7, 6, fill('#FFFFFF', 0.5));
  if (skin === 'glow') { for (const [x, y] of ARMS) c.drawCircle(x, y, 14, blurred(fill('#4FF0FF', 0.6), 6)); c.drawCircle(0, 0, 24, blurred(fill('#FF4FD8', 0.5), 8)); }
  c.restore();
}

export default function Spin() {
  const st = useRef(get<St>('spin', { total: 0, skin: 'classic', top: [] })).current;
  const g = useRef({ a: 0, v: 0, total: st.total * 360, drag: null as null | { id: number; last: number; t: number }, peak: 0, cx: 0, cy: 0, lastSpins: st.total, shownAt: 0 }).current;
  const [skin, setSkin] = useState<SkinId>(SKINS.some(s => s.id === st.skin) ? st.skin : 'classic');
  const skinRef = useRef(skin); skinRef.current = skin;
  const [view, setView] = useState({ rpm: 0, spins: st.total, best: st.top[0]?.rpm ?? 0 });
  const [note, setNote] = useState('Drag around the spinner and let go. Spin more to unlock new skins.');
  const [sheet, setSheet] = useState(false);
  const hum = useRef<Loop | null>(null);
  const S = SKINS.find(s => s.id === skin)!;
  const dark = skin === 'glow';
  const T = dark ? screens.spinDark : screens.spin;

  const save = () => { st.total = Math.floor(g.total / 360); st.skin = skinRef.current; set('spin', st); };
  useEffect(() => {
    preload(['click', 'unlock']);
    hum.current = loop('hum');
    return () => { hum.current?.stop(); save(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function record(rpm: number) {
    if (rpm < 30) return;
    const when = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    st.top.push({ rpm, when, skin: S.name }); st.top.sort((x, y) => y.rpm - x.rpm); st.top = st.top.slice(0, 5); save();
  }

  const angleOf = (t: Touch) => Math.atan2(t.y - g.cy, t.x - g.cx) * 180 / Math.PI;
  function onDown(ts: Touch[]) {
    if (g.drag) return;
    const t = ts[0];
    g.drag = { id: t.id, last: angleOf(t), t: performance.now() }; g.v = 0; g.peak = 0; haptic();
  }
  function onMove(all: Touch[]) {
    const t = g.drag && all.find(x => x.id === g.drag!.id);
    if (!t || !g.drag) return;
    const x = angleOf(t);
    let d = x - g.drag.last; if (d > 180) d -= 360; if (d < -180) d += 360;
    const now = performance.now(), dt = Math.max(4, now - g.drag.t);
    g.v = g.v * 0.5 + (d / dt * 1000) * 0.5; g.a += d; g.total += Math.abs(d); g.drag.last = x; g.drag.t = now;
  }
  function onUp(ts: Touch[]) {
    if (!g.drag || !ts.some(t => t.id === g.drag!.id)) return;
    if (performance.now() - g.drag.t > 120) g.v = 0;
    g.v = clamp(g.v * 1.45, -6000, 6000); g.drag = null;
    if (Math.abs(g.v) > 400) haptic(true);
  }

  function draw(c: SkCanvas, w: number, h: number, dt: number) {
    if (!g.drag) {
      g.a += g.v * dt; g.total += Math.abs(g.v * dt); g.v *= Math.pow(S.glide, dt);
      if (Math.abs(g.v) < 4) { if (g.v !== 0 && g.peak) { record(g.peak); g.peak = 0; } g.v = 0; }
    }
    g.a %= 360;
    const rpm = Math.round(Math.abs(g.v) / 6); if (rpm > g.peak) g.peak = rpm;
    hum.current?.set(rpm > 3 ? Math.min(0.55, rpm / 900) : 0, clamp((0.55 + rpm / 700) * S.hum, 0.4, 2));
    const spins = Math.floor(g.total / 360), now = performance.now();
    if (spins !== g.lastSpins) {
      const unlocked = SKINS.find(k => k.need > g.lastSpins && k.need <= spins);
      g.lastSpins = spins;
      if (unlocked) { setNote(unlocked.name + ' skin unlocked! Tap it above.'); play('unlock'); success(); save(); }
      else if (spins % 25 === 0) save();
    }
    if (now - g.shownAt > 120) {
      g.shownAt = now;
      const best = Math.max(st.top[0]?.rpm ?? 0, g.peak);
      setView(v => (v.rpm === rpm && v.spins === spins && v.best === best ? v : { rpm, spins, best }));
    }
    const size = Math.min(300, w * 0.74, h - 16);
    g.cx = w / 2; g.cy = h / 2;
    c.save(); c.translate(w / 2, h / 2); c.scale(size / 320, size / 320);
    drawSpinner(c, skinRef.current, g.a, g.a);
    c.restore();
  }

  const spins = view.spins;
  return (
    <Screen bg={T.bg}>
      <TopBar title="Spinner" right="stop" rightLabel="Stop the spinner" onRight={() => { g.v = 0; haptic(); }} dark={dark} />
      <View style={s.tiles}>
        <View style={s.tile}><Text style={s.tileB}>{view.rpm}</Text><Text style={s.tileS}>RPM</Text></View>
        <Pressable style={s.tile} onPress={() => setSheet(true)} accessibilityRole="button" accessibilityLabel="Show your top spins">
          <Text style={s.tileB}>{view.best}</Text><Text style={s.tileS}>Best RPM ›</Text>
        </Pressable>
        <View style={s.tile}><Text style={s.tileB}>{spins}</Text><Text style={s.tileS}>Total spins</Text></View>
      </View>
      <Chips>
        {SKINS.map(k => {
          const open = spins >= k.need;
          return <Chip key={k.id} label={open ? k.name : k.name + ' · ' + spins + '/' + k.need} icon={open ? undefined : 'lock'} disabled={!open} on={k.id === skin}
            onPress={() => { setSkin(k.id); st.skin = k.id; set('spin', st); }} />;
        })}
      </Chips>
      <Stage draw={draw} onDown={onDown} onMove={onMove} onUp={onUp} testID="spin-stage" />
      <View style={ui.foot}>
        <Cta label="Give it a flick" color={T.accent} onPress={() => { g.v = Math.min(6000, Math.max(g.v, 0) + 2000); g.peak = Math.max(g.peak, 0); haptic(true); play('click'); }} />
        <Note color={T.note}>{note}</Note>
      </View>
      <Sheet visible={sheet} title="Your top spins" onClose={() => setSheet(false)}>
        {st.top.length ? st.top.map((r, i) => (
          <Text key={i} style={s.li}>{i + 1}. {r.rpm} RPM · {r.skin} · {r.when}</Text>
        )) : <Text style={s.li}>No spins yet. Give it a flick!</Text>}
      </Sheet>
    </Screen>
  );
}

const s = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 14 },
  tile: { flex: 1, backgroundColor: '#fff', borderRadius: 20, paddingVertical: 10, alignItems: 'center', ...shadow },
  tileB: { fontFamily: font.black, fontSize: 24, color: ink, fontVariant: ['tabular-nums'] },
  tileS: { fontFamily: font.bold, fontSize: 12, color: '#4F5B7A' },
  li: { fontFamily: font.bold, fontSize: 16, lineHeight: 28, color: ink }
});

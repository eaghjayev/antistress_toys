// Pop-it: five shapes, a real two-sided flip, a pop race and a shape of the day.
import { Skia, type SkPath } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Stage, type Touch } from '../components/Stage';
import { Chip, Chips, Cta, Ghost, Note, Screen, Sheet, TopBar, styles as ui } from '../components/ui';
import { clamp, ellipse, fill, radial, shaded, stroke } from '../lib/draw';
import { haptic, success } from '../lib/haptics';
import { play, preload, type SoundName } from '../lib/sound';
import { get, set } from '../lib/store';
import { font, screens } from '../theme';

const T = screens.pop;
const star = (() => { let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 21 : 48; p += (i ? 'L' : 'M') + (50 + Math.cos(a) * r).toFixed(1) + ' ' + (53 + Math.sin(a) * r).toFixed(1); } return p + 'Z'; })();
const SHAPES = [
  { id: 'classic', name: 'Classic', body: '#FFD6E4', path: 'M12 6H88Q96 6 96 14V86Q96 94 88 94H12Q4 94 4 86V14Q4 6 12 6Z' },
  { id: 'heart', name: 'Heart', body: '#FFC9D6', path: 'M50 94C22 74 2 56 3 32C4 13 20 4 33 5C42 6 47 12 50 19C53 12 58 6 67 5C80 4 96 13 97 32C98 56 78 74 50 94Z' },
  { id: 'star', name: 'Star', body: '#FFE3A8', path: star },
  { id: 'cat', name: 'Cat', body: '#FFE0C2', path: 'M14 34L9 3L35 19Q50 15 65 19L91 3L86 34Q97 50 95 66Q91 95 50 97Q9 95 5 66Q3 50 14 34Z' },
  { id: 'dino', name: 'Dino', body: '#CFF2D9', path: 'M4 66Q2 50 16 48L38 46Q41 30 52 22L58 9Q66 2 80 7Q96 13 95 27Q94 37 81 37L72 39Q75 52 73 60L79 66Q83 73 76 75L68 73L66 94L55 94L55 77L40 77L40 94L29 94L29 75Q14 77 4 66Z' }
];
const COLORS = ['#F06A97', '#FF8A5C', '#FFC145', '#4FC3A1', '#4FA8F0', '#8C7CF8', '#C86BE0', '#F06A97'];
const day = new Date(), dkey = day.getFullYear() * 10000 + (day.getMonth() + 1) * 100 + day.getDate();
const DAILY = SHAPES[(dkey * 2654435761 >>> 0) % SHAPES.length].id;

type Bubble = { x: number; y: number; row: number; popped: boolean; anim: number };

function layout(path: SkPath): Bubble[] {
  const list: Bubble[] = [];
  const r = 5.6, k = r * 1.05, q = k * 0.72;
  for (let j = 0; j < 8; j++) for (let i = 0; i < 7; i++) {
    const x = 8 + i * 14, y = 9 + j * 11.8;
    const ok = [[0, 0], [k, 0], [-k, 0], [0, k], [0, -k], [q, q], [-q, q], [q, -q], [-q, -q]].every(([dx, dy]) => path.contains(x + dx, y + dy));
    if (ok) list.push({ x, y, row: j, popped: false, anim: 0 });
  }
  return list;
}

export default function Pop() {
  const [shape, setShape] = useState<string>(get('pop-shape', DAILY));
  const S = SHAPES.find(s => s.id === shape) ?? SHAPES[0];
  const path = useMemo(() => Skia.Path.MakeFromSVGString(S.path)!, [S.path]);
  const g = useRef({ bubbles: layout(path), side: 0, flipT: -1, swapped: false, flipCb: null as null | (() => void), dirty: true, size: 300, ox: 0, oy: 0 }).current;
  const [, force] = useState(0);
  const redraw = () => force(n => n + 1);
  const [race, setRace] = useState<null | { go: boolean; t0: number; n: number }>(null);
  const raceRef = useRef(race);
  const raceId = useRef(0);
  useEffect(() => () => { raceId.current++; }, []);
  const [result, setResult] = useState<null | { text: string; hint: string }>(null);
  const [now, setNow] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [total, setTotal] = useState<number>(get<{ pops?: number }>('stats', {}).pops ?? 0);
  const bests = useRef(get<Record<string, number>>('pop-bests', {})).current;

  useEffect(() => { preload(['pop0', 'pop3', 'pop6', 'boing_soft', 'beep', 'go', 'arp_fast']); }, []);
  useEffect(() => { g.bubbles = layout(path); g.side = 0; g.dirty = true; setResult(null); redraw(); }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!race?.go) return;
    const id = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(id);
  }, [race?.go]);

  const left = g.bubbles.filter(b => !b.popped).length;

  function press(i: number) {
    const b = g.bubbles[i], r = raceRef.current;
    if (g.flipT >= 0 || b.popped || (r && !r.go)) return;
    b.popped = true; b.anim = 1; g.dirty = true;
    play(('pop' + (b.row % 8)) as SoundName, 0.9); haptic();
    const st = get<{ pops?: number }>('stats', {}); st.pops = (st.pops ?? 0) + 1; set('stats', st); setTotal(st.pops);
    if (r && r.go && !g.bubbles.some(x => !x.popped)) finishRace(r);
    else { setResult(null); redraw(); }
  }

  function flip(cb?: () => void) {
    if (g.flipT >= 0) return;
    g.flipT = 0; g.flipCb = cb ?? null; haptic(true); play('boing_soft');
  }

  function startRace() {
    const id = ++raceId.current;
    if (raceRef.current) { raceRef.current = null; setRace(null); return; }
    g.bubbles.forEach(b => { b.popped = false; }); g.dirty = true; setResult(null);
    let n = 3;
    const step = () => {
      if (raceId.current !== id) return;
      const r = n > 0 ? { go: false, t0: 0, n } : { go: true, t0: performance.now(), n: 0 };
      raceRef.current = r; setRace(r);
      if (n > 0) { play('beep'); haptic(); n--; setTimeout(step, 700); }
      else { play('go'); haptic(true); }
    };
    step();
  }

  function finishRace(r: { t0: number }) {
    const t = (performance.now() - r.t0) / 1000, prev = bests[shape];
    raceId.current++; raceRef.current = null; setRace(null);
    let hint: string;
    if (!prev || t < prev) { bests[shape] = +t.toFixed(2); set('pop-bests', bests); hint = prev ? 'New best! Old best: ' + prev.toFixed(2) + 's' : 'First record set!'; play('arp_fast'); success(); }
    else { hint = 'Best: ' + prev.toFixed(2) + 's. Try again!'; haptic(true); }
    setResult({ text: t.toFixed(2) + 's', hint });
  }

  function onDown(ts: Touch[]) {
    const k = g.size / 100;
    for (const t of ts) {
      let ux = (t.x - g.ox) / k;
      const uy = (t.y - g.oy) / k;
      if (g.side) ux = 100 - ux;
      let best = -1, bd = 7.5;
      g.bubbles.forEach((b, i) => { const d = Math.hypot(b.x - ux, b.y - uy); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) press(best);
    }
  }

  function draw(c: import('@shopify/react-native-skia').SkCanvas, w: number, h: number, dt: number) {
    const size = Math.floor(Math.max(200, Math.min(w - 28, h - 12, 420)));
    if (size !== g.size) { g.size = size; g.dirty = true; }
    g.ox = (w - size) / 2; g.oy = (h - size) / 2;
    let sx = 1;
    if (g.flipT >= 0) {
      g.flipT += dt / 0.56; g.dirty = true;
      if (g.flipT >= 0.5 && !g.swapped) {
        g.swapped = true;
        g.side ^= 1; g.bubbles.forEach(b => { b.popped = !b.popped; b.anim = 0; });
      }
      sx = Math.abs(Math.cos(Math.min(1, g.flipT) * Math.PI));
      if (g.flipT >= 1) { g.flipT = -1; g.swapped = false; sx = 1; const cb = g.flipCb; g.flipCb = null; setResult(null); redraw(); cb?.(); }
    }
    let animating = false;
    for (const b of g.bubbles) if (b.anim > 0) { b.anim = Math.max(0, b.anim - dt / 0.09); animating = true; }
    if (!g.dirty && !animating) return false;
    g.dirty = false;
    const k = size / 100;
    c.save();
    c.translate(w / 2, h / 2); c.scale(Math.max(0.02, sx), 1); c.translate(-size / 2, -size / 2);
    // tray
    c.save(); c.scale(k, k);
    if (g.side) { c.translate(100, 0); c.scale(-1, 1); }
    c.save(); c.translate(0, 1.4); c.drawPath(path, fill('#000', 0.07)); c.restore();
    c.drawPath(path, fill(S.body, g.side ? 0.85 : 1));
    c.drawPath(path, stroke('#000', 1.2, 0.08));
    c.save(); c.translate(-0.6, -0.6); c.drawPath(path, stroke('#FFFFFF', 0.8, 0.7)); c.restore();
    c.restore();
    // bubbles
    const d = 11.4 * k, r = d / 2;
    for (const b of g.bubbles) {
      const x = (g.side ? 100 - b.x : b.x) * k, y = b.y * k, col = COLORS[b.row % COLORS.length];
      const s = b.popped ? 0.86 + 0.14 * b.anim : 1, rr = r * s;
      if (!b.popped) ellipse(c, x, y + r * 0.22, rr * 0.98, rr * 0.92, fill('#000', 0.12));
      c.drawCircle(x, y, rr, fill(col));
      if (b.popped) {
        c.drawCircle(x, y, rr, fill('#000', 0.22));
        c.drawCircle(x, y, rr, shaded(radial(x, y + rr * 0.5, rr * 1.2, ['#00000000', '#00000055'], [0.55, 1])));
        c.drawCircle(x, y + rr * 0.2, rr * 0.75, shaded(radial(x, y + rr * 0.6, rr * 0.8, ['#FFFFFF30', '#FFFFFF00'])));
      } else {
        c.drawCircle(x, y, rr, shaded(radial(x - rr * 0.3, y - rr * 0.35, rr * 1.15, ['#FFFFFF90', '#FFFFFF00', '#00000030'], [0, 0.55, 1])));
      }
    }
    c.restore();
  }

  const raceText = race ? (race.go ? clamp((now - race.t0) / 1000, 0, 999).toFixed(1) + 's' : String(race.n)) : null;
  const big = raceText ?? result?.text ?? String(g.bubbles.length - left);
  const hint = race ? (race.go ? 'Pop them all!' : 'Get ready…') : result?.hint ?? (!left ? 'All popped. Flip it over!' : left === g.bubbles.length ? 'Tap a bubble to pop it · ' + total + ' popped all time' : 'Keep going, slowly.');

  return (
    <Screen bg={T.bg}>
      <TopBar title="Pop-it" right="timer" rightLabel="Best race times" onRight={() => setSheet(true)} />
      <Chips>
        {SHAPES.map(s => (
          <Chip key={s.id} label={s.name + (s.id === DAILY ? ' · today' : '')} icon={s.id === DAILY ? 'star' : undefined} on={s.id === shape}
            onPress={() => { if (race) return; setShape(s.id); set('pop-shape', s.id); }} />
        ))}
      </Chips>
      <View style={{ alignItems: 'center', paddingTop: 12 }}>
        <Text style={ui.big} accessibilityLiveRegion="polite">
          {big}{!raceText && !result ? <Text style={{ fontSize: 22, opacity: 0.6 }}> / {g.bubbles.length}</Text> : null}
        </Text>
        <Text style={[ui.sub, { color: T.note }]}>{hint}</Text>
      </View>
      <Stage draw={draw} onDown={onDown} testID="pop-stage" />
      <View style={ui.foot}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Ghost label="Flip it over" disabled={!!race} style={{ flex: 1 }} onPress={() => { if (!race) flip(); }} />
          <Cta label={race ? 'Stop race' : result ? 'Race again' : 'Pop race'} color={T.accent} style={{ flex: 1 }} onPress={startRace} />
        </View>
        <Note color={T.note}>Flip it any time: popped bubbles come back up on the other side.</Note>
      </View>
      <Sheet visible={sheet} title="Best race times" onClose={() => setSheet(false)}>
        {SHAPES.map(s => (
          <Text key={s.id} style={{ fontFamily: font.bold, fontSize: 16, lineHeight: 28, color: '#1E2233' }}>
            {s.name}: {bests[s.id] ? bests[s.id].toFixed(2) + ' s' : '—'}
          </Text>
        ))}
      </Sheet>
    </Screen>
  );
}

// Beat the boss: pick a cartoon boss, then slap, squawk, pie, splash, bonk or stretch them.
// Tap to hit, swipe across the face to slap, hold and drag to stretch. The boss watches your finger.
import { Canvas, ClipOp, Picture, Skia, useFont } from '@shopify/react-native-skia';
import * as Speech from 'expo-speech';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { Stage, type Touch } from '../components/Stage';
import { Ghost, Note, Screen, TopBar } from '../components/ui';
import { BOSSES, PIVOT, darken, drawBody, drawHead, drawPortrait, star, type BossArt, type Face } from '../boss/art';
import { clamp, ellipse, fill, path, radial, rotate, roundRect, shaded, stroke, text, wrapText, type SkCanvas } from '../lib/draw';
import { haptic, success } from '../lib/haptics';
import { pick, play, preload } from '../lib/sound';
import { get, prefs, set } from '../lib/store';
import { font, ink, muted, screens, shadow } from '../theme';

const NUNITO = require('../../assets/fonts/Nunito_900Black.ttf');
const NUNITO_B = require('../../assets/fonts/Nunito_800ExtraBold.ttf');
const T = screens.boss;
const OUCH = ['Ow!', 'Hey!', 'Let’s take this offline!', 'Per my last email…', 'Is this about the deadline?', 'I’ll circle back!', 'Not the hair!', 'Let’s put a pin in it!', 'Great feedback!', 'Who approved this?!', 'OK, OK, leave early!', 'Noted!', 'Ouch! Noted for your review!'];
const IDLE = ['Got a minute?', 'Quick sync?', 'Can you stay late?', 'Small change request…', 'Just one more slide…', 'Per my calendar invite…', 'Let me play devil’s advocate…', 'Where are we on that?'];
type Prop = 'hand' | 'chicken' | 'pie' | 'balloon' | 'bat' | 'ball';
const PROPS: { id: Prop; name: string }[] = [{ id: 'hand', name: 'Slap' }, { id: 'chicken', name: 'Chicken' }, { id: 'pie', name: 'Pie' }, { id: 'balloon', name: 'Water' }, { id: 'bat', name: 'Foam bat' }, { id: 'ball', name: 'Ball' }];

/* ---------- prop drawings, centred on 0,0, about 70 px ---------- */
function drawProp(c: SkCanvas, kind: Prop, s = 1) {
  c.save(); c.scale(s, s);
  const ol = (p: ReturnType<typeof path>, col: string) => { const b = p.build(); c.drawPath(b, fill(col)); c.drawPath(b, stroke('#1E2233', 3)); };
  if (kind === 'hand') {
    roundRect(c, -24, -6, 48, 44, 16, fill('#F2C9A8')); roundRect(c, -24, -6, 48, 44, 16, stroke('#1E2233', 3));
    for (let k = 0; k < 4; k++) { const x = -21 + k * 12.5; roundRect(c, x, -40 + Math.abs(k - 1.5) * 4, 10, 40, 5, fill('#F2C9A8')); roundRect(c, x, -40 + Math.abs(k - 1.5) * 4, 10, 40, 5, stroke('#1E2233', 3)); }
    c.save(); c.translate(-26, 14); rotate(c, -0.7); roundRect(c, -6, -20, 12, 30, 6, fill('#F2C9A8')); roundRect(c, -6, -20, 12, 30, 6, stroke('#1E2233', 3)); c.restore();
  } else if (kind === 'chicken') {
    c.save(); rotate(c, -0.5); ellipse(c, -6, 8, 34, 14, fill('#FFE14D')); ellipse(c, -6, 8, 34, 14, stroke('#1E2233', 3)); c.restore();
    c.drawCircle(24, -16, 12, fill('#FFE14D')); c.drawCircle(24, -16, 12, stroke('#1E2233', 3));
    const cm = path(); cm.moveTo(18, -27); cm.lineTo(21, -36); cm.lineTo(26, -30); cm.lineTo(31, -35); cm.lineTo(31, -26); cm.close(); c.drawPath(cm.build(), fill('#E8403A'));
    const bk = path(); bk.moveTo(34, -18); bk.lineTo(44, -14); bk.lineTo(34, -11); bk.close(); ol(bk, '#FF9A3D');
    c.drawCircle(27, -18, 2.5, fill('#1E2233'));
  } else if (kind === 'pie') {
    ellipse(c, 0, 10, 36, 14, fill('#C98B4A')); ellipse(c, 0, 10, 36, 14, stroke('#1E2233', 3));
    const cr = path(); cr.moveTo(-34, 4); cr.cubicTo(-34, -14, -16, -22, 0, -22); cr.cubicTo(16, -22, 34, -14, 34, 4); cr.cubicTo(24, 10, 10, 12, 0, 12); cr.cubicTo(-10, 12, -24, 10, -34, 4); cr.close(); ol(cr, '#FFF3D6');
    c.drawCircle(0, -20, 6, fill('#E8403A'));
  } else if (kind === 'balloon') {
    ellipse(c, 0, -4, 26, 30, fill('#5FA8F0')); ellipse(c, 0, -4, 26, 30, stroke('#1E2233', 3));
    const k = path(); k.moveTo(-5, 26); k.lineTo(5, 26); k.lineTo(0, 33); k.close(); ol(k, '#5FA8F0');
    ellipse(c, -9, -14, 6, 9, fill('#FFFFFF', 0.7));
  } else if (kind === 'bat') {
    const b = path(); b.moveTo(-46, 40); b.lineTo(-40, 44); b.lineTo(20, -18); b.cubicTo(30, -28, 40, -40, 38, -46); b.cubicTo(34, -52, 22, -46, 14, -36); b.lineTo(-48, 30); b.close(); ol(b, '#FF8A3D');
  } else {
    c.drawCircle(0, 0, 28, fill('#F06A97')); c.drawCircle(0, 0, 28, stroke('#1E2233', 3)); ellipse(c, -9, -12, 8, 5, fill('#FFFFFF', 0.7));
  }
  c.restore();
}

function PropIcon({ kind, on }: { kind: Prop; on: boolean }) {
  const col = on ? '#fff' : ink;
  const sw = { stroke: col, strokeWidth: 1.6, strokeLinejoin: 'round' as const };
  return (
    <Svg width={30} height={30} viewBox="0 0 32 32">
      {kind === 'hand' && <Path d="M9 26V13a2 2 0 0 1 4 0v-4a2 2 0 0 1 4 0v-1a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v10c0 4-3 7-7 7h-2c-3 0-5-1-7-3l-4-5a2 2 0 0 1 3-3z" fill="#fff" {...sw} />}
      {kind === 'chicken' && <><Ellipse cx={13} cy={19} rx={10} ry={5} fill="#FFE14D" {...sw} transform="rotate(-30 13 19)" /><Circle cx={23} cy={9} r={4} fill="#FFE14D" {...sw} /><Path d="M21 5l1-3 2 2 2-1-1 3z" fill="#E8403A" /><Path d="M27 9l3 1-3 1z" fill="#FF9A3D" /></>}
      {kind === 'pie' && <><Ellipse cx={16} cy={20} rx={13} ry={6} fill="#C98B4A" {...sw} /><Path d="M4 18c0-5 6-8 12-8s12 3 12 8c-3 2-8 3-12 3s-9-1-12-3z" fill="#FFF3D6" {...sw} /><Circle cx={16} cy={11} r={2} fill="#E8403A" /></>}
      {kind === 'balloon' && <><Ellipse cx={16} cy={13} rx={9} ry={10} fill="#5FA8F0" {...sw} /><Path d="M14 23h4l-2 3z" fill="#5FA8F0" {...sw} /><Ellipse cx={12.5} cy={9} rx={2} ry={3} fill="#fff" opacity={0.7} /></>}
      {kind === 'bat' && <Path d="M5 28l3 1 14-17c2-2 4-5 4-7s-3-2-5 0L4 25z" fill="#FF8A3D" {...sw} />}
      {kind === 'ball' && <><Circle cx={16} cy={16} r={11} fill="#F06A97" {...sw} /><Ellipse cx={12} cy={11} rx={3} ry={2} fill="#fff" opacity={0.7} /></>}
    </Svg>
  );
}

function Portrait({ boss }: { boss: BossArt }) {
  const pic = useMemo(() => {
    const r = Skia.PictureRecorder(), c = r.beginRecording(Skia.XYWHRect(0, 0, 96, 120));
    drawPortrait(c, boss, 96, 120);
    return r.finishRecordingAsPicture();
  }, [boss]);
  return <Canvas style={{ width: 96, height: 120 }}><Picture picture={pic} /></Canvas>;
}

/* ---------- the game ---------- */
function Game({ boss }: { boss: BossArt }) {
  const big = useFont(NUNITO, 30);
  const say = useFont(NUNITO_B, 15);
  const [prop, setProp] = useState<Prop>('hand');
  const propRef = useRef(prop); propRef.current = prop;
  const [meter, setMeter] = useState(0);
  const [messy, setMessy] = useState(false);
  const g = useRef({
    W: 0, H: 0, S: 0.5, HC: { x: 0, y: 0 }, clock: 0,
    h: { x: 0, y: 0, vx: 0, vy: 0, rol: 0, vrol: 0, q: 0, vq: 0, yaw: 0, vyaw: 0 },
    st: { ax: 0, ay: 0, dx: 0, dy: 0, vdx: 0, vdy: 0, held: false },
    face: { blink: 0, squint: 0, lookX: 0, lookY: 0, brow: 0, talk: 0, pain: 0, happy: 0, dizzy: 0, yaw: 0, clock: 0 } as Face,
    blinkT: 2, pain: 0, painP: 0, dizzy: 0, happy: 0, lookT: 0, touch: null as null | { x: number; y: number },
    speech: null as null | { text: string; t: number; dur: number }, syl: 0, idleT: 5, lastHit: -9,
    meter: 0, recent: [] as number[], celebrated: false,
    ptr: new Map<number, any>(), arms: [{ a: 0, va: 0, b: 0, vb: 0 }, { a: 0, va: 0, b: 0, vb: 0 }],
    marks: [] as { x: number; y: number; i: number }[], cream: [] as any[], wet: 0, drops: [] as { x: number; y: number; r: number }[],
    parts: [] as any[], texts: [] as any[], sprites: [] as any[]
  }).current;

  useEffect(() => {
    preload(['slap', 'squeak', 'splat', 'splash', 'bonk', 'swish', 'oof', 'win', 'squish', 'boing', 'boing_big', 'creak']);
    g.idleT = 2.5;
    return () => { Speech.stop().catch(() => {}); };
  }, [g]);

  function speak(textStr: string, dur?: number) {
    g.speech = { text: textStr, t: 0, dur: dur ?? Math.max(1.6, textStr.length * 0.075) };
    if (prefs().sound) {
      Speech.stop().catch(() => {});
      Speech.speak(textStr, { pitch: boss.voice, rate: 1.05, volume: 0.9, onDone: () => { if (g.speech && g.speech.text === textStr) g.speech.dur = Math.min(g.speech.dur, g.speech.t + 0.2); } });
    }
  }
  function addMeter(n: number) {
    g.meter = Math.min(100, g.meter + n); setMeter(g.meter);
    if (g.meter >= 100 && !g.celebrated) {
      g.celebrated = true; g.happy = 4; play('win'); success(); speak('OK, OK… take Friday off!', 3);
      for (let i = 0; i < 140; i++) g.parts.push({ x: g.W / 2, y: g.H * 0.35, vx: (Math.random() - 0.5) * 700, vy: -Math.random() * 700 - 150, t: 0, life: 2.2 + Math.random(), c: ['#F06A97', '#FFC145', '#4FC3A1', '#4FA8F0', '#8C7CF8'][i % 5], r: Math.random() * 6, kind: 'conf' });
      setTimeout(() => { g.meter = 0; g.celebrated = false; setMeter(0); }, 6000);
    }
  }
  const burst = (t: string, x: number, y: number, col = '#FFD23F') => g.texts.push({ text: t, x, y, t: 0, col, rot: (Math.random() - 0.5) * 0.4 });

  // screen <-> rig (ignores stretch; close enough for touches)
  const toRig = (x: number, y: number) => {
    const dx = x - (g.HC.x + g.h.x), dy = y - (g.HC.y + g.h.y), c = Math.cos(-g.h.rol), s = Math.sin(-g.h.rol);
    return { x: (c * dx - s * dy) / g.S + PIVOT.x, y: (s * dx + c * dy) / g.S + PIVOT.y };
  };
  const onHead = (x: number, y: number) => { const r = toRig(x, y), F = boss.face; return ((r.x - F.x) / (F.rx * 1.05)) ** 2 + ((r.y - F.y) / (F.ry * 1.05)) ** 2 < 1; };
  const faceW = () => boss.face.rx * 2 * g.S;

  function impact(x: number, y: number, dx: number, dy: number, power: number) {
    const n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n, h = g.h;
    h.vx += ux * power * 380; h.vy += uy * power * 220; h.vyaw += ux * power * 6.5;
    const rx = x - (g.HC.x + h.x), ry = y - (g.HC.y + h.y); h.vrol += (rx * uy - ry * ux) / faceW() * power * 5;
    h.vq += power * 6;
    g.pain = 1; g.painP = Math.max(g.painP * 0.5, Math.min(1, 0.45 + power * 0.45));
    g.arms.forEach((a, i) => { a.va += (Math.random() * 2 - 1) * 14 * power + (i ? -1 : 1) * 6 * power; a.vb += (Math.random() * 2 - 1) * 18 * power; });
    const r = toRig(x, y); g.marks.push({ x: r.x, y: r.y, i: Math.min(1, 0.35 + power * 0.4) }); if (g.marks.length > 6) g.marks.shift();
    for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28; g.parts.push({ x, y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, t: 0, life: 0.35, c: '#FFD23F', r: 3, kind: 'spark' }); }
    g.lastHit = g.clock; g.recent.push(g.clock); g.recent = g.recent.filter(q => g.clock - q < 2.5);
    if (g.recent.length >= 6 && g.dizzy <= 0) { g.dizzy = 3.2; speak('Whoa… everything is spinning…'); }
    else if (Math.random() < 0.5 && (!g.speech || g.speech.t > 0.7)) speak(pick(OUCH));
    addMeter(2 + power * 3);
  }
  function bodyHit(x: number, y: number, power: number) {
    g.h.vy += 120 * power; g.pain = 1; g.painP = 0.6;
    g.arms.forEach(a => { a.va += (Math.random() * 2 - 1) * 10; a.vb += 12; });
    burst('OOF!', x, y, '#FFFFFF'); play('oof'); haptic(); addMeter(1.5);
    if (Math.random() < 0.4) speak(pick(OUCH));
  }
  function paintCream(x: number, y: number) {
    const r = toRig(x, y), R = 70, blob = Array.from({ length: 24 }, (_, k) => { const a = k / 24 * 6.283, rr = R * (0.75 + Math.random() * 0.35); return [r.x + Math.cos(a) * rr, r.y + Math.sin(a) * rr * 0.85]; });
    const puffs = Array.from({ length: 14 }, () => { const a = Math.random() * 6.28, d = Math.random() * R * 0.8; return { x: r.x + Math.cos(a) * d, y: r.y + Math.sin(a) * d * 0.85, r: R * 0.22 + Math.random() * R * 0.32 }; });
    const drips = Array.from({ length: 5 }, () => ({ x: r.x + (Math.random() - 0.5) * R * 1.4, w: 9 + Math.random() * 10, len: R * (0.5 + Math.random()), y: r.y }));
    const crumbs = Array.from({ length: 7 }, () => ({ x: r.x + (Math.random() - 0.5) * R * 1.6, y: r.y + (Math.random() - 0.5) * R * 1.4, r: 3 + Math.random() * 5 }));
    g.cream.push({ blob, puffs, drips, crumbs, cx: r.x + 10, cy: r.y - 14, t: 0 }); if (g.cream.length > 6) g.cream.shift();
    setMessy(true);
  }
  function paintWater(x: number, y: number) {
    const r = toRig(x, y);
    g.wet = 1; g.drops = Array.from({ length: 40 }, () => { const a = Math.random() * 6.28, d = Math.random() * 200; return { x: r.x + Math.cos(a) * d, y: r.y + Math.sin(a) * d + Math.random() * 60, r: 4 + Math.random() * 12 }; });
    setMessy(true);
  }
  function clearFace() { g.cream = []; g.wet = 0; g.drops = []; g.marks = []; setMessy(false); play('squish', 0.4); haptic(); speak('Thanks… I guess.'); }

  function applyProp(x: number, y: number, dx: number, dy: number, strength = 1) {
    const kind = propRef.current, stv = clamp(strength, 0.6, 1.6), head = onHead(x, y);
    const chinY = g.HC.y + g.h.y + (boss.face.y + boss.face.ry - PIVOT.y) * g.S;
    const body = !head && y > chinY - 20 && Math.abs(x - g.HC.x) < faceW() * 0.85;
    if (kind === 'pie' || kind === 'balloon' || kind === 'ball') {
      play('swish');
      g.sprites.push({ kind, t: 0, dur: 0.24, x0: g.W / 2 + (Math.random() - 0.5) * 60, y0: g.H + 40, x, y, head, body, throw: true });
      return;
    }
    g.sprites.push({ kind, t: 0, dur: 0.32, x, y, ang: Math.atan2(dy, dx) });
    if (!head && !body) { play('swish'); return; }
    if (body) { bodyHit(x, y, stv); return; }
    if (kind === 'hand') { impact(x, y, dx, dy, 0.9 * stv); play('slap'); burst('SLAP!', x, y - 30); haptic(); }
    else if (kind === 'chicken') { impact(x, y, dx, dy, 0.75 * stv); play('squeak'); burst('SQUAWK!', x, y - 30, '#FFE14D'); haptic(); }
    else { impact(x, y, dx, dy, 1.35 * stv); play('bonk'); burst('BONK!', x, y - 30, '#FF8A3D'); haptic(true); }
  }
  function landThrow(sp: any) {
    const { x, y } = sp;
    if (!sp.head && !sp.body) { g.sprites.push({ kind: sp.kind, t: 0, dur: 0.5, x, y, fall: true }); return; }
    if (sp.body) { bodyHit(x, y, 0.8); return; }
    const dx = x - sp.x0, dy = y - sp.y0;
    if (sp.kind === 'pie') { impact(x, y, dx, dy, 0.5); paintCream(x, y); play('splat'); burst('SPLAT!', x, y - 40, '#FFF3D6'); haptic(true); if (Math.random() < 0.6) speak('Mmph!'); }
    else if (sp.kind === 'balloon') { impact(x, y, dx, dy, 0.6); paintWater(x, y); play('splash'); burst('SPLASH!', x, y - 40, '#9AD0FF'); haptic(true); for (let i = 0; i < 26; i++) { const a = -Math.PI * Math.random(); g.parts.push({ x, y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 420, t: 0, life: 0.7, c: '#78B4FA', r: 4, kind: 'drop' }); } }
    else { impact(x, y, dx, dy, 0.7); play('bonk'); burst('BOING!', x, y - 40, '#FF9FC0'); haptic(); g.sprites.push({ kind: 'ball', t: 0, dur: 0.6, x, y, bounce: true, vx: (x < g.HC.x ? -1 : 1) * 300 }); }
  }

  /* input */
  function onDown(ts: Touch[]) {
    const now = performance.now();
    for (const t of ts) { g.touch = { x: t.x, y: t.y }; g.lookT = 2; g.ptr.set(t.id, { x0: t.x, y0: t.y, x: t.x, y: t.y, t0: now, lt: now, vx: 0, vy: 0, st: 'pending', lastSwipe: 0, head: onHead(t.x, t.y) }); }
  }
  function startGrab(P: any) {
    P.st = 'grab'; g.st.held = true; g.st.ax = P.x0; g.st.ay = P.y0; g.st.dx = 0; g.st.dy = 0; g.st.vdx = 0; g.st.vdy = 0; P.loud = false;
    play('squish', 0.3); haptic();
  }
  function onMove(all: Touch[]) {
    const now = performance.now();
    for (const t of all) {
      const P = g.ptr.get(t.id); if (!P) continue;
      const dt = Math.max(1, now - P.lt) / 1000;
      P.vx = P.vx * 0.4 + (t.x - P.x) / dt * 0.6; P.vy = P.vy * 0.4 + (t.y - P.y) / dt * 0.6; P.x = t.x; P.y = t.y; P.lt = now;
      g.touch = { x: t.x, y: t.y }; g.lookT = 2;
      const sp = Math.hypot(P.vx, P.vy), moved = Math.hypot(t.x - P.x0, t.y - P.y0);
      if ((P.st === 'pending' || P.st === 'swiped') && sp > 700 && moved > 14 && now - P.lastSwipe > 220) { P.st = 'swiped'; P.lastSwipe = now; applyProp(t.x, t.y, P.vx, P.vy, sp / 1400); }
      else if (P.st === 'pending' && P.head && moved > 24 && now - P.t0 > 140 && sp < 700 && !g.st.held) startGrab(P);
      if (P.st === 'grab') {
        let dx = t.x - P.x0, dy = t.y - P.y0; const n = Math.hypot(dx, dy), cap = 0.85 * faceW(); if (n > cap) { dx *= cap / n; dy *= cap / n; }
        g.st.dx = dx; g.st.dy = dy;
        if (n > 0.5 * faceW() && !P.loud) { P.loud = true; play('creak'); haptic(); speak(pick(['Hey, hands off!', 'That stretches!', 'Ow ow ow!'])); }
        g.pain = Math.max(g.pain, 0.6); g.painP = Math.max(g.painP, Math.min(1, n / faceW()));
      }
    }
  }
  function onUp(ts: Touch[]) {
    for (const t of ts) {
      const P = g.ptr.get(t.id); if (!P) continue; g.ptr.delete(t.id);
      if (P.st === 'pending') applyProp(P.x, P.y, g.HC.x + g.h.x - P.x || 0.01, g.HC.y + g.h.y - P.y || 0.01, 1);
      else if (P.st === 'grab') {
        g.st.held = false;
        const n = Math.hypot(g.st.dx, g.st.dy) / faceW();
        play(n > 0.4 ? 'boing_big' : 'boing', Math.min(1, 0.4 + n)); if (n > 0.2) { addMeter(1 + n * 3); g.h.vq -= n * 6; }
      }
    }
  }

  /* simulation + drawing */
  function draw(c: SkCanvas, W: number, H: number, dt: number) {
    g.W = W; g.H = H; g.clock += dt;
    g.S = Math.min(W * 0.52, H * 0.4) / 380; g.HC = { x: W / 2, y: H * 0.42 };
    const h = g.h, S = g.S;
    // springs
    h.vx += (-60 * h.x - 8 * h.vx) * dt; h.vy += (-60 * h.y - 8 * h.vy) * dt; h.x += h.vx * dt; h.y += h.vy * dt;
    h.vrol += (-80 * h.rol - 9 * h.vrol) * dt; h.rol += h.vrol * dt;
    h.vq += (-140 * h.q - 10 * h.vq) * dt; h.q += h.vq * dt;
    h.vyaw += (-40 * h.yaw - 7 * h.vyaw) * dt; h.yaw += h.vyaw * dt;
    if (!g.st.held) { g.st.vdx += (-90 * g.st.dx - 7 * g.st.vdx) * dt; g.st.vdy += (-90 * g.st.dy - 7 * g.st.vdy) * dt; g.st.dx += g.st.vdx * dt; g.st.dy += g.st.vdy * dt; }
    g.arms.forEach(a => { a.va += (-50 * a.a - 6 * a.va) * dt; a.a += a.va * dt; a.vb += (-60 * a.b - 6 * a.vb) * dt; a.b += a.vb * dt; });
    // hold to grab
    const now = performance.now();
    for (const P of g.ptr.values()) if (P.st === 'pending' && P.head && now - P.t0 > 230 && !g.st.held) startGrab(P);
    // face state
    g.pain = Math.max(0, g.pain - dt * 1.6); g.painP *= Math.exp(-dt * 2);
    if (g.dizzy > 0) g.dizzy -= dt; if (g.happy > 0) g.happy -= dt; if (g.lookT > 0) g.lookT -= dt;
    g.blinkT -= dt; if (g.blinkT < 0) g.blinkT = 2.5 + Math.random() * 3;
    const f = g.face, bl = g.blinkT < 0.14 ? Math.sin(g.blinkT / 0.14 * Math.PI) : 0;
    let lx = Math.sin(g.clock * 0.5) * 0.3, ly = Math.sin(g.clock * 0.37) * 0.2;
    if (g.touch && g.lookT > 0) { lx = clamp((g.touch.x - g.HC.x) / (W * 0.4), -1, 1); ly = clamp((g.touch.y - g.HC.y) / (H * 0.4), -1, 1); }
    f.lookX += (lx - f.lookX) * Math.min(1, dt * 10); f.lookY += (ly - f.lookY) * Math.min(1, dt * 10);
    if (g.speech) { g.speech.t += dt; if (g.speech.t > g.speech.dur) g.speech = null; }
    g.syl = Math.max(0, g.syl - dt * 6); if (g.speech && Math.random() < dt * 9) g.syl = Math.max(g.syl, 0.6 + Math.random() * 0.4);
    f.talk = g.speech ? 0.12 + 0.6 * g.syl : 0;
    f.blink = bl; f.pain = g.painP * (g.pain > 0 ? 1 : 0.6); f.squint = Math.max(g.painP, g.dizzy > 0 ? 0.45 : 0, g.happy > 0 ? 0.35 : 0);
    f.brow = g.happy > 0 ? 0.8 : g.painP > 0.2 ? -0.9 : g.speech ? 0.3 * Math.sin(g.clock * 3) : 0;
    f.happy = g.happy > 0 ? 1 : 0; f.dizzy = g.dizzy; f.yaw = clamp(h.yaw * 0.6 + f.lookX * 0.15, -1, 1); f.clock = g.clock;
    g.idleT -= dt; if (g.idleT < 0) { g.idleT = 7 + Math.random() * 5; if (g.clock - g.lastHit > 4 && !g.speech) speak(pick(IDLE)); }
    g.wet = Math.max(0, g.wet - dt * 0.05);

    // background
    c.drawRect(Skia.XYWHRect(0, 0, W, H), shaded(radial(W / 2, H * 0.35, Math.max(W, H) * 0.8, ['#F4F7FB', '#DCE3EE'])));
    // body and arms
    const bw = boss.face.rx * 2 * S * 1.6, sy = g.HC.y + (600 - PIVOT.y) * S + h.y * 0.25, bx = g.HC.x + h.x * 0.25;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, a = g.arms[i], shx = bx + s * bw * 0.44, shy = sy + 40 * S;
      const a1 = s * 0.3 + a.a * 0.06 * s, ex = shx + Math.sin(a1) * 120 * S, ey = shy + Math.cos(a1) * 120 * S;
      const a2 = a1 + s * 0.25 + a.b * 0.05, hx = ex + Math.sin(a2) * 110 * S, hy = ey + Math.cos(a2) * 110 * S;
      c.drawLine(shx, shy, ex, ey, stroke(darken(boss.outfit.jacket), 60 * S)); c.drawLine(ex, ey, hx, hy, stroke(darken(boss.outfit.jacket), 54 * S));
      c.drawCircle(hx, hy, 30 * S, fill(boss.skin));
    }
    drawBody(c, boss.outfit, bx, sy, bw, H, S);
    // head
    c.save();
    const st = g.st, sn = Math.hypot(st.dx, st.dy);
    if (sn > 0.5) {
      const th = Math.atan2(st.dy, st.dx), e = Math.min(0.55, sn / faceW() * 0.7);
      c.translate(st.dx * 0.3, st.dy * 0.3);
      c.translate(st.ax, st.ay); rotate(c, th); c.scale(1 + e, 1 - e * 0.35); rotate(c, -th); c.translate(-st.ax, -st.ay);
    }
    c.translate(g.HC.x + h.x, g.HC.y + h.y); rotate(c, h.rol);
    const q = clamp(h.q * 0.05, -0.25, 0.25); c.scale(S * (1 + q), S * (1 - q * 0.8)); c.translate(-PIVOT.x, -PIVOT.y);
    drawHead(c, boss, f, cc => {
      const F = boss.face, clip = path().addOval(Skia.XYWHRect(F.x - F.rx, F.y - F.ry, F.rx * 2, F.ry * 2)).build();
      cc.save(); cc.clipPath(clip, ClipOp.Intersect, true);
      for (const m of g.marks) { m.i *= Math.exp(-dt * 0.12); cc.drawCircle(m.x, m.y, 60, shaded(radial(m.x, m.y, 60, ['#E0503C', '#E0503C00']), m.i * 0.5)); }
      if (g.wet > 0) {
        cc.drawRect(Skia.XYWHRect(0, 0, 512, 640), fill('#A0CDFF', 0.25 * g.wet));
        for (const d of g.drops) { ellipse(cc, d.x, d.y, d.r * 0.8, d.r, fill('#78B4FA', 0.55 * g.wet)); cc.drawCircle(d.x - d.r * 0.25, d.y - d.r * 0.35, d.r * 0.28, fill('#FFFFFF', 0.85 * g.wet)); }
      }
      cc.restore();
      for (const cr of g.cream) {
        cr.t += dt;
        for (const d of cr.drips) roundRect(cc, d.x - d.w / 2, d.y, d.w, d.len * Math.min(1, 0.4 + cr.t * 0.3), d.w / 2, fill('#FFF3DA'));
        const p = path(); cr.blob.forEach(([x, y]: number[], i: number) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.close(); cc.drawPath(p.build(), fill('#FFF6E2'));
        for (const b of cr.puffs) cc.drawCircle(b.x, b.y, b.r, shaded(radial(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r, ['#FFFFFF', '#FFF6E2', '#EED9B4'], [0, 0.7, 1])));
        for (const k of cr.crumbs) cc.drawCircle(k.x, k.y, k.r, fill('#C98B4A'));
        cc.drawCircle(cr.cx, cr.cy, 10, fill('#E8403A'));
      }
      if (g.st.held || sn > 20) { const F2 = boss.face; ellipse(cc, F2.x + F2.rx * 0.75, F2.y - F2.ry * 0.45, 10, 15, fill('#9AD0FF', 0.85)); }
    });
    c.restore();
    // dizzy stars
    if (g.dizzy > 0) for (let k = 0; k < 3; k++) { const a = g.clock * 3 + k * 2.09, R = boss.face.rx * S * 0.8; star(c, g.HC.x + h.x + Math.cos(a) * R, g.HC.y + h.y - boss.face.ry * S * 0.95 + Math.sin(a) * R * 0.25, 12, '#FFD23F'); }
    // sprites
    for (const sp of g.sprites) {
      sp.t += dt; const k = Math.min(1, sp.t / sp.dur);
      c.save();
      if (sp.throw) {
        const x = sp.x0 + (sp.x - sp.x0) * k, y = sp.y0 + (sp.y - sp.y0) * k - Math.sin(k * Math.PI) * 80;
        c.translate(x, y); rotate(c, k * 5); drawProp(c, sp.kind, 1.4 - 0.5 * k);
        if (k >= 1 && !sp.done) { sp.done = true; landThrow(sp); }
      } else if (sp.fall) { c.translate(sp.x, sp.y + 400 * sp.t * sp.t); rotate(c, sp.t * 4); drawProp(c, sp.kind, 0.9); }
      else if (sp.bounce) { c.translate(sp.x + sp.vx * sp.t, sp.y - 200 * sp.t + 600 * sp.t * sp.t); drawProp(c, 'ball', 0.9); }
      else {
        const back = (1 - k) * 50, al = 1 - k * k;
        c.translate(sp.x - Math.cos(sp.ang) * back, sp.y - Math.sin(sp.ang) * back);
        rotate(c, sp.ang + Math.PI / 2 + (sp.kind === 'bat' ? -0.8 + k * 1.2 : 0)); if (al > 0) drawProp(c, sp.kind, 1.15 + 0.15 * Math.sin(k * Math.PI));
      }
      c.restore();
    }
    g.sprites = g.sprites.filter(sp => sp.t < sp.dur || (sp.throw && !sp.done));
    // particles
    for (const p of g.parts) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.kind === 'conf' ? 600 : 900) * dt;
      const q2 = p.t / p.life; if (q2 >= 1) continue;
      if (p.kind === 'conf') { c.save(); c.translate(p.x, p.y); rotate(c, p.t * 8 + p.r); c.drawRect(Skia.XYWHRect(-4, -2.5, 8, 5), fill(p.c, 1 - q2 * q2)); c.restore(); }
      else c.drawCircle(p.x, p.y, p.r, fill(p.c, 1 - q2));
    }
    g.parts = g.parts.filter(p => p.t < p.life);
    // bursts
    if (big) for (const tx of g.texts) {
      tx.t += dt; const k = tx.t / 0.8; if (k >= 1) continue;
      c.save(); c.translate(tx.x, tx.y - k * 30); rotate(c, tx.rot); const sc = 0.6 + Math.min(1, k * 5) * 0.5; c.scale(sc, sc);
      text(c, tx.text, 0, 0, big, stroke('#1E2233', 7, 1 - k * k), 'center'); text(c, tx.text, 0, 0, big, fill(tx.col, 1 - k * k), 'center');
      c.restore();
    }
    g.texts = g.texts.filter(tx => tx.t < 0.8);
    // speech bubble
    if (g.speech && say) {
      const lines = wrapText(say, g.speech.text, 170), bwid = Math.max(...lines.map(l => say.getTextWidth(l))) + 28, bh = lines.length * 20 + 18;
      const a = clamp(Math.min(g.speech.t * 6, (g.speech.dur - g.speech.t) * 4), 0, 1);
      const headTop = g.HC.y + h.y - boss.face.ry * S;
      const bxp = clamp(g.HC.x + boss.face.rx * S * 0.35, 10, W - bwid - 10), byp = Math.max(8, headTop - bh + 10);
      c.save();
      roundRect(c, bxp, byp, bwid, bh, 16, fill('#FFFFFF', a));
      const tl = path(); tl.moveTo(bxp + 22, byp + bh - 2); tl.lineTo(bxp + 14, byp + bh + 14); tl.lineTo(bxp + 40, byp + bh - 2); tl.close(); c.drawPath(tl.build(), fill('#FFFFFF', a));
      lines.forEach((l, i) => text(c, l, bxp + 14, byp + 24 + i * 20, say, fill('#1E2233', a)));
      c.restore();
    }
  }

  return (
    <>
      <View style={s.meter}>
        <Text style={s.meterT}>Stress relieved</Text>
        <View style={s.bar}><View style={[s.barIn, { width: `${meter}%` }]} /></View>
        <Text style={[s.meterT, { width: 40, textAlign: 'right' }]}>{Math.round(meter)}%</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Stage draw={draw} onDown={onDown} onMove={onMove} onUp={onUp} testID="boss-stage" />
        {messy ? <Ghost label="Wipe face" small onPress={clearFace} style={s.wipe} /> : null}
      </View>
      <View style={s.props}>
        {PROPS.map(p => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.name} accessibilityState={{ selected: p.id === prop }}
            onPress={() => { setProp(p.id); play('click', 0.6); haptic(); }} style={[s.prop, shadow, p.id === prop && { backgroundColor: ink }]}>
            <PropIcon kind={p.id} on={p.id === prop} />
            <Text style={[s.propT, p.id === prop && { color: '#fff' }]}>{p.name}</Text>
          </Pressable>
        ))}
      </View>
      <Note style={{ paddingHorizontal: 16, paddingTop: 8 }}>Tap to hit · swipe across the face to slap · hold and drag to stretch.</Note>
    </>
  );
}

export default function Boss() {
  const [pickId, setPickId] = useState<string | null>(null);
  const boss = BOSSES.find(b => b.id === pickId) ?? null;
  return (
    <Screen bg={T.bg}>
      <TopBar title="Beat the boss" right={boss ? 'people' : undefined} rightLabel="Change boss" onRight={() => { Speech.stop().catch(() => {}); setPickId(null); }} />
      {boss ? <Game key={boss.id} boss={boss} /> : (
        <ScrollView contentContainerStyle={s.intro}>
          <Text style={s.h3}>Pick a boss</Text>
          <Text style={s.p}>Fully animated cartoon bosses. Any resemblance to your real boss is purely therapeutic.</Text>
          <View style={s.gallery}>
            {BOSSES.map(b => (
              <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={b.name + '. ' + b.line}
                onPress={() => { setPickId(b.id); set('boss-pick', b.id); haptic(); play('click'); }}
                style={({ pressed }) => [s.card, shadow, pressed && { transform: [{ scale: 0.97 }] }]}>
                <Portrait boss={b} />
                <Text style={s.cardB}>{b.name}</Text>
                <Text style={s.cardS}>{b.line}</Text>
              </Pressable>
            ))}
          </View>
          {get<string | null>('boss-pick', null) ? <Note>Last time: {BOSSES.find(b => b.id === get('boss-pick', ''))?.name}</Note> : null}
        </ScrollView>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  intro: { alignItems: 'center', gap: 12, padding: 20, paddingTop: 14 },
  h3: { fontFamily: font.black, fontSize: 30, color: ink },
  p: { fontFamily: font.bold, fontSize: 16, color: muted, textAlign: 'center', maxWidth: 330 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center', maxWidth: 360 },
  card: { width: 160, backgroundColor: '#fff', borderRadius: 22, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', gap: 4 },
  cardB: { fontFamily: font.black, fontSize: 15, color: ink },
  cardS: { fontFamily: font.bold, fontSize: 12, color: muted, textAlign: 'center' },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 12 },
  meterT: { fontFamily: font.heavy, fontSize: 13, color: muted, fontVariant: ['tabular-nums'] },
  bar: { flex: 1, height: 14, borderRadius: 7, backgroundColor: '#fff', overflow: 'hidden' },
  barIn: { height: '100%', backgroundColor: '#E0603A', borderRadius: 7 },
  wipe: { position: 'absolute', right: 14, bottom: 12, paddingHorizontal: 20 },
  props: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 8 },
  prop: { flex: 1, maxWidth: 68, height: 66, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 3 },
  propT: { fontFamily: font.heavy, fontSize: 11, color: muted }
});

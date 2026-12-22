// Smash room: throw plates, glasses, mugs, vases, bottles and an old office printer at a brick wall.
// Tap the wall to throw at that spot, or flick to aim. Several fingers throw several things.
// Shards fall with physics and pile up on the floor until you clean up.
import { Skia, useFont, type SkPath, type SkPicture } from '@shopify/react-native-skia';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';
import { Stage, type Touch } from '../components/Stage';
import { Note, Screen, TopBar, styles as ui } from '../components/ui';
import { clamp, ellipse, fill, linear, path, radial, roundRect, rotate, shaded, stroke, text, type SkCanvas } from '../lib/draw';
import { haptic } from '../lib/haptics';
import { pick, play, preload, type SoundName } from '../lib/sound';
import { get, set } from '../lib/store';
import { font, ink, muted, shadow } from '../theme';

const NUNITO = require('../../assets/fonts/Nunito_900Black.ttf');
const BG = '#EFE7DD';
const BRICKS = ['#C46A4E', '#B85F45', '#CC7558', '#B05A40', '#C2684B'];

type Kind = 'plate' | 'glass' | 'mug' | 'vase' | 'bottle' | 'printer';
type Item = { id: Kind; name: string; colors: string[]; alpha: number; glassy: boolean; count: number; size: [number, number]; sounds: SoundName[]; word: string[] };
const ITEMS: Item[] = [
  { id: 'plate', name: 'Plate', colors: ['#FFFFFF', '#F4F1EA', '#F4F1EA', '#2E5E9E'], alpha: 1, glassy: false, count: 26, size: [7, 18], sounds: ['smash_ceramic0', 'smash_ceramic1', 'smash_ceramic2'], word: ['SMASH!', 'CRASH!'] },
  { id: 'glass', name: 'Glass', colors: ['#D8F0FF', '#BFE3FA', '#FFFFFF'], alpha: 0.6, glassy: true, count: 36, size: [4, 12], sounds: ['smash_glass0', 'smash_glass1', 'smash_glass2'], word: ['SHATTER!', 'TINKLE!'] },
  { id: 'mug', name: 'Mug', colors: ['#E0503C', '#C93D2A', '#FFF4E8'], alpha: 1, glassy: false, count: 22, size: [7, 17], sounds: ['smash_ceramic0', 'smash_ceramic1', 'smash_ceramic2'], word: ['CRACK!', 'SMASH!'] },
  { id: 'vase', name: 'Vase', colors: ['#2FA39A', '#228078', '#E8B21C', '#2FA39A'], alpha: 1, glassy: false, count: 32, size: [6, 16], sounds: ['smash_ceramic0', 'smash_ceramic1', 'smash_ceramic2'], word: ['KER-SMASH!', 'CRASH!'] },
  { id: 'bottle', name: 'Bottle', colors: ['#3E9E4F', '#2E7E3D', '#9FD9A8'], alpha: 0.75, glassy: true, count: 30, size: [5, 13], sounds: ['smash_glass0', 'smash_glass1', 'smash_glass2'], word: ['SHATTER!', 'CRASH!'] },
  { id: 'printer', name: 'Printer', colors: ['#C9CDD6', '#9AA1AE', '#3A3F4E', '#C9CDD6'], alpha: 1, glassy: false, count: 26, size: [8, 20], sounds: ['smash_printer0'], word: ['CRUNCH!', 'PC LOAD LETTER?!', 'PAPER JAM!'] }
];
const COMBO = ['', '', 'Double!', 'Triple!', 'Rampage!', 'Unstoppable!'];

type Shard = { path: SkPath; col: string; a: number; glassy: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; vr: number; s: number; rest: boolean; paper?: boolean };
type Fly = { item: Item; t: number; dur: number; x0: number; y0: number; tx: number; ty: number; spin: number };
type Decal = { x: number; y: number; s: number; cracks: SkPath };

function shardPath(r: number) {
  const n = 3 + Math.floor(Math.random() * 3), angs = Array.from({ length: n }, () => Math.random() * Math.PI * 2).sort((a, b) => a - b), p = path();
  angs.forEach((a, i) => { const rr = r * (0.45 + Math.random() * 0.55); if (i) p.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else p.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); });
  p.close();
  return p.build();
}
function crackPath(s: number) {
  const p = path();
  const n = 5 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    let a = Math.random() * Math.PI * 2, x = 0, y = 0;
    const L = (18 + Math.random() * 40) * s;
    p.moveTo(0, 0);
    for (let k = 0; k < 4; k++) {
      a += (Math.random() - 0.5) * 0.7; x += Math.cos(a) * L / 4; y += Math.sin(a) * L / 4; p.lineTo(x, y);
      if (k === 1 && Math.random() < 0.6) { const b = a + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5); p.moveTo(x, y); p.lineTo(x + Math.cos(b) * L * 0.35, y + Math.sin(b) * L * 0.35); p.moveTo(x, y); }
    }
  }
  return p.build();
}

/* ---------- the things you throw, drawn centred on 0,0 at about 100 px ---------- */
function drawItem(c: SkCanvas, k: Kind) {
  const ol = stroke('#1E2233', 3, 0.18);
  if (k === 'plate') {
    ellipse(c, 0, 4, 52, 50, fill('#000', 0.08)); c.drawCircle(0, 0, 50, fill('#FFFFFF')); c.drawCircle(0, 0, 50, ol);
    c.drawCircle(0, 0, 41, stroke('#2E5E9E', 5)); c.drawCircle(0, 0, 30, fill('#F4F1EA')); ellipse(c, -16, -20, 14, 7, fill('#FFFFFF', 0.9));
  } else if (k === 'glass') {
    const p = path(); p.moveTo(-30, -48); p.lineTo(30, -48); p.lineTo(22, 48); p.lineTo(-22, 48); p.close(); const g = p.build();
    c.drawPath(g, fill('#CFEAFF', 0.55)); c.drawPath(g, stroke('#8FC3E8', 3, 0.9));
    c.drawRect(Skia.XYWHRect(-22, 10, 44, 36), fill('#9AD0FF', 0.45)); c.drawLine(-18, -38, -12, 36, stroke('#FFFFFF', 5, 0.8));
  } else if (k === 'mug') {
    c.drawCircle(38, -2, 20, stroke('#C93D2A', 10)); roundRect(c, -36, -42, 72, 88, 14, fill('#E0503C')); roundRect(c, -36, -42, 72, 88, 14, ol);
    ellipse(c, 0, -40, 36, 9, fill('#FFF4E8')); ellipse(c, 0, -39, 30, 6, fill('#6B3A20')); c.drawRect(Skia.XYWHRect(-26, -20, 8, 50), fill('#FFFFFF', 0.25));
  } else if (k === 'vase') {
    const p = path(); p.moveTo(-14, -52); p.lineTo(14, -52); p.cubicTo(14, -34, 40, -22, 40, 10); p.cubicTo(40, 38, 22, 52, 0, 52); p.cubicTo(-22, 52, -40, 38, -40, 10); p.cubicTo(-40, -22, -14, -34, -14, -52); p.close();
    const v = p.build(); c.drawPath(v, shaded(linear(-40, 0, 40, 0, ['#45BDB2', '#2FA39A', '#1E7A72']))); c.drawPath(v, ol);
    c.drawRect(Skia.XYWHRect(-40, 2, 80, 9), fill('#E8B21C')); ellipse(c, -18, -6, 6, 18, fill('#FFFFFF', 0.25));
  } else if (k === 'bottle') {
    const p = path(); p.moveTo(-9, -56); p.lineTo(9, -56); p.lineTo(9, -30); p.cubicTo(24, -22, 24, -14, 24, -2); p.lineTo(24, 50); p.lineTo(-24, 50); p.lineTo(-24, -2); p.cubicTo(-24, -14, -24, -22, -9, -30); p.close();
    const b = p.build(); c.drawPath(b, fill('#3E9E4F', 0.85)); c.drawPath(b, stroke('#2E7E3D', 3));
    c.drawRect(Skia.XYWHRect(-24, 6, 48, 26), fill('#F6E7C8')); c.drawLine(-14, -12, -14, 44, stroke('#FFFFFF', 4, 0.5));
  } else {
    roundRect(c, -56, -30, 112, 62, 10, fill('#C9CDD6')); roundRect(c, -56, -30, 112, 62, 10, ol);
    c.drawRect(Skia.XYWHRect(-40, -46, 80, 20), fill('#FFFFFF')); c.drawRect(Skia.XYWHRect(-40, -46, 80, 20), stroke('#B8BEC9', 2));
    roundRect(c, -44, 6, 88, 10, 4, fill('#3A3F4E')); c.drawCircle(42, -16, 4, fill('#4FE08A')); c.drawRect(Skia.XYWHRect(-48, -20, 30, 6), fill('#9AA1AE'));
  }
}

function ItemIcon({ k, on }: { k: Kind; on: boolean }) {
  const st = { stroke: on ? '#fff' : ink, strokeWidth: 1.5, strokeLinejoin: 'round' as const };
  return (
    <Svg width={30} height={30} viewBox="0 0 32 32">
      {k === 'plate' && <><Ellipse cx={16} cy={16} rx={12} ry={12} fill="#fff" {...st} /><Ellipse cx={16} cy={16} rx={8} ry={8} fill="none" stroke="#2E5E9E" strokeWidth={2} /></>}
      {k === 'glass' && <Path d="M8 5h16l-2 22H10z" fill="#CFEAFF" {...st} />}
      {k === 'mug' && <><Path d="M22 12a4 4 0 0 1 0 8" fill="none" stroke="#C93D2A" strokeWidth={3} /><Rect x={7} y={8} width={15} height={18} rx={3} fill="#E0503C" {...st} /></>}
      {k === 'vase' && <Path d="M13 4h6c0 4 6 6 6 13s-4 11-9 11-9-4-9-11 6-9 6-13z" fill="#2FA39A" {...st} />}
      {k === 'bottle' && <Path d="M14 3h4v6c4 2 5 3 5 6v14H9V15c0-3 1-4 5-6z" fill="#3E9E4F" {...st} />}
      {k === 'printer' && <><Rect x={9} y={5} width={14} height={7} fill="#fff" {...st} /><Rect x={4} y={11} width={24} height={13} rx={3} fill="#C9CDD6" {...st} /><Rect x={8} y={18} width={16} height={3} fill="#3A3F4E" /></>}
    </Svg>
  );
}

export default function Smash() {
  const big = useFont(NUNITO, 34);
  const [item, setItem] = useState<Kind>(get<Kind>('smash-item', 'plate'));
  const itemRef = useRef(item); itemRef.current = item;
  const stats = useRef(get('smash', { total: 0, bestCombo: 0 })).current;
  const [hud, setHud] = useState({ total: stats.total, combo: 0 });
  const g = useRef({
    W: 0, H: 0, base: 0, flies: [] as Fly[], moving: [] as Shard[], resting: [] as Shard[], decals: [] as Decal[],
    parts: [] as any[], texts: [] as any[], shake: 0, comboN: 0, lastHit: -9, clock: 0,
    staticPic: null as SkPicture | null, dirty: true, dirtyAt: 0, sweep: -1, ptr: new Map<number, { x: number; y: number; t: number; lx: number; ly: number; lt: number }>(),
    clinkAt: 0
  }).current;

  useEffect(() => {
    preload(['smash_ceramic0', 'smash_ceramic1', 'smash_ceramic2', 'smash_glass0', 'smash_glass1', 'smash_glass2', 'smash_printer0', 'swish'], 3);
    preload(['clink0', 'clink1', 'clink2', 'clink3'], 4);
    preload(['sweep', 'arp_fast']);
    return () => set('smash', stats);
  }, [stats]);

  const floorY = (z: number) => g.base + z * (g.H - g.base - 8);

  function drawRoom(c: SkCanvas) {
    const { W, H, base } = g;
    c.drawRect(Skia.XYWHRect(0, 0, W, base), fill('#B9A79A'));
    const bh = 26, bw = 62;
    for (let r = 0; r * bh < base; r++) {
      const off = r % 2 ? bw / 2 : 0;
      for (let x = -bw + off; x < W + bw; x += bw) {
        const k = (((r * 7 + Math.round(x / bw) * 13) % 5) + 5) % 5; // never negative, even for bricks left of the screen
        roundRect(c, x + 2, r * bh + 2, bw - 4, bh - 4, 3, fill(BRICKS[k]));
      }
    }
    c.drawRect(Skia.XYWHRect(0, 0, W, base), shaded(linear(0, 0, 0, base, ['#00000000', '#00000033'])));
    // floor in perspective
    const p = path(); p.moveTo(0, base); p.lineTo(W, base); p.lineTo(W, H); p.lineTo(0, H); p.close();
    c.drawPath(p.build(), shaded(linear(0, base, 0, H, ['#8B6B4E', '#B48C66'])));
    for (let i = -6; i <= 6; i++) c.drawLine(W / 2 + i * W * 0.09, base, W / 2 + i * W * 0.32, H, stroke('#6E5238', 1.5, 0.45));
    c.drawRect(Skia.XYWHRect(0, base - 6, W, 8), fill('#5E4632'));
    for (const d of g.decals) {
      c.drawCircle(d.x, d.y, 26 * d.s, shaded(radial(d.x, d.y, 26 * d.s, ['#2A1A14', '#2A1A1400']), 0.5));
      c.save(); c.translate(d.x, d.y); c.drawPath(d.cracks, stroke('#3A2418', 2.2, 0.85)); c.drawPath(d.cracks, stroke('#F2D6C8', 0.8, 0.35)); c.restore();
    }
    for (const s of g.resting) drawShard(c, s);
  }
  function drawShard(c: SkCanvas, s: Shard) {
    const sc = 0.55 + 0.55 * s.z;
    c.save(); c.translate(s.x, s.y); rotate(c, s.r); c.scale(sc * s.s, sc * s.s);
    if (s.paper) { c.drawRect(Skia.XYWHRect(-14, -18, 28, 36), fill('#FFFFFF')); c.drawRect(Skia.XYWHRect(-14, -18, 28, 36), stroke('#C9CDD6', 1)); for (let k = 0; k < 4; k++) c.drawLine(-9, -10 + k * 7, 9, -10 + k * 7, stroke('#9AA1AE', 1.4)); }
    else {
      if (s.rest) c.drawPath(s.path, fill('#2A1A10', 0.22));
      c.save(); if (s.rest) c.translate(-0.8, -1.2);
      c.drawPath(s.path, fill(s.col, s.a)); if (s.glassy) c.drawPath(s.path, stroke('#FFFFFF', 1.2, 0.85)); else c.drawPath(s.path, stroke('#000000', 0.8, 0.12));
      c.restore();
    }
    c.restore();
  }

  function shatter(f: Fly) {
    const it = f.item, x = f.tx, y = f.ty, heavy = it.id === 'printer';
    play(pick(it.sounds), 1); haptic(true); if (heavy) setTimeout(() => haptic(true), 90);
    g.shake = heavy ? 18 : 10;
    for (let i = 0; i < it.count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * (heavy ? 260 : 380);
      g.moving.push({ path: shardPath(it.size[0] + Math.random() * (it.size[1] - it.size[0])), col: pick(it.colors), a: it.alpha, glassy: it.glassy, x, y, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 160, vz: 0.35 + Math.random() * 1.1, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 18, s: 1, rest: false });
    }
    if (heavy) for (let i = 0; i < 3; i++) g.moving.push({ path: shardPath(1), col: '#fff', a: 1, glassy: false, x, y, z: 0, vx: (Math.random() - 0.5) * 200, vy: -200 - Math.random() * 150, vz: 0.4 + Math.random() * 0.6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 4, s: 1, rest: false, paper: true });
    for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28; g.parts.push({ x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 20, t: 0, life: 0.7 + Math.random() * 0.4, r: 10 + Math.random() * 14, kind: 'dust' }); }
    if (heavy || it.glassy) for (let i = 0; i < (heavy ? 22 : 12); i++) { const a = Math.random() * 6.28, sp = 200 + Math.random() * 300; g.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.3 + Math.random() * 0.3, r: 2, kind: heavy ? 'spark' : 'glint' }); }
    g.parts.push({ x, y, t: 0, life: 0.14, r: 70, kind: 'flash' });
    g.decals.push({ x, y, s: heavy ? 1.5 : 1, cracks: crackPath(heavy ? 1.5 : 1) }); if (g.decals.length > 12) g.decals.shift();
    g.dirty = true;
    // combos
    g.comboN = g.clock - g.lastHit < 1.2 ? g.comboN + 1 : 1; g.lastHit = g.clock;
    const word = g.comboN >= 2 ? COMBO[Math.min(g.comboN, COMBO.length - 1)] : pick(it.word);
    g.texts.push({ s: word, x: clamp(x, 70, g.W - 70), y: y - 40, t: 0, col: g.comboN >= 2 ? '#FFD23F' : '#FFFFFF', rot: (Math.random() - 0.5) * 0.3 });
    if (g.comboN >= 3) play('arp_fast', 0.5);
    stats.total++; if (g.comboN > stats.bestCombo) stats.bestCombo = g.comboN;
    setHud({ total: stats.total, combo: g.comboN });
    if (stats.total % 5 === 0) set('smash', stats);
  }

  function throwAt(x0: number, tx: number, ty: number) {
    const it = ITEMS.find(i => i.id === itemRef.current)!;
    const tyc = clamp(ty, g.H * 0.08, g.base - 34), txc = clamp(tx, 30, g.W - 30);
    g.flies.push({ item: it, t: 0, dur: it.id === 'printer' ? 0.42 : 0.32, x0, y0: g.H + 60, tx: txc, ty: tyc, spin: (Math.random() < 0.5 ? -1 : 1) * (it.id === 'printer' ? 2 : 7 + Math.random() * 5) });
    play('swish', 0.6); haptic();
  }

  function onDown(ts: Touch[]) { const now = performance.now(); for (const t of ts) g.ptr.set(t.id, { x: t.x, y: t.y, t: now, lx: t.x, ly: t.y, lt: now }); }
  function onMove(all: Touch[]) { const now = performance.now(); for (const t of all) { const P = g.ptr.get(t.id); if (P) { P.lx = t.x; P.ly = t.y; P.lt = now; } } }
  function onUp(ts: Touch[]) {
    for (const t of ts) {
      const P = g.ptr.get(t.id); if (!P) continue; g.ptr.delete(t.id);
      const dx = t.x - P.x, dy = t.y - P.y, dist = Math.hypot(dx, dy);
      if (dist < 14) throwAt(clamp(t.x + (Math.random() - 0.5) * 60, 40, g.W - 40), t.x, t.y);
      else if (dy < -20) throwAt(P.x, t.x + dx * 0.6, Math.min(t.y + dy * 0.6, g.base * 0.6)); // flick: carry on in the swipe's direction
      else throwAt(clamp(t.x, 40, g.W - 40), t.x, Math.min(t.y, g.base * 0.5));
    }
  }

  function clean() {
    if (g.sweep >= 0) return;
    g.sweep = 0; play('sweep', 0.9); haptic();
    g.moving.push(...g.resting.map(s => ({ ...s, rest: false }))); g.resting = []; g.dirty = true;
  }

  function draw(c: SkCanvas, W: number, H: number, dt: number) {
    if (W !== g.W || H !== g.H) { g.W = W; g.H = H; g.base = Math.round(H * 0.62); g.dirty = true; }
    g.clock += dt;
    // static layer: wall, floor, marks and the shards already lying still
    if (g.dirty && g.clock - g.dirtyAt > 0.15) {
      const r = Skia.PictureRecorder(), pc = r.beginRecording(Skia.XYWHRect(0, 0, W, H));
      drawRoom(pc); g.staticPic = r.finishRecordingAsPicture(); g.dirty = false; g.dirtyAt = g.clock;
    }
    g.shake *= Math.exp(-dt * 12);
    c.save();
    if (g.shake > 0.3) c.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
    if (g.staticPic) c.drawPicture(g.staticPic);
    // broom sweep
    if (g.sweep >= 0) {
      g.sweep += dt / 0.9;
      const bx = -60 + g.sweep * (W + 160);
      for (const s of g.moving) if (s.x < bx + 30 && s.y > g.base - 10) { s.vx = Math.max(s.vx, 700 + Math.random() * 300); s.vy = Math.min(s.vy, -40 - Math.random() * 60); }
      c.save(); c.translate(bx, H - 30); rotate(c, -0.3);
      roundRect(c, -6, -150, 12, 140, 6, fill('#8A6540')); roundRect(c, -40, -18, 80, 30, 8, fill('#E8B21C')); for (let k = -4; k <= 4; k++) c.drawLine(k * 9, 10, k * 10, 34, stroke('#C9921A', 4));
      c.restore();
      if (g.sweep >= 1) { g.sweep = -1; g.moving = g.moving.filter(s => s.x < W + 40); g.decals = []; g.dirty = true; }
    }
    // moving shards
    const keep: Shard[] = [];
    for (const s of g.moving) {
      const drag = s.paper ? 3.5 : 0;
      s.z = Math.min(1, s.z + s.vz * dt); s.vz *= Math.exp(-1.4 * dt);
      s.vy += (s.paper ? 300 : 1400) * dt; if (drag) { s.vx *= Math.exp(-drag * dt); s.vy = Math.min(s.vy, 90); s.vx += Math.sin(g.clock * 4 + s.r) * 120 * dt; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt;
      if (s.x < 4) { s.x = 4; s.vx = Math.abs(s.vx) * 0.4; }
      const fy = floorY(s.z);
      if (s.y >= fy) {
        s.y = fy;
        if (s.vy > 160 && !s.paper) {
          s.vy = -s.vy * 0.28; s.vx *= 0.6; s.vz *= 0.5; s.vr *= 0.5;
          if (g.clock - g.clinkAt > 0.04 && g.sweep < 0) { g.clinkAt = g.clock; play(pick(['clink0', 'clink1', 'clink2', 'clink3'] as const), s.glassy ? 0.5 : 0.3); if (Math.random() < 0.3) haptic(); }
        } else {
          s.vy = 0; s.vx *= Math.exp(-9 * dt); s.vr *= Math.exp(-9 * dt);
          if (Math.abs(s.vx) < 6 && g.sweep < 0) { s.rest = true; g.resting.push(s); g.dirty = true; continue; }
        }
      }
      if (s.x > W + 40) continue;
      keep.push(s); drawShard(c, s);
    }
    g.moving = keep;
    if (g.resting.length > 450) { g.resting.splice(0, g.resting.length - 450); g.dirty = true; }
    // items in flight
    for (const f of g.flies) {
      f.t += dt; const k = Math.min(1, f.t / f.dur), sc = 1.25 - 0.7 * k;
      const x = f.x0 + (f.tx - f.x0) * k, y = f.y0 + (f.ty - f.y0) * k - Math.sin(k * Math.PI) * 70;
      c.save(); c.translate(x, y); rotate(c, f.spin * k); c.scale(sc, sc); drawItem(c, f.item.id); c.restore();
      if (k >= 1) shatter(f);
    }
    g.flies = g.flies.filter(f => f.t < f.dur);
    // dust, sparks, flash
    for (const p of g.parts) {
      p.t += dt; const q = p.t / p.life; if (q >= 1) continue;
      if (p.kind === 'flash') { c.drawCircle(p.x, p.y, p.r * (0.6 + q), shaded(radial(p.x, p.y, p.r * (0.6 + q), ['#FFFFFF', '#FFFFFF00']), 0.8 * (1 - q))); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'dust') { p.vx *= Math.exp(-2 * dt); p.vy = p.vy * Math.exp(-2 * dt) - 10 * dt; c.drawCircle(p.x, p.y, p.r * (1 + q * 1.5), shaded(radial(p.x, p.y, p.r * (1 + q * 1.5), ['#D9CFC4', '#D9CFC400']), 0.55 * (1 - q))); }
      else { p.vy += 600 * dt; c.drawCircle(p.x, p.y, p.r, fill(p.kind === 'spark' ? '#FFC24A' : '#FFFFFF', 1 - q)); }
    }
    g.parts = g.parts.filter(p => p.t < p.life);
    if (big) for (const tx of g.texts) {
      tx.t += dt; const k = tx.t / 0.9; if (k >= 1) continue;
      c.save(); c.translate(tx.x, tx.y - k * 34); rotate(c, tx.rot); const sc = 0.6 + Math.min(1, k * 6) * 0.45; c.scale(sc, sc);
      text(c, tx.s, 0, 0, big, stroke('#1E2233', 8, 1 - k * k), 'center'); text(c, tx.s, 0, 0, big, fill(tx.col, 1 - k * k), 'center');
      c.restore();
    }
    g.texts = g.texts.filter(tx => tx.t < 0.9);
    c.restore();
  }

  return (
    <Screen bg={BG}>
      <TopBar title="Smash room" right="broom" rightLabel="Clean up" onRight={clean} />
      <View style={s.hud}>
        <Text style={[ui.big, { fontSize: 34, lineHeight: 40 }]}>{hud.total}</Text>
        <Text style={[ui.sub, { color: '#7A5A44' }]}>smashed · best combo ×{Math.max(1, stats.bestCombo)}</Text>
      </View>
      <View style={{ flex: 1, marginTop: 8 }}>
        <Stage draw={draw} onDown={onDown} onMove={onMove} onUp={onUp} testID="smash-stage" />
      </View>
      <View style={s.bar}>
        {ITEMS.map(it => (
          <Pressable key={it.id} accessibilityRole="button" accessibilityLabel={it.name} accessibilityState={{ selected: it.id === item }}
            onPress={() => { setItem(it.id); set('smash-item', it.id); play('click', 0.6); haptic(); }}
            style={[s.btn, shadow, it.id === item && { backgroundColor: ink }]}>
            <ItemIcon k={it.id} on={it.id === item} />
            <Text style={[s.btnT, it.id === item && { color: '#fff' }]}>{it.name}</Text>
          </Pressable>
        ))}
      </View>
      <Note style={{ paddingHorizontal: 16, paddingTop: 8 }} color="#7A5A44">Tap the wall to throw · flick up to aim · use several fingers</Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  hud: { alignItems: 'center', paddingTop: 4 },
  bar: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 10 },
  btn: { flex: 1, maxWidth: 68, height: 66, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 3 },
  btnT: { fontFamily: font.heavy, fontSize: 11, color: muted }
});
